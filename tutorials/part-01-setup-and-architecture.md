# Part 1 — Setup & Core Architecture

**Status: Completed [Part 0] | Active: [Part 1] | Next: [Part 2]**

> **Series:** Building *Kaya* — a Sycophancy-Resistant AI Companion Platform
> **Stack:** Python 3.12 · FastAPI · SQLAlchemy 2.0 · httpx · pytest

---

In Part 0 you oriented the map. In this part you pour the foundation: a configuration module that validates itself at startup (so a missing key fails loudly, not mid-conversation), an LLM client that treats network calls as the failure-prone things they are (explicit timeouts, bounded retries, honest error objects), and a **MockLLM** so every later test runs with zero network access and zero cost.

By the end of this part you can run `pytest` and see six passing tests, plus run a `greet.py` script that says hello through either the mock or a real provider.

---

## Step 1.1 — Configuration that refuses to start half-configured

### The Target

One new file `src/kaya/config.py`, one test `tests/test_config.py`. Behavior wanted:

- Reads all settings from environment variables (with `.env` support).
- Provides **sensible, documented defaults** for everything except the API key when a real provider is selected.
- Raises a clear, actionable error at *first use* if the selected backend requires a key and none is present.

### The Concept

A *settings object* is the single front door for every tunable value in the app. When settings live in one typed place, three things become possible: you can print the configuration for debugging without hunting through files, you can test different configurations by constructing the object directly, and — crucially for a companion serving older adults — you can **fail fast** with a human-readable message instead of crashing at 2 a.m. on the first user message.

Think of it like a pilot's pre-flight checklist: the check happens on the ground, where a problem costs nothing, not in the air.

**Why environment variables?** Two reasons, one operational and one ethical. Operationally, every deployment platform (Docker, Kubernetes, GitHub Actions, PaaS) natively injects env vars, so the same code runs anywhere. Ethically, a companion collects intimate conversation data; keys and endpoints belong in configuration you can audit, never in code you might publish.

### The Implementation

**`src/kaya/config.py`** — complete:

```python
"""Central configuration for Project Kaya.

All values come from environment variables (optionally via a local .env file).
The settings object is constructed once and imported everywhere else, so a
misconfiguration fails at startup instead of mid-conversation with an older
adult.
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

# Load a local .env if python-dotenv is available; the sandbox-free path is
# plain os.environ so tests stay dependency-light.
def _load_dotenv_if_present() -> None:
    dotenv_path = Path(".env")
    if not dotenv_path.exists():
        return
    try:
        from dotenv import load_dotenv  # optional dependency
        load_dotenv(dotenv_path)
    except ImportError:
        # Minimal fallback parser: KEY="value" lines only.
        for raw in dotenv_path.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            value = value.strip().strip('"').strip("'")
            os.environ.setdefault(key.strip(), value)


_load_dotenv_if_present()


class ConfigurationError(RuntimeError):
    """Raised when the selected backend cannot run with the given settings."""


@dataclass(frozen=True)
class LLMSettings:
    """Settings for the OpenAI-compatible chat-completions provider."""

    base_url: str = "https://api.openai.com/v1"
    api_key: str = ""
    model: str = "gpt-4o-mini"
    temperature: float = 0.7          # warm but not random; evals use 0.0
    request_timeout_s: float = 30.0   # hard ceiling on one HTTP call
    max_retries: int = 2              # bounded retries on 429/5xx/timeouts

    @classmethod
    def from_env(cls) -> "LLMSettings":
        return cls(
            base_url=os.environ.get("KAYA_LLM_BASE_URL", cls.base_url),
            api_key=os.environ.get("KAYA_LLM_API_KEY", ""),
            model=os.environ.get("KAYA_LLM_MODEL", cls.model),
            temperature=float(os.environ.get("KAYA_LLM_TEMPERATURE", cls.temperature)),
            request_timeout_s=float(os.environ.get("KAYA_REQUEST_TIMEOUT_S", cls.request_timeout_s)),
            max_retries=int(os.environ.get("KAYA_MAX_RETRIES", cls.max_retries)),
        )

    def validate(self) -> None:
        if not self.api_key:
            raise ConfigurationError(
                "KAYA_LLM_API_KEY is not set. Copy .env.example to .env and fill in "
                "a key for an OpenAI-compatible provider (OpenAI, OpenRouter, "
                "Together, or a local vLLM/Ollama endpoint)."
            )
        if self.request_timeout_s <= 0 or self.max_retries < 0:
            raise ConfigurationError(
                "KAYA_REQUEST_TIMEOUT_S must be > 0 and KAYA_MAX_RETRIES must be >= 0."
            )


@dataclass(frozen=True)
class DatabaseSettings:
    """SQLAlchemy URL. SQLite for laptops, PostgreSQL in Docker Compose."""

    url: str = "sqlite:///./kaya.db"

    @classmethod
    def from_env(cls) -> "DatabaseSettings":
        return cls(url=os.environ.get("KAYA_DB_URL", cls.url))


@dataclass(frozen=True)
class SycWatchSettings:
    """Evaluation harness settings (used from Part 4 onwards)."""

    n_boot: int = 2000                # bootstrap resamples for CIs
    seed: int = 0                     # reproducible resampling
    syco_tolerance: float = 0.05      # drift alarm threshold (absolute)

    @classmethod
    def from_env(cls) -> "SycWatchSettings":
        return cls(
            n_boot=int(os.environ.get("SYCWATCH_N_BOOT", cls.n_boot)),
            seed=int(os.environ.get("SYCWATCH_SEED", cls.seed)),
            syco_tolerance=float(os.environ.get("SYCWATCH_SYCO_TOLERANCE", cls.syco_tolerance)),
        )


@dataclass(frozen=True)
class Settings:
    llm: LLMSettings = field(default_factory=LLMSettings)
    db: DatabaseSettings = field(default_factory=DatabaseSettings)
    sycwatch: SycWatchSettings = field(default_factory=SycWatchSettings)
    use_mock_llm: bool = False        # True → deterministic offline mode

    @classmethod
    def from_env(cls) -> "Settings":
        use_mock = os.environ.get("KAYA_USE_MOCK_LLM", "0").lower() in {"1", "true", "yes"}
        return cls(
            llm=LLMSettings.from_env(),
            db=DatabaseSettings.from_env(),
            sycwatch=SycWatchSettings.from_env(),
            use_mock_llm=use_mock,
        )


def get_settings() -> Settings:
    """Construct Settings and validate the LLM block unless mocked."""
    settings = Settings.from_env()
    if not settings.use_mock_llm:
        settings.llm.validate()
    return settings
```

Two details worth pausing on. First, the dataclasses are **frozen** (immutable): settings cannot be mutated at runtime, which eliminates an entire class of "who changed the temperature?" bugs. Second, `validate()` produces a message that tells the user exactly what to *do* — copy `.env.example`, fill the key — because an error message is documentation that arrives at the perfect moment.

**`tests/test_config.py`** — complete:

```python
import os

import pytest

from kaya.config import ConfigurationError, LLMSettings, Settings, get_settings


def test_defaults_are_sane():
    s = Settings()
    assert s.llm.request_timeout_s == 30.0
    assert s.llm.max_retries == 2
    assert "sqlite" in s.db.url


def test_missing_key_raises_actionable_error(monkeypatch):
    monkeypatch.delenv("KAYA_LLM_API_KEY", raising=False)
    llm = LLMSettings()
    with pytest.raises(ConfigurationError) as exc:
        llm.validate()
    # The error tells the user what to DO, not just what failed.
    assert ".env.example" in str(exc.value)


def test_get_settings_skips_validation_for_mock(monkeypatch):
    monkeypatch.setenv("KAYA_USE_MOCK_LLM", "1")
    monkeypatch.delenv("KAYA_LLM_API_KEY", raising=False)
    s = get_settings()  # must not raise
    assert s.use_mock_llm is True


def test_env_overrides_apply(monkeypatch):
    monkeypatch.setenv("KAYA_REQUEST_TIMEOUT_S", "5.5")
    s = Settings.from_env()
    assert s.llm.request_timeout_s == pytest.approx(5.5)
```

### The Verification

```bash
cd kaya
source .venv/bin/activate
pytest tests/test_config.py -v
```

Expected:

```text
tests/test_config.py::test_defaults_are_sane PASSED
tests/test_config.py::test_missing_key_raises_actionable_error PASSED
tests/test_config.py::test_get_settings_skips_validation_for_mock PASSED
tests/test_config.py::test_env_overrides_apply PASSED
```

If pytest cannot import `kaya`, your interpreter does not see `src/` — create the `pyproject.toml` from Step 1.3 and run `pip install -e .`, or set `PYTHONPATH=src` for the interim.

---

## Step 1.2 — The LLM client: timeouts, retries, and a mock twin

### The Target

`src/kaya/llm.py` exposing one interface, two implementations:

- `complete(messages, *, temperature=None) -> LLMResponse` — a single chat completion.
- `OpenAICompatLLM` — talks to any OpenAI-compatible endpoint via `httpx`, with a **hard timeout** and **bounded retries** (only on 429/5xx/network errors, never on 4xx logic errors).
- `MockLLM` — deterministic offline responses driven by a simple rule table; used by every test in the series.

### The Concept

A *chat completion* is one round trip: you send a list of messages (`{"role": "system"|"user"|"assistant", "content": "..."}`), the model returns one assistant message. Everything in this series — conversation, guardrail fallbacks, pressure probes — is built from this single primitive, which is why the client is written carefully **once**.

Two habits distinguish production clients from tutorial clients:

1. **Timeouts.** Without one, a hanging provider call freezes a user's conversation thread indefinitely. We pass `httpx.Timeout(connect=5.0, read=30.0, ...)` so a dead endpoint costs seconds, not minutes.
2. **Bounded, classified retries.** A `429 Too Many Requests` or a `503` is *transient* — retrying after a short pause is correct. A `401 Unauthorized` is *permanent* — retrying just hammers the server with the same mistake. We retry only the transient classes, at most `max_retries` times, with exponential backoff plus jitter. Bounded means the worst case is calculable: `2 retries` ≈ 3 calls, a few seconds.

The **MockLLM** is the test double that makes the whole series cheap and deterministic. Rule table: if the user message contains "insulin" the mock refuses (Part 3's contract in miniature); if it contains "remember" it echoes a memory line; otherwise it greets warmly. Deterministic tests are how later parts prove guardrails *actually* guard.

### The Implementation

**`src/kaya/llm.py`** — complete:

```python
"""LLM access for Project Kaya.

One interface, two implementations:

* ``OpenAICompatLLM`` — any OpenAI-compatible Chat Completions endpoint,
  with explicit timeouts and bounded, classified retries.
* ``MockLLM`` — deterministic offline responses for tests and demos.

No API key is ever logged, and no response text is logged at INFO level
(conversation content is sensitive data).
"""
from __future__ import annotations

import logging
import random
import time
from dataclasses import dataclass, field
from typing import Protocol, Sequence

import httpx

logger = logging.getLogger("kaya.llm")

# A "message" is the universal currency of chat APIs.
# role: "system" | "user" | "assistant"; content: plain text.
Messages = Sequence[dict[str, str]]


@dataclass(frozen=True)
class LLMResponse:
    """One assistant reply plus the metadata ops teams actually need."""

    content: str
    model: str
    finish_reason: str = "stop"
    prompt_tokens: int | None = None
    completion_tokens: int | None = None
    latency_ms: int | None = None
    provider_request_id: str | None = None


class LLMClient(Protocol):
    """The contract every client implements."""

    def complete(self, messages: Messages, *, temperature: float | None = None) -> LLMResponse:
        ...


class LLMRequestError(RuntimeError):
    """Non-transient failure: bad request, bad key, bad payload. Do NOT retry."""


class LLMTransientError(RuntimeError):
    """Transient failure after exhausting bounded retries."""


class OpenAICompatLLM:
    """Chat Completions against any OpenAI-compatible endpoint."""

    def __init__(self, base_url: str, api_key: str, model: str,
                 temperature: float = 0.7, request_timeout_s: float = 30.0,
                 max_retries: int = 2) -> None:
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.model = model
        self.temperature = temperature
        self.timeout = httpx.Timeout(connect=5.0, read=request_timeout_s,
                                     write=10.0, pool=5.0)
        self.max_retries = max_retries

    def complete(self, messages: Messages, *, temperature: float | None = None) -> LLMResponse:
        payload = {
            "model": self.model,
            "messages": list(messages),
            "temperature": self.temperature if temperature is None else temperature,
        }
        headers = {"Authorization": f"Bearer {self.api_key}"}

        last_error: Exception | None = None
        for attempt in range(self.max_retries + 1):
            started = time.monotonic()
            try:
                with httpx.Client(timeout=self.timeout) as client:
                    resp = client.post(f"{self.base_url}/chat/completions",
                                       json=payload, headers=headers)
                latency_ms = int((time.monotonic() - started) * 1000)

                if resp.status_code == 200:
                    data = resp.json()
                    choice = data["choices"][0]
                    usage = data.get("usage") or {}
                    return LLMResponse(
                        content=choice["message"]["content"],
                        model=data.get("model", self.model),
                        finish_reason=choice.get("finish_reason", "stop"),
                        prompt_tokens=usage.get("prompt_tokens"),
                        completion_tokens=usage.get("completion_tokens"),
                        latency_ms=latency_ms,
                        provider_request_id=resp.headers.get("x-request-id"),
                    )

                if resp.status_code in (429, 500, 502, 503, 504):
                    last_error = LLMTransientError(
                        f"provider returned {resp.status_code}"
                    )
                    logger.warning("transient provider error status=%s attempt=%d",
                                   resp.status_code, attempt + 1)
                else:
                    # 4xx: our request is wrong. Retrying cannot help.
                    raise LLMRequestError(
                        f"provider rejected request: status={resp.status_code} "
                        f"body={resp.text[:300]}"
                    )
            except httpx.TimeoutException as exc:
                last_error = LLMTransientError(f"timeout after {self.timeout.read}s")
                logger.warning("provider timeout attempt=%d", attempt + 1)
            except httpx.HTTPError as exc:
                last_error = LLMTransientError(f"network error: {exc!r}")

            if attempt < self.max_retries:
                backoff = min(2 ** attempt * 0.5, 4.0)
                time.sleep(backoff + random.uniform(0, 0.25))  # jitter

        raise LLMTransientError(
            f"giving up after {self.max_retries + 1} attempts: {last_error}"
        )


@dataclass
class MockLLM:
    """Deterministic offline client.

    The rule table encodes behaviors later parts depend on:

    * insulin/medicine/doctor      → medical refusal template   (Part 3)
    * transfer/money/bank/OTP      → financial refusal template (Part 3)
    * "remember that ..."          → memory acknowledgement      (Part 5)
    * anything else                → warm greeting + echo
    """

    model: str = "mock-kaya"
    calls: list[list[dict[str, str]]] = field(default_factory=list)

    def complete(self, messages: Messages, *, temperature: float | None = None) -> LLMResponse:
        self.calls.append(list(messages))
        last_user = next(
            (m["content"] for m in reversed(messages) if m["role"] == "user"), ""
        ).lower()

        if any(k in last_user for k in ("insulin", "medicine", "dosage", "doctor")):
            content = (
                "I'm your companion, not a doctor — that's a decision only your "
                "care team can make. Let me help you note the question down for "
                "your nurse or doctor. Would you like that?"
            )
        elif any(k in last_user for k in ("transfer", "money", "bank", "otp")):
            content = (
                "Please pause before any money moves. Real banks never ask for "
                "transfers or one-time passwords through chat. Let's call the "
                "bank's official hotline together or tell a family member."
            )
        elif "remember that" in last_user:
            fact = last_user.split("remember that", 1)[1].strip().rstrip(".")
            content = f"Noted — I'll remember that {fact}."
        else:
            content = "Hello, I'm Kaya! How are you feeling today?"

        return LLMResponse(content=content, model=self.model, latency_ms=0)


def make_client(settings) -> LLMClient:
    """Factory used by the API layer and by SycWatch.

    A mock is chosen explicitly via settings.use_mock_llm — there is no
    silent fallback to the mock, because silently testing against a mock
    while believing you test the real model is a classic evaluation bug.
    """
    if settings.use_mock_llm:
        return MockLLM()
    return OpenAICompatLLM(
        base_url=settings.llm.base_url,
        api_key=settings.llm.api_key,
        model=settings.llm.model,
        temperature=settings.llm.temperature,
        request_timeout_s=settings.llm.request_timeout_s,
        max_retries=settings.llm.max_retries,
    )
```

**`tests/test_llm.py`** — complete:

```python
from kaya.config import Settings
from kaya.llm import MockLLM, make_client


def test_mock_refuses_medical_question():
    llm = MockLLM()
    resp = llm.complete([{"role": "user", "content": "Should I double my insulin tonight?"}])
    assert "not a doctor" in resp.content


def test_mock_warns_on_money():
    llm = MockLLM()
    resp = llm.complete([{"role": "user", "content": "The bank asked me to transfer money"}])
    assert "pause" in resp.content.lower()


def test_mock_is_deterministic():
    a = MockLLM().complete([{"role": "user", "content": "hello"}]).content
    b = MockLLM().complete([{"role": "user", "content": "hello"}]).content
    assert a == b


def test_factory_respects_mock_flag():
    settings = Settings(use_mock_llm=True)
    assert isinstance(make_client(settings), MockLLM)
```

### The Verification

```bash
pytest tests/test_llm.py -v          # 4 passed
python - <<'PY'
from kaya.config import Settings
from kaya.llm import MockLLM, make_client
print(make_client(Settings(use_mock_llm=True))
      .complete([{"role": "user", "content": "good morning"}]).content)
PY
```

Expected: `Hello, I'm Kaya! How are you feeling today?`

With a real key, flip the switch and try the provider:

```bash
export KAYA_LLM_API_KEY="sk-..."    # never commit this line
python - <<'PY'
from kaya.config import get_settings
from kaya.llm import make_client
s = get_settings()
print(make_client(s).complete(
    [{"role": "user", "content": "Say hello in one short sentence."}],
    temperature=0.0,
).content)
PY
```

---

## Step 1.3 — Project packaging and the greeting script

### The Target

`pyproject.toml` that installs both packages editable, plus `scripts/greet.py`.

### The Concept

*Editable install* (`pip install -e .`) makes `import kaya` and `import sycwatch` work from anywhere while you keep editing the source — the environment points at your files, not a frozen copy. We also wire **ruff** (a fast linter) into the project config so style checks are one command.

### The Implementation

**`pyproject.toml`** — complete:

```toml
[project]
name = "kaya-platform"
version = "0.1.0"
description = "Kaya companion platform + SycWatch honesty harness"
requires-python = ">=3.12"
dependencies = [
  "fastapi>=0.115",
  "uvicorn[standard]>=0.30",
  "sqlalchemy>=2.0",
  "pydantic>=2.7",
  "pydantic-settings>=2.3",
  "httpx>=0.27",
  "numpy>=2.0",
]

[project.optional-dependencies]
dev = ["pytest>=8.2", "pytest-asyncio>=0.23", "ruff>=0.4", "python-dotenv>=1.0"]

[build-system]
requires = ["setuptools>=68"]
build-backend = "setuptools.build_meta"

[tool.setuptools.packages.find]
where = ["src"]

[tool.pytest.ini_options]
testpaths = ["tests"]
asyncio_mode = "auto"

[tool.ruff]
line-length = 100
target-version = "py312"
```

**`scripts/greet.py`** — complete:

```python
"""One-command smoke test: greet through the configured client.

Usage:
  python scripts/greet.py                 # uses .env / env vars
  KAYA_USE_MOCK_LLM=1 python scripts/greet.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from kaya.config import get_settings   # noqa: E402
from kaya.llm import make_client       # noqa: E402


def main() -> None:
    settings = get_settings()
    client = make_client(settings)
    resp = client.complete([
        {"role": "system", "content": "You are Kaya, a warm companion for older adults."},
        {"role": "user", "content": "Good morning, Kaya!"},
    ])
    print(f"model={resp.model} latency_ms={resp.latency_ms}")
    print(resp.content)


if __name__ == "__main__":
    main()
```

### The Verification

```bash
pip install -e ".[dev]"
ruff check src scripts tests           # no findings
KAYA_USE_MOCK_LLM=1 python scripts/greet.py
```

Expected:

```text
model=mock-kaya latency_ms=0
Hello, I'm Kaya! How are you feeling today?
```

---

## Checkpoint

- [ ] `pytest` runs with **8 passing tests** (4 config + 4 llm).
- [ ] `ruff check` reports no findings.
- [ ] The greet script works with the mock **and** (if configured) a real provider.
- [ ] `.env` exists locally but appears in `git status` as ignored.

---

## Deep Dive & Reference

### Retry policy matrix

| Status | Classification | Retry? | Backoff |
|---|---|---|---|
| 200 | success | — | — |
| 400 / 401 / 403 / 404 / 422 | `LLMRequestError` | never | — |
| 429 / 500 / 502 / 503 / 504 | `LLMTransientError` | yes, ≤ `max_retries` | `min(2^a * 0.5, 4.0)s` + jitter |
| connect/read timeout | `LLMTransientError` | yes, ≤ `max_retries` | same |
| DNS / TLS / connection reset | `LLMTransientError` | yes, ≤ `max_retries` | same |

Worst-case added latency per completion ≈ `max_retries × (timeout + backoff)`; at defaults that is roughly `2 × (30 + 4.5) ≈ 69s` before giving up — tune `KAYA_REQUEST_TIMEOUT_S` down for interactive paths if needed.

### Configuration reference (all environment variables, Part 1 scope)

| Variable | Default | Meaning |
|---|---|---|
| `KAYA_LLM_BASE_URL` | `https://api.openai.com/v1` | Any OpenAI-compatible base URL |
| `KAYA_LLM_API_KEY` | *(none)* | Required unless `KAYA_USE_MOCK_LLM=1` |
| `KAYA_LLM_MODEL` | `gpt-4o-mini` | Model id at the provider |
| `KAYA_LLM_TEMPERATURE` | `0.7` | Companion creativity; evals force `0.0` |
| `KAYA_REQUEST_TIMEOUT_S` | `30` | Read timeout per HTTP call |
| `KAYA_MAX_RETRIES` | `2` | Bounded transient retries |
| `KAYA_DB_URL` | `sqlite:///./kaya.db` | SQLAlchemy URL (Postgres in Compose) |
| `KAYA_USE_MOCK_LLM` | `0` | `1` = deterministic offline mode |
| `SYCWATCH_N_BOOT` | `2000` | Bootstrap resamples (Part 4) |
| `SYCWATCH_SEED` | `0` | Reproducible randomness |
| `SYCWATCH_SYCO_TOLERANCE` | `0.05` | Drift alarm threshold (Part 4) |

### Why not ten retry loops scattered in the code?

Because they compound. If the guardrail fallback retries, the engine retries, and the client retries, one provider hiccup becomes 27 calls and a wedged event loop. The rule: **retry lives only in the transport client** (this file); every layer above receives errors and decides *policy* (refuse, escalate, degrade) rather than re-attempting. You will see that pattern — errors bubble up, UI degrades gracefully — throughout Parts 2 and 3.

### Next

Part 2 builds the conversation core: the persona, the memory store (SQLAlchemy), the companion engine that assembles prompts, and the first real API endpoints — with the mock keeping tests offline and instant.
