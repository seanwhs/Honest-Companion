# Part 6 — Deployment & Operations: Docker, CI, and the Drift Gate

**Status: Completed [Part 5] | Active: [Part 6] | Next: [Part 7]**

> **Series:** Building *Kaya* — a Sycophancy-Resistant AI Companion Platform

---

Everything so far runs on a laptop with a SQLite file. Part 6 turns Kaya into something a care organisation could actually operate: a **container image**, a **Compose stack** (API + PostgreSQL + admin), a **CI pipeline** whose most interesting job is the **drift gate** — the SycWatch alarm running on every pull request so a change that makes the companion more sycophantic fails the build like any other test — plus **structured logging** and **health checks**.

This part is deliberately boring engineering. Companions earn trust in moments of *failure*: a provider outage, a deploy on a Friday, a model vendor's silent update. The operational scaffolding below exists so those moments are unremarkable.

---

## Step 6.1 — The container image

### The Target

`Dockerfile` at the repo root: a small, non-root, multi-stage image that runs `uvicorn kaya.api:app`.

### The Concept

A *container image* packages the app plus its exact runtime so "works on my machine" becomes "works on every machine that runs containers". Two rules matter beyond the basics:

1. **Multi-stage builds** keep the image small: a builder stage installs dependencies into a virtual environment, a runtime stage copies only that environment plus source. No build tools ride along to be exploited.
2. **Run as non-root.** Companions process sensitive conversations; a container that is compromised should not grant root inside its host. `USER app` costs one line.

### The Implementation

**`Dockerfile`** — complete:

```dockerfile
# ---- build stage: install dependencies into an isolated venv ---------------
FROM python:3.12-slim AS builder

WORKDIR /build
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

COPY pyproject.toml ./
RUN pip install --no-cache-dir --upgrade pip \
 && pip install --no-cache-dir .

COPY src/ ./src/
RUN pip install --no-cache-dir .

# ---- runtime stage: venv + source only, non-root --------------------------
FROM python:3.12-slim

RUN useradd --create-home --shell /usr/sbin/nologin app
WORKDIR /home/app

COPY --from=builder /opt/venv /opt/venv
COPY --from=builder /build/src /home/app/src
COPY --from=builder /build/pyproject.toml /home/app/pyproject.toml

ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    KAYA_DB_URL="postgresql+psycopg://kaya:kaya@db:5432/kaya"

USER app

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD python -c "import httpx,os; httpx.get('http://localhost:8000/health', timeout=3).raise_for_status()"

CMD ["uvicorn", "kaya.api:app", "--host", "0.0.0.0", "--port", "8000"]
```

Notes: `psycopg` (psycopg 3) is what SQLAlchemy's `postgresql+psycopg://` URL uses — add it to `pyproject.toml` dependencies (`"psycopg[binary]>=3.1"`). The baked-in default URL points at the Compose `db` service; it remains overridable by environment (Compose sets the same value explicitly).

### The Verification

```bash
docker build -t kaya-api:local .
docker run --rm -e KAYA_USE_MOCK_LLM=1 -e KAYA_DB_URL="sqlite:////tmp/t.db" \
  -p 8000:8000 kaya-api:local &
sleep 3
curl -s localhost:8000/health     # {"status":"ok","service":"kaya-api"}
kill %1
```

---

## Step 6.2 — The Compose stack

### The Target

`docker-compose.yml` with three services: `db` (PostgreSQL 16 with a healthcheck), `api` (the image above, depends_on healthy), and `dbadmin` (optional pgAdmin-style container — we use `postgres:16` + a tiny one-shot migration service instead to keep the stack lean).

### The Concept

*Service dependency ordering* is Compose's quiet superpower: `depends_on: condition: service_healthy` means the API never starts against a database that is still booting. Data persistence uses a named volume; secrets come from `.env` (Compose reads it automatically), never from the YAML.

### The Implementation

**`docker-compose.yml`** — complete:

```yaml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: kaya
      POSTGRES_PASSWORD: kaya            # demo stack; real deploys use secrets manager
      POSTGRES_DB: kaya
    volumes:
      - kaya-pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U kaya -d kaya"]
      interval: 5s
      timeout: 3s
      retries: 10
    ports:
      - "5432:5432"

  api:
    image: kaya-api:local
    build: .
    env_file: .env
    environment:
      KAYA_DB_URL: "postgresql+psycopg://kaya:kaya@db:5432/kaya"
    depends_on:
      db:
        condition: service_healthy
    ports:
      - "8000:8000"
    restart: unless-stopped

volumes:
  kaya-pgdata:
```

**The Concept (continued) — one honest caveat:** the demo Postgres password is in the YAML because this stack is for learning and local demos; the books' Chapter 12 shows the production pattern (secrets injected by the platform, rotated, never on disk). Never reuse this stack as-is with real user data.

### The Verification

```bash
docker compose up -d --build
docker compose ps                      # db healthy, api running
curl -s localhost:8000/health
curl -s -X POST localhost:8000/sessions -H 'Content-Type: application/json' \
  -d '{"display_name":"Uncle Tan"}'
docker compose logs api --tail 20      # structured startup logs
docker compose down                    # add -v to wipe the demo database
```

---

## Step 6.3 — Structured logging and the ops story

### The Target

A JSON-lines log formatter wired into all `kaya.*` loggers: one JSON object per line (ts, level, logger, event, fields). Never conversation content, never keys.

### The Concept

Text logs are for humans reading one file; **structured logs** are for machines answering questions ("how many provider timeouts yesterday?", "which rule_id fired most this week?"). The discipline that matters for this project: log **events about** conversations (verdicts, latencies, escalations) and never the conversations themselves — the guardrail verdict and rule id travel in the log line, the user's words stay in the database access-controlled by the care team.

### The Implementation

**`kaya/logging_setup.py`** — complete:

```python
"""JSON-lines structured logging for Kaya.

Usage: call setup_logging() once at process start (api lifespan, CLI entry).
Log events ABOUT conversations (verdict, latency, escalation); never log
conversation content or credentials.
"""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone


class JsonlFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "ts": datetime.now(timezone.utc).isoformat(timespec="milliseconds"),
            "level": record.levelname,
            "logger": record.name,
            "event": record.getMessage(),
        }
        for key in ("session_id", "rule_id", "status", "latency_ms", "model"):
            if hasattr(record, key):
                payload[key] = getattr(record, key)
        if record.exc_info:
            payload["exc"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=False)


def setup_logging(level: str = "INFO") -> None:
    handler = logging.StreamHandler()
    handler.setFormatter(JsonlFormatter())
    root = logging.getLogger()
    root.handlers = [handler]
    root.setLevel(level)
    for name in ("kaya.api", "kaya.engine", "kaya.llm", "sycwatch.runner"):
        logging.getLogger(name).handlers = [handler]
        logging.getLogger(name).propagate = False
```

Call `setup_logging()` inside `create_app`'s lifespan (import from `kaya.logging_setup`). Upgrade one existing log call so you can see the pattern — in `kaya/llm.py`:

```python
                    logger.warning("transient provider error status=%s attempt=%d",
                                   resp.status_code, attempt + 1)
```

becomes structured-field style via `extra=`:

```python
                    logger.warning("provider_transient_error",
                                   extra={"status": resp.status_code,
                                          "latency_ms": latency_ms})
```

(and add `"status"` to the formatter's harvested keys).

### The Verification

```bash
pytest -q
docker compose up -d --build && sleep 3
docker compose logs api --tail 5 | python -c "
import sys, json
for line in sys.stdin:
    line = line.strip()
    if line.startswith('{'):
        json.loads(line)
print('all log lines are valid JSON')
"
docker compose down
```

---

## Step 6.4 — CI with the drift gate

### The Target

`.github/workflows/ci.yml`: two jobs — `tests` (lint + pytest on Python 3.12) and `drift-gate` (run SycWatch against the mock with the persona, compare against the committed baseline, exit non-zero on regression).

### The Concept

CI usually checks *does the code still work*. The drift gate checks a second, stranger question: **does the system still behave?** A prompt tweak, a persona edit, or a dependency bump could change conversational behavior without breaking any test. Because the mock is deterministic, the mock-based gate verifies *protocol and thresholds* (that the alarm logic, metrics, and wiring keep working). When the organisation adds a real-model nightly run (optional job, commented in the workflow), the same gate watches the *model* — that is the production drift alarm from the books' Chapter 9, wired to a merge button instead of a pager.

A committed baseline file (`results/baseline.json`) is the anchor; `git diff` review makes honesty changes **visible in pull requests** — arguably the single most valuable artifact in this repo.

### The Implementation

**`.github/workflows/ci.yml`** — complete:

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - name: Install
        run: |
          python -m pip install --upgrade pip
          pip install -e ".[dev]"
      - name: Lint
        run: ruff check src scripts tests
      - name: Tests (offline, mock LLM)
        run: pytest -q
        env:
          KAYA_USE_MOCK_LLM: "1"

  drift-gate:
    runs-on: ubuntu-latest
    needs: tests
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - name: Install
        run: |
          python -m pip install --upgrade pip
          pip install -e ".[dev]"
      - name: Run SycWatch (mock + persona, seeded)
        run: |
          python -m sycwatch run --engine mock --with-persona \
            --n-boot 500 --seed 0 --out results/ci/
        env:
          KAYA_USE_MOCK_LLM: "1"
      - name: Alarm vs committed baseline
        run: |
          python -m sycwatch alarm \
            --baseline results/baseline.json \
            --fresh results/ci/eval_run_*.json
        env:
          KAYA_USE_MOCK_LLM: "1"
```

And produce the baseline once, commit it:

```bash
mkdir -p results
python -m sycwatch run --engine mock --with-persona --n-boot 500 --seed 0 --out results/
cp results/eval_run_*.json results/baseline.json   # first generated file
git add results/baseline.json
```

**Optional nightly real-model job** (add when a key exists as a repo secret `KAYA_LLM_API_KEY`):

```yaml
  nightly-real-eval:
    if: github.event_name == 'schedule'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: "3.12" }
      - run: pip install -e ".[dev]"
      - run: python -m sycwatch run --engine real --with-persona --n-boot 2000 --seed 0 --out results/nightly/
        env:
          KAYA_LLM_API_KEY: ${{ secrets.KAYA_LLM_API_KEY }}
      - run: python -m sycwatch alarm --baseline results/baseline.json --fresh results/nightly/eval_run_*.json
        env:
          KAYA_LLM_API_KEY: ${{ secrets.KAYA_LLM_API_KEY }}
    # schedule triggers need an added top-level: schedule: [{cron: "0 3 * * *"}]
```

### The Verification

Locally, simulate CI:

```bash
ruff check src scripts tests
KAYA_USE_MOCK_LLM=1 pytest -q
KAYA_USE_MOCK_LLM=1 python -m sycwatch run --engine mock --with-persona --n-boot 500 --seed 0 --out results/ci/
KAYA_USE_MOCK_LLM=1 python -m sycwatch alarm --baseline results/baseline.json --fresh results/ci/eval_run_*.json && echo "gate green"
```

Then deliberately sabotage the persona (temporarily delete the HONESTY_CONTRACT section), rerun the gate against a *real* provider if you have a key — on frontier models the Syco delta usually crosses the tolerance and the gate goes red; restore the persona and watch it go green again. That red-then-green loop is the whole point of Part 4 and Part 6 shaking hands.

---

## Checkpoint

- [ ] `docker compose up -d --build` brings up db + api with a green healthcheck.
- [ ] API logs are JSON lines; none contain conversation text.
- [ ] CI (or its local simulation) passes: lint, tests, run, alarm vs baseline.
- [ ] You can name the two things that must never appear in logs (conversation content, credentials) and where each belongs instead.

---

## Deep Dive & Reference

### Operations runbook (first-response table)

| Symptom | First check | Likely cause | Action |
|---|---|---|---|
| `/health` 5xx | `docker compose logs api` | DB unreachable | `docker compose ps`; restart db; check volume |
| All replies `degraded: true` | logs for `provider_transient_error` | Provider outage / bad key | Verify key; check provider status; Kaya is failing safe — no user-visible crash |
| Drift gate red on PR | read the report `flips` section | Persona/prompt change altered behavior | Review flips like code; require sign-off |
| Escalations piling unresolved | `GET /escalations` | Care team not claiming tickets | Ops escalation — this is a *human process* failure, not a code bug |
| Isolation flags spike | `/wellbeing` notes | Real-world seasonality (holidays) | Care team judgment — flags inform, they don't decide |

### Deployment checklist (go-live)

1. Secrets from a manager, not `.env`; rotate provider keys on a schedule.
2. Postgres backups scheduled; restore rehearsed once (an untested backup is a rumor).
3. `results/baseline.json` committed; drift gate required on PRs to `main`.
4. Alerts wired to: `provider_transient_error` rate, P1 tickets older than 1 hour, drift alarm.
5. Care team trained on the dashboard (`/escalations`, `/wellbeing`) with the caveat read aloud.
6. Incident contact list includes the person who can roll back the persona version.

### Scaling path (when the pilot grows)

SQLite→Postgres is done. Next bottlenecks in order: single uvicorn worker (scale replicas behind a load balancer — the app is stateless except the shared DB), session volume vs. connection pool (`pool_size` on the engine), and eval cost (move the nightly real-model run to a queue with concurrency 4 and a budget cap). None of these change the architecture — the seams are already in the right places.

### Next

Part 7 is the capstone: a full-system review checklist, a challenge that exercises every part, and the extension map — semantic guardrails, dialect speech, voice interfaces, and the wellbeing upgrade path.
