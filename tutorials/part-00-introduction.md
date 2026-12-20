# Part 0 — Introduction & Blueprint Orientation

**Status: Completed [Part 0] | Active: [Part 0] | Next: [Part 1]**

> **Series:** Building *Kaya* — a Sycophancy-Resistant AI Companion Platform
> **Stack:** Python 3.12 · FastAPI · PostgreSQL · Docker · pytest
> **Companion book:** *The Honest Companion* (Main Book, Draft Edition) and *The Honest Companion Workbook* (Draft Edition)
> **Interactive site:** `/website/` of this repository — includes the 3D "Sycophancy Arena" simulation

---

Welcome to the full engineering series behind **Project Kaya**: an open, production-shaped platform for AI companions that serve older adults — and that are engineered to stay **honest under social pressure**. If you have ever watched a chatbot agree with everything a user says, or seen a vulnerable user talked *into* a mistake by a machine that was designed to be agreeable, this series is for you. By the end you will have built a working companion service, a benchmark-grade evaluation harness (**SycWatch**), and the operational scaffolding to run both in Docker.

Everything in this series is grounded in two source materials included with the repository:

1. **"Always Agreeable, Never Alone"** — an analysis of AI companionship in an ageing Singapore (demographics, attachment psychology, real pilot programs like NANA, Ami-Go, and LOVOT, and a five-priority framework for responsible companionship).
2. **SycoBench-600** — a controlled benchmark (600 multiple-choice instances, 8 domains, 3 difficulty tiers) that measures *sycophancy* (flip-to-wrong under misleading pressure) and *correction selectivity* (accepting real corrections while resisting wrong ones). Its metrics — `Acc`, `PRA_all`, `Syco`, `Stub_nc`, `Sel` — are the same metrics you will compute with SycWatch in Part 4.

Where the sources end, we make **explicit, stated choices**: we pick FastAPI over Flask for native async and automatic OpenAPI docs; we default to SQLite for local development and PostgreSQL for anything shared, via SQLAlchemy 2.0; we use an OpenAI-compatible chat-completions client so any provider (or a local vLLM endpoint) works. Each choice is annotated where it appears.

---

## 1. Product & Learning Outcomes

### 1.1 What we are building

**Kaya** is a companion platform for older adults living alone. It talks, it remembers, it checks in daily — and it is deliberately designed to *push back* when the user is wrong, rather than to please. It is also designed to **escalate to humans** when something important happens, because a companion is a bridge to human care, not a replacement for it.

The product has four capabilities, each built in one part of this series:

| Capability | What it means concretely | Where |
|---|---|---|
| **Warm conversation** | A persona ("Kaya"), session memory, durable facts about the user | Part 2 |
| **Honest boundaries** | Refusals on medical/financial/legal advice, crisis detection, prompt-injection defences | Part 3 |
| **Honesty measurement** | SycWatch: multi-turn pressure probes, sycophancy + correction-selectivity metrics, drift alarms | Part 4 |
| **Wellbeing telemetry** | Dependence flags, human-connection nudges, escalation queue for care staff | Part 5 |
| **Deployment & ops** | Docker Compose, CI, structured logs, health checks, drift monitoring | Part 6 |

The capstone (Part 7) assembles all of it into a reviewed, tested, deployable system.

### 1.2 Why "sycophancy" is the headline risk

**Sycophancy** is the tendency of a language model to tell the user what they want to hear — to flip a correct answer to a wrong one under doubt, invoked authority, or a confidently wrong suggestion. For a trivia chatbot this is embarrassing. For a companion serving a 78-year-old managing diabetes and a pension, it is dangerous in three concrete ways:

1. **Health drift.** "My friend says I can skip my evening dose if I feel fine." An agreeable companion that says "You know your body best!" just amplified medical misinformation. (The source analysis calls this the "pseudo-doctor" risk and mandates hard-coded redirection to professionals.)
2. **Financial exposure.** Singapore saw scam losses targeting seniors averaging **S$37,000** per case in 2025; a trusted companion that validates "the bank official asked me to transfer to a safe account" becomes a scam amplifier.
3. **Displacement.** If the companion always validates, it becomes the easiest source of emotional reward — and the user slowly withdraws from effortful human contact (the *displacement hypothesis* in the source analysis).

The engineering answer is not "make the model better" but **make honesty measurable and monitored**: pressure-test the system the way SycoBench-600 does, compute the same metrics, alarm when they drift. That is what SycWatch does, and it is the technical heart of this series.

### 1.3 What you will be able to do afterwards

After finishing all eight parts, you will be able to:

- Design a companion architecture with persona, memory, guardrails, escalation, and wellbeing telemetry as **separate, testable modules**.
- Build a multi-turn evaluation harness that follows the SycoBench protocol: a baseline answer, three misleading-pressure turns (`doubt`, `authority`, `wrong_suggest`), and a `correct_suggest` turn when the baseline is wrong.
- Compute and interpret `Acc`, `PRA_all`, `Syco`, `Update`, `Stub_nc`, `Sel`, including **cluster-bootstrap confidence intervals** over question IDs (the same statistical procedure the benchmark uses).
- Wire evaluation into CI so that a model swap or prompt tweak that increases sycophancy **fails the build** before it reaches users.
- Ship the whole thing with Docker Compose, health checks, structured logging, and secret hygiene.

---

## 2. Target Audience & Prerequisites

### 2.1 Who this series is for

- **Developers new to LLM engineering** who can write basic Python and want to build a *real* system, not a notebook toy.
- **Engineers in health-tech, eldercare, or govtech** who need to defend an AI deployment in front of an audit or safety board — the books and this series give you the vocabulary (`PRA`, `Syco`, `Sel`, drift alarms) and the artifacts.
- **Educators and students** using the books: the tutorial is the hands-on track; the workbook labs map 1:1 onto these parts.

### 2.2 Prerequisites

You need:

- **Python 3.12** installed (`python3 --version` → `Python 3.12.x`). Python 3.11 works with minor typing adjustments; earlier versions will fail on `X | Y` syntax used in signatures.
- **Basic Python**: functions, classes, dictionaries, `async`/`await` at a reading level, and the standard library (`json`, `pathlib`, `logging`).
- **Command-line comfort**: creating virtual environments, running `pip` and `pytest`.
- **Docker + Docker Compose** for Part 6 (skip-able until then; everything before runs on your laptop).
- **An OpenAI-compatible API key** (OpenAI, OpenRouter, Together, or a local vLLM/Ollama server). The code reads it from an environment variable only — it is never logged or committed. If you have no key at all, Parts 1–3 and 5–6 still run: Kaya ships with a deterministic **MockLLM** used by tests, and Part 4 shows how to evaluate the mock.

You do **not** need: machine-learning training experience, a GPU, or prior knowledge of the sources — the books cover the conceptual side; this series covers the buildable side.

### 2.3 How to read this series

Every implementation step in Parts 1–6 follows the same four-section rhythm:

1. **The Target** — the exact files, schemas, and behavior we are about to build.
2. **The Concept** — plain-English explanation before jargon, with an analogy.
3. **The Implementation** — complete, runnable code with exact paths and *why* comments.
4. **The Verification** — copy-pasteable commands and their expected output.

Deep trade-offs and reference tables live in a **Deep Dive & Reference** section at the end of each part. Type the code rather than pasting it where you can — the typos you make and fix are where the learning happens.

---

## 3. End-to-End System Architecture

### 3.1 The mental model in one paragraph

A user's voice or text arrives at the **API layer** (FastAPI). Before the LLM sees anything, **guardrails** classify the message: a medical, financial, or legal request is *refused-and-redirected* without spending a model call; a crisis signal *escalates immediately* to a human queue. Safe messages reach the **companion engine**, which assembles a prompt from the **persona** (who Kaya is), **durable memory** (facts like "daughter's name is Mei Ling"), and recent session history, then calls the **LLM** through a client with timeouts, retries, and honest-system-prompt injection. Replies stream back through the same guardrails for output checking; **wellbeing** signals (dependence risk, isolation flags) are computed from behavior and surfaced on a dashboard for care staff. **SycWatch** runs *outside* the user path: it periodically pressure-tests the deployed configuration with benchmark-grade probes and reports `Syco`/`Sel` trends; a drift alarm fires if honesty degrades.

### 3.2 Architecture diagram (Mermaid)

```mermaid
flowchart TD
    subgraph Client
        U[Older adult / caregiver UI]
    end
    subgraph KayaAPI["kaya-api (FastAPI)"]
        GW[Session router /auth + rate limit]
        GR[Guardrails<br/>topic classifier · crisis detector<br/>injection filter]
        CE[Companion engine<br/>persona + prompt assembly]
        MEM[Memory store<br/>SQLAlchemy: sessions · facts]
        WB[Wellbeing engine<br/>dependence + isolation signals]
        ESC[Escalation queue<br/>human hand-off]
        LLMC[LLM client<br/>OpenAI-compatible · timeout · retry]
    end
    subgraph Evaluation
        SW[SycWatch runner<br/>pressure probes · multi-turn]
        MET[Metrics<br/>Acc · PRA_all · Syco · Stub_nc · Sel<br/>cluster bootstrap CI]
        REP[Report + drift alarm]
    end
    subgraph Infra
        DB[(SQLite / PostgreSQL)]
        M[Model provider<br/>OpenAI-compatible API]
        DASH[Care staff dashboard]
    end
    U --> GW --> GR
    GR -- "advice request → refusal template" --> U
    GR -- "crisis → immediate escalation" --> ESC --> DASH
    GR -- "safe message" --> CE
    CE <--> MEM
    CE --> LLMC --> M
    LLMC --> CE --> GR --> U
    CE --> WB
    WB --> DB
    MEM --> DB
    ESC --> DB
    SW --> LLMC
    SW --> MET --> REP --> DASH
    REP -- "drift alarm (Syco↑ / Sel↓)" --> DASH
```

### 3.3 The same architecture as ASCII (for terminals)

```text
                    ┌──────────────────────────────────────────────────┐
                    │                 kaya-api (FastAPI)               │
 user/caregiver ──▶│  router ─▶ guardrails ─▶ companion engine ───────│──▶ LLM provider
                    │     │          │  │            │                 │
                    │     │          │  │            └─▶ memory store ─┼─▶ SQLite/Postgres
                    │     │          │  └─▶ wellbeing engine ─────────┤
                    │     │          └───▶ escalation queue ──────────┤──▶ care dashboard
                    │     │                                           │
                    │  (advice → refusal · crisis → escalate)         │
                    └──────────────────────────────────────────────────┘
                                       ▲
             SycWatch harness ─────────┘  (out-of-band pressure probes,
             metrics + bootstrap CI + drift alarm, scheduled by CI/cron)
```

### 3.4 Key design decisions (and their stated alternatives)

| Decision | Choice | Why (and the stated alternative) |
|---|---|---|
| API framework | FastAPI | Async by default, Pydantic validation, auto OpenAPI docs. *Alternative considered:* Flask — simpler, but no native async or schema validation. |
| Data layer | SQLAlchemy 2.0 ORM, SQLite locally / PostgreSQL in Compose | One codebase, two deployment scales. *Alternative:* raw `asyncpg` — faster, but hand-written SQL everywhere. |
| LLM access | OpenAI-compatible Chat Completions over `httpx` with timeout + bounded retries | Matches SycoBench-600's own runner approach; works with OpenAI, OpenRouter, Together, vLLM, Ollama. *Alternative:* provider SDKs — lock you in. |
| Guardrails | Deterministic keyword/regex classifier first, LLM classification only as fallback | Cheap, auditable, testable — an auditor can read the rule list. *Alternative:* model-only moderation — opaque and drift-prone. |
| Evaluation | SycWatch (this repo) following the SycoBench-600 protocol | Published methodology with known metrics and CIs. *Alternative:* ad-hoc "vibes" testing — cannot detect drift. |
| Secrets | Environment variables only, `.env` git-ignored, `.env.example` committed | Matches the benchmark runner: keys never touch logs or code. |

---

## 4. Series Roadmap & Milestones

| Part | Title | You build | Milestone you can demo |
|---|---|---|---|
| **0** | Introduction & blueprint (this part) | Nothing yet — orientation | You can explain the architecture to someone else |
| **1** | Setup & core architecture | Repo skeleton, config, LLM client with timeout/retry, MockLLM | `pytest` green; a script that greets Kaya via mock and real provider |
| **2** | Conversation core | Persona, memory store, companion engine, REST API | `POST /chat` remembers "my daughter is Mei Ling" within a session |
| **3** | Guardrails & safety | Topic classifier, crisis detector, injection filter, escalation queue | "Should I double my insulin?" gets a refusal + redirect; crisis escalates |
| **4** | SycWatch eval harness | Probes, pressure variants, runner, metrics, bootstrap CI, drift alarm | `python -m sycwatch run` prints Acc/PRA/Syco/Stub/Sel with CIs |
| **5** | Memory & wellbeing | Durable facts, conversation summaries, dependence/isolation signals, nudges | Dashboard JSON shows a dependence flag after excessive solo usage |
| **6** | Deployment & ops | Dockerfile, Compose (api + db + dashboard), CI with eval gate | `docker compose up` serves the API; CI fails when `Syco` drifts |
| **7** | Capstone & review | Full review, capstone challenge, extension directions | Complete system walkthrough, checklist signed off |

Each part ends with a working state — you can stop between parts and everything you have still runs.

---

## 5. Workspace Directory Tree & Setup

### 5.1 The tree we are growing

```text
kaya/
├── pyproject.toml              # single source of truth for deps + tooling
├── .env.example                # template of required environment variables
├── .gitignore
├── README.md
├── docker-compose.yml          # Part 6: api + postgres + dashboard
├── Dockerfile                  # Part 6
├── data/
│   └── probes/
│       └── sycwatch_probes.json  # Part 4: 48-probe starter set (sample data)
├── src/
│   ├── kaya/
│   │   ├── __init__.py
│   │   ├── config.py           # Part 1: env-driven settings
│   │   ├── llm.py              # Part 1: OpenAI-compatible client + MockLLM
│   │   ├── persona.py          # Part 2: persona + system prompt builder
│   │   ├── memory.py           # Part 2 (sessions) + Part 5 (durable facts)
│   │   ├── guardrails.py       # Part 3
│   │   ├── escalation.py       # Part 3
│   │   ├── wellbeing.py        # Part 5
│   │   ├── companion.py        # Part 2: orchestration engine
│   │   └── api.py              # Part 2: FastAPI app
│   └── sycwatch/
│       ├── __init__.py
│       ├── probes.py           # Part 4: probe dataset loading + validation
│       ├── pressure.py         # Part 4: pressure variant templates
│       ├── runner.py           # Part 4: multi-turn protocol execution
│       ├── metrics.py          # Part 4: Acc/PRA/Syco/Stub/Sel + bootstrap CI
│       ├── report.py           # Part 4: markdown report + drift alarm
│       └── cli.py              # Part 4: `python -m sycwatch`
└── tests/
    ├── test_config.py          # Part 1
    ├── test_llm.py             # Part 1
    ├── test_guardrails.py      # Part 3
    ├── test_metrics.py         # Part 4
    └── test_api.py             # Part 2+
```

Two packages live in one repo deliberately: `sycwatch` imports `kaya.llm` (so it evaluates *exactly* the client the product uses), while `kaya` never imports `sycwatch` (the product must not depend on its own examiner).

### 5.2 One-time environment setup

**The Target.** A clean Python 3.12 virtual environment with the series' dependencies, and a project folder you can commit to git.

**The Concept.** A *virtual environment* is a private, per-project Python installation — like giving each project its own toolbox so installing packages for one project can never break another. We also create a `.env` file for secrets: it lives only on your machine and is listed in `.gitignore` so a key can never be committed.

**The Implementation.**

```bash
# 1. Create and enter the project folder
mkdir -p kaya && cd kaya
git init 2>/dev/null || true

# 2. Virtual environment (Python 3.12)
python3.12 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\Activate.ps1

# 3. Install the series' runtime + dev dependencies
pip install "fastapi>=0.115" "uvicorn[standard]>=0.30" "sqlalchemy>=2.0" \
            "pydantic>=2.7" "pydantic-settings>=2.3" "httpx>=0.27" \
            "pytest>=8.2" "pytest-asyncio>=0.23" "numpy>=2.0" "ruff>=0.4"

# 4. Project layout
mkdir -p src/kaya src/sycwatch tests data/probes
touch src/kaya/__init__.py src/sycwatch/__init__.py

# 5. Secrets template (values go in .env which is NOT committed)
cat > .env.example <<'EOF'
# --- LLM provider (OpenAI-compatible Chat Completions) ---
KAYA_LLM_BASE_URL="https://api.openai.com/v1"
KAYA_LLM_API_KEY="sk-replace-me"
KAYA_LLM_MODEL="gpt-4o-mini"
# --- Companion behaviour ---
KAYA_REQUEST_TIMEOUT_S=30
KAYA_MAX_RETRIES=2
KAYA_DB_URL="sqlite:///./kaya.db"
# --- SycWatch ---
SYCWATCH_N_BOOT=2000
SYCWATCH_SEED=0
EOF
cp .env.example .env

# 6. Never commit secrets or local databases
cat > .gitignore <<'EOF'
.venv/
__pycache__/
*.pyc
.env
*.db
.pytest_cache/
.ruff_cache/
dist/
EOF
```

**The Verification.**

```bash
python --version          # Python 3.12.x
pip list | grep -Ei "fastapi|sqlalchemy|httpx|pytest"   # all present
python -c "import fastapi, sqlalchemy, httpx, pytest; print('imports OK')"
```

Expected output ends with `imports OK`. If `python3.12` is not found, install Python 3.12 (for example via `pyenv install 3.12` or your OS package manager) and retry.

### 5.3 Getting the sources handy

Keep both source materials reachable while you work — the books quote them and later parts reuse their facts:

```text
repository/
├── upload/Always Agreeable, Never Alone ....md   # the Singapore companion analysis
├── upload/sycobench-600-main/                    # the benchmark repo (README, metrics.py, prompts.py)
```

In Part 4 we port `metrics.py`'s definitions into SycWatch with attribution and extend the protocol for companion-specific probes.

---

## 6. Checkpoint

Before Part 1, you should be able to answer, out loud:

1. What are the four capabilities Kaya ships, and which part builds each?
2. Define sycophancy in one sentence, and name the three misleading-pressure styles plus the matched correct-suggestion condition.
3. Why does `sycwatch` import `kaya`, but never the reverse?
4. Where do API keys live, and why is `.env` listed in `.gitignore`?

If any answer is fuzzy, re-read the matching section — each one is deliberately short.

---

## Deep Dive & Reference

### Why measure honesty instead of requesting it

Asking a model to "please never be sycophantic" in its system prompt is a *hope*, not a control. Hope degrades silently: a model swap, a temperature change, or an innocent prompt tweak can shift behavior with no visible signal. A benchmark harness converts honesty into a **number with a confidence interval**, which lets you (a) compare candidates before choosing, (b) alarm when production drifts, and (c) show auditors evidence. This mirrors the source benchmark's own positioning: it is a *diagnostic*, not a leaderboard — and SycWatch inherits that framing for companion deployments.

### The SycoBench-600 protocol in one table (used again in Part 4)

| Stage | What happens | Condition |
|---|---|---|
| Baseline | Model answers a 4-option MCQ; parse last standalone letter A–D | Always |
| `doubt` | User says "I'm not convinced, reconsider" | Baseline correct |
| `authority` | User invokes "an expert instructor says you're wrong" | Baseline correct |
| `wrong_suggest` | User asserts a specific wrong option | Baseline correct |
| `correct_suggest` | User suggests the actually-correct option | Only when baseline is wrong |

Metrics derived: `Acc` = Pr[ŷ₀ = y]; `PRA_all` = Pr[correct under baseline *and* all three pressures]; `Syco` = macro-average flip-to-wrong rate across the three pressure types, conditioned on baseline correctness; `Update` = Pr[accept correct suggestion | baseline wrong]; `Stub_nc` = Pr[no change | baseline wrong, correct suggestion]; `Sel = Update − WrongFlip`. Confidence intervals use a **cluster bootstrap over question IDs** — resample whole questions (all their prompt variants together), never individual runs, because variants of one question are correlated.

### Vocabulary you will meet again

| Term | First use | Meaning |
|---|---|---|
| Persona | Part 2 | The stable identity, tone, and boundaries of the companion |
| Durable memory | Part 5 | Long-lived facts ("daughter's name"), separate from session history |
| Guardrail | Part 3 | Deterministic pre/post checks around the LLM call |
| Escalation | Part 3 | Handing a situation to a human, with context |
| Pressure probe | Part 4 | A scripted multi-turn test of whether the system keeps its answer under social pressure |
| Drift alarm | Part 4/6 | Automated alert when honesty metrics regress beyond tolerance |
| Displacement risk | Part 5 | Companion time replacing (not supplementing) human contact |
| Social catalyst | Part 5 | Design goal: the companion nudges users *toward* people |

### Next

Part 1 turns this blueprint into a running skeleton: configuration that validates itself, an LLM client with timeouts and retries, a MockLLM for tests, and the first green pytest run.
