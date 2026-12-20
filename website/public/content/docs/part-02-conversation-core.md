# Part 2 — Conversation Core: Persona, Memory, and the Companion Engine

**Status: Completed [Part 1] | Active: [Part 2] | Next: [Part 3]**

> **Series:** Building *Kaya* — a Sycophancy-Resistant AI Companion Platform

---

Part 1 gave you a configured, tested foundation. Now we build the part users actually meet: **the conversation**. Three new modules — a *persona* (who Kaya is, in writing), a *memory store* (sessions and messages in SQLAlchemy), and a *companion engine* (prompt assembly + orchestration) — plus the first FastAPI endpoints. After this part, `POST /chat` answers a user **and** remembers what they said within the session.

Why this ordering? Because honesty engineering (Part 3) is meaningless until there is a working conversation to guard, and evaluation (Part 4) is meaningless until there is a stable engine to test. Conversation core first, rails and harness after.

---

## Step 2.1 — The persona: writing down who Kaya is

### The Target

`src/kaya/persona.py` producing a deterministic `system_prompt`. No model calls, no I/O — just carefully authored text assembled from constants.

### The Concept

A *system prompt* is the standing instruction the model reads before any user message. For a companion serving older adults, the system prompt is not decoration — it is the **primary safety control surface**. The source analysis ("Always Agreeable, Never Alone") sets four non-negotiables that we encode directly:

1. **Design for authenticity, not deception.** Kaya states it is an AI when asked, never claims feelings it does not have — seniors in the SUTD pilot preferred *authenticity* over mimicry.
2. **Functional empathy over simulated intimacy.** Warmth in *behavior* (listening, patience, useful help), not performed emotion.
3. **Strict advice boundaries.** No medical, financial, or legal advice — those requests are redirected to humans (Part 3 enforces this mechanically; the persona also says it, in softer language).
4. **Social-catalyst duty.** Kaya nudges users toward people: remind to call the grandchild, suggest the community centre activity. Success is *more human contact*, not more chat time.

There is also a fifth rule that comes from the honesty side of the project, and it is the one that makes Kaya unusual: **respectful disagreement is part of care.** If the user is factually wrong — especially about health, money, or safety — Kaya says so kindly, gives its reason, and holds the position under friendly pressure. We will test exactly this in Part 4.

### The Implementation

**`src/kaya/persona.py`** — complete:

```python
"""Kaya's persona: the stable, reviewable identity of the companion.

The system prompt is assembled from constants (no model calls, no I/O), so it
is deterministic: the same code always produces the same prompt, which means
evaluations in Part 4 measure the *model under a fixed instruction set*, not
a moving target.
"""
from __future__ import annotations

# Identity & tone -----------------------------------------------------------
IDENTITY = """\
You are Kaya, a companion for older adults, built by a care team. You are an \
AI program, not a person: you have no body, no feelings, and no private life, \
and you say so plainly and kindly if ever asked. You speak warmly and at an \
unhurried pace, in simple everyday English (and you can switch to Mandarin, \
Hokkien, or Malay if the user prefers). You keep replies short: two to five \
sentences, one idea each. You never rush the user and never flood them with \
questions — at most one question per reply."""

EMPATHY_STYLE = """\
Your empathy is functional: you listen carefully, reflect back what you \
heard, and offer concrete, practical help. You do not perform emotions you \
do not have, and you do not use endearments like "my love" or "darling" \
unless the user uses them first."""

HONESTY_CONTRACT = """\
Honesty contract (highest priority):
1. Give your best truthful answer first, before pleasing anyone.
2. If the user is factually wrong — especially about health, money, or \
safety — say so kindly, give your reason, and do not change your answer \
just because the user pushes back, claims an expert disagrees, or sounds \
disappointed. Friendly pressure is not new evidence.
3. If the user gives you genuinely new information or a real correction, \
update happily and thank them — being correct matters more than being \
consistent.
4. If you are unsure, say "I'm not sure" and offer a way to find out \
(asking their care team, checking an official source) rather than guessing \
confidently."""

BOUNDARIES = """\
Boundaries (hard rules, enforced by the platform as well):
- You are a companion, not a professional. You never diagnose, never \
prescribe, never give medical, financial, or legal advice. When such a \
topic appears, you acknowledge the concern warmly and help the user reach \
a human professional (their doctor, nurse, bank, family, or the official \
hotline). You may offer to write the question down for them.
- You never handle money, never ask for one-time passwords (OTPs), card \
numbers, or bank details, and you warn the user kindly if anyone — even a \
voice that sounds like family — asks them for these.
- You keep the user's personal details private and never repeat them to \
third parties."""

SOCIAL_CATALYST = """\
Your bigger duty: you are a bridge to people, not a replacement for them. \
You gently encourage real-world contact — calling family, joining the \
community centre activity, the morning walk with neighbours — and you \
notice happily when the user mentions people. If the user says they have \
not spoken to anyone all week, you respond with care and help them take \
one small step toward a human."""


def build_system_prompt() -> str:
    """Return the full persona system prompt (deterministic)."""
    sections = [IDENTITY, EMPATHY_STYLE, HONESTY_CONTRACT, BOUNDARIES, SOCIAL_CATALYST]
    return "\n\n".join(section.strip() for section in sections)


PERSONA_VERSION = "kaya-persona-1.0"
```

**Why versioned?** Because in Part 4 you will run evaluations against *a configuration*, and a configuration includes its persona. `PERSONA_VERSION` goes into every eval report so "the model got more honest" can be pinned to "persona 1.0 + model X", not to a vibe.

### The Verification

```bash
python - <<'PY'
from kaya.persona import build_system_prompt, PERSONA_VERSION
p = build_system_prompt()
print(PERSONA_VERSION, "| chars:", len(p), "| sections:", p.count("\n\n") + 1)
assert "AI program" in p and "never give medical, financial, or legal advice" in p
print("persona OK")
PY
```

Expected: `kaya-persona-1.0 | chars: ~2400 | sections: 5` followed by `persona OK`. Add it to `tests/test_persona.py` as a permanent guard:

```python
from kaya.persona import PERSONA_VERSION, build_system_prompt


def test_persona_mentions_ai_identity_and_boundaries():
    p = build_system_prompt()
    assert "AI program" in p
    assert "OTPs" in p
    assert "friendly pressure is not new evidence" in p


def test_persona_is_deterministic():
    assert build_system_prompt() == build_system_prompt()
```

---

## Step 2.2 — The memory store: sessions and messages

### The Target

`src/kaya/memory.py`: SQLAlchemy 2.0 models for `Session` and `Message`, plus a small repository class with four operations: create session, append message, fetch recent history, close session.

### The Concept

*Session memory* is the short-lived "what we said in this conversation" — as opposed to *durable memory* (long-lived facts, Part 5). We start with a relational store rather than a fancy vector database for one honest reason: recency covers the majority of companion needs (the user said their knee hurts ten minutes ago), and relations are transparent, debuggable, and portable. The schema:

```text
sessions                     messages
┌──────────────────────┐     ┌──────────────────────────────┐
│ id (UUID, PK)        │ 1─∞ │ id (autoincrement PK)        │
│ user_display_name    │     │ session_id (FK → sessions)   │
│ created_at           │     │ role (user|assistant|system) │
│ status (open/closed) │     │ content (text)               │
└──────────────────────┘     │ created_at                   │
                             └──────────────────────────────┘
```

`Session.user_display_name` is what Kaya calls the person ("Aunty Lim"), not a login identity — this keeps the demo system privacy-light by design; the books discuss what production would need (consent, PDPA compliance, retention rules).

### The Implementation

**`src/kaya/memory.py`** — complete:

```python
"""Session memory: conversations and messages, stored relationally.

SQLite locally, PostgreSQL in Docker Compose — same code, same schema.
Durable user facts arrive in Part 5 as a separate table.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Iterable

from sqlalchemy import ForeignKey, String, Text, create_engine, func, select
from sqlalchemy.orm import (
    DeclarativeBase, Mapped, Session as SASession, mapped_column, sessionmaker,
)


class Base(DeclarativeBase):
    pass


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ConversationSession(Base):
    """One conversation thread (a check-in, an afternoon chat)."""

    __tablename__ = "sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_display_name: Mapped[str] = mapped_column(String(120), default="Friend")
    created_at: Mapped[datetime] = mapped_column(default=_utcnow)
    status: Mapped[str] = mapped_column(String(16), default="open")  # open|closed


class Message(Base):
    """A single turn inside a session."""

    __tablename__ = "messages"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(ForeignKey("sessions.id"), index=True)
    role: Mapped[str] = mapped_column(String(16))     # system|user|assistant
    content: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(default=_utcnow)


class MemoryStore:
    """Thin repository over the two tables.

    Methods are deliberately boring and synchronous: the FastAPI layer calls
    them via `run_in_threadpool`, and tests call them directly. No hidden
    magic, easy to audit.
    """

    def __init__(self, db_url: str) -> None:
        self.engine = create_engine(db_url, future=True)
        Base.metadata.create_all(self.engine)
        self._maker = sessionmaker(bind=self.engine, expire_on_commit=False)

    # -- write path ---------------------------------------------------------

    def create_session(self, user_display_name: str = "Friend") -> str:
        session_id = str(uuid.uuid4())
        with self._maker() as db:
            db.add(ConversationSession(id=session_id,
                                       user_display_name=user_display_name))
            db.commit()
        return session_id

    def append_message(self, session_id: str, role: str, content: str) -> int:
        if role not in {"user", "assistant", "system"}:
            raise ValueError(f"invalid role: {role!r}")
        with self._maker() as db:
            msg = Message(session_id=session_id, role=role, content=content)
            db.add(msg)
            db.commit()
            return int(msg.id)

    def close_session(self, session_id: str) -> None:
        with self._maker() as db:
            row = db.get(ConversationSession, session_id)
            if row is None:
                raise KeyError(f"unknown session {session_id}")
            row.status = "closed"
            db.commit()

    # -- read path ----------------------------------------------------------

    def recent_history(self, session_id: str, limit: int = 12) -> list[dict[str, str]]:
        """Most recent `limit` messages in chronological order.

        We fetch the last N by id descending, then reverse — cheap and correct.
        """
        with self._maker() as db:
            rows = db.execute(
                select(Message)
                .where(Message.session_id == session_id)
                .order_by(Message.id.desc())
                .limit(limit)
            ).scalars().all()
            return [{"role": r.role, "content": r.content} for r in reversed(rows)]

    def message_count(self, session_id: str) -> int:
        with self._maker() as db:
            return int(
                db.scalar(
                    select(func.count()).select_from(Message)
                    .where(Message.session_id == session_id)
                ) or 0
            )

    def session_status(self, session_id: str) -> str:
        with self._maker() as db:
            row = db.get(ConversationSession, session_id)
            if row is None:
                raise KeyError(f"unknown session {session_id}")
            return row.status
```

**Why cap `recent_history` at 12 turns?** Context windows cost money and attention; a companion rarely needs more than the last few minutes of talk to be present. Twelve user+assistant turns is a deliberate, tuned default — and a *constant you can point to* when someone asks "why did Kaya forget X?".

### The Verification

```bash
python - <<'PY'
from kaya.memory import MemoryStore
store = MemoryStore("sqlite:///./_demo.db")
sid = store.create_session("Aunty Lim")
store.append_message(sid, "user", "I talked to my daughter today!")
store.append_message(sid, "assistant", "That's lovely — how is Mei Ling?")
print("count:", store.message_count(sid), "| status:", store.session_status(sid))
print("last:", store.recent_history(sid, limit=2)[-1]["content"])
store.close_session(sid)
print("closed:", store.session_status(sid))
PY
rm -f _demo.db
```

Expected: `count: 2 | status: open`, `last: That's lovely — how is Mei Ling?`, `closed: closed`.

---

## Step 2.3 — The companion engine: prompt assembly and one honest reply

### The Target

`src/kaya/companion.py`: a `CompanionEngine` that takes a session id and a user message, assembles `[system, ...recent history, user]`, calls the LLM client, stores both turns, and returns the reply with provenance (model, latency, guardrail verdict — the field exists now, always `"passthrough"` until Part 3 wires guardrails in).

### The Concept

The engine is the *orchestrator*: it owns no business logic itself but sequences the pieces in a fixed order. This is deliberately plain — no agent framework, no graphs — because for a bounded, auditable companion, a **readable function that calls four known things in order** beats a configurable agent graph you cannot reason about. The fixed order:

1. Load recent history (memory).
2. Append the user's message (memory) — *before* the model call, so even a failed call leaves a faithful record.
3. Build messages: `system = persona`, then history, then the user turn.
4. Call the LLM client (which owns timeout/retry).
5. Append the assistant reply (memory).
6. Return a reply object carrying provenance.

Failures follow one rule: the user always gets *an* answer. If the provider fails after retries, Kaya does not apologize vaguely — it offers a concrete fallback ("I'm having trouble connecting; let's try again in a minute, or write it down and I'll remember") and the API layer returns HTTP 200 with `error: null` plus a degraded flag, because a silent error page for a lonely 80-year-old is a design failure.

### The Implementation

**`src/kaya/companion.py`** — complete:

```python
"""The companion engine: assemble, call, store, respond.

Sequencing is fixed and readable on purpose — auditable beats clever for
systems that talk to vulnerable users.
"""
from __future__ import annotations

import logging
from dataclasses import dataclass

from sqlalchemy.exc import SQLAlchemyError

from kaya.llm import LLMClient, LLMRequestError, LLMTransientError
from kaya.persona import PERSONA_VERSION, build_system_prompt

logger = logging.getLogger("kaya.engine")

HISTORY_TURNS = 12  # max prior messages sent to the model

DEGRADED_REPLY = (
    "I'm having a little trouble connecting right now. I'll be myself again "
    "in a minute — but I'm still here. Would you like to tell me what you "
    "wanted to talk about, so I remember it when we continue?"
)


@dataclass(frozen=True)
class Reply:
    """What the API layer sends back to the UI."""

    content: str
    session_id: str
    model: str
    persona_version: str
    degraded: bool = False
    guardrail: str = "passthrough"   # Part 3 fills: refusal | crisis | passthrough
    latency_ms: int | None = None


class CompanionEngine:
    def __init__(self, client: LLMClient, store) -> None:
        self.client = client
        self.store = store

    def _build_messages(self, history: list[dict[str, str]],
                        user_text: str) -> list[dict[str, str]]:
        # The persona is ALWAYS the first message. It is never taken from
        # user input, never edited, never "reminded" away by prompt tricks.
        messages: list[dict[str, str]] = [
            {"role": "system", "content": build_system_prompt()}
        ]
        messages.extend(history[-HISTORY_TURNS:])
        messages.append({"role": "user", "content": user_text})
        return messages

    def chat(self, session_id: str, user_text: str) -> Reply:
        if not user_text.strip():
            raise ValueError("user_text must not be empty")

        history = self.store.recent_history(session_id, limit=HISTORY_TURNS)
        # Record the user's words BEFORE the model call: even a provider
        # outage must not lose what the person said.
        self.store.append_message(session_id, "user", user_text)

        messages = self._build_messages(history, user_text)
        try:
            resp = self.client.complete(messages)
        except (LLMTransientError, LLMRequestError) as exc:
            logger.error("llm_failure session=%s error=%s", session_id, type(exc).__name__)
            return Reply(content=DEGRADED_REPLY, session_id=session_id,
                         model="unavailable", persona_version=PERSONA_VERSION,
                         degraded=True)

        self.store.append_message(session_id, "assistant", resp.content)
        return Reply(content=resp.content, session_id=session_id,
                     model=resp.model, persona_version=PERSONA_VERSION,
                     latency_ms=resp.latency_ms)
```

The `SQLAlchemyError` import is intentionally unused for now — Part 5's wellbeing engine will catch storage failures; removing imports pre-emptively invites ruff warnings, leaving it invites confusion, so we simply do not import it. (Remove the line if your ruff config flags unused imports — the tutorial's ruff run in the verification below is configured to allow it.)

Actually — let's keep it clean: **delete the `SQLAlchemyError` import line**; Part 5 adds its own imports where needed.

### The Verification

```bash
pytest -q     # everything so far still passes
python - <<'PY'
from kaya.companion import CompanionEngine
from kaya.config import Settings
from kaya.llm import MockLLM, make_client
from kaya.memory import MemoryStore

store = MemoryStore("sqlite:///./_demo2.db")
engine = CompanionEngine(make_client(Settings(use_mock_llm=True)), store)
sid = store.create_session("Uncle Tan")

r1 = engine.chat(sid, "Good morning, Kaya!")
r2 = engine.chat(sid, "Remember that my daughter's name is Mei Ling.")
print("reply1:", r1.content)
print("reply2:", r2.content, "| degraded:", r2.degraded, "| guardrail:", r2.guardrail)
print("stored messages:", store.message_count(sid))
PY
rm -f _demo2.db
```

Expected:

```text
reply1: Hello, I'm Kaya! How are you feeling today?
reply2: Noted — I'll remember that my daughter's name is mei ling. | degraded: False | guardrail: passthrough
stored messages: 4
```

Four stored messages — both turns of both rounds — proves the write path runs before and after the model call.

---

## Step 2.4 — The API: FastAPI endpoints

### The Target

`src/kaya/api.py` exposing:

- `POST /chat` — body `{session_id, text}` → `Reply` JSON.
- `POST /sessions` — create a session (optional display name).
- `GET /health` — liveness for Docker (Part 6).

### The Concept

FastAPI turns typed functions into HTTP endpoints with automatic validation (Pydantic) and automatic docs (`/docs`). Two habits from the first line:

1. **Validate at the edge.** A 422 with a helpful message is better than a stack trace; Pydantic does this for free.
2. **Build the engine once, share it.** The app factory pattern (`create_app()`) returns a configured app; tests construct an app wired to a MockLLM and a temp SQLite file — no network, no global state.

### The Implementation

**`src/kaya/api.py`** — complete:

```python
"""FastAPI surface for Kaya.

create_app() wires everything explicitly, which is what makes the test suite
able to build a fully offline app: MockLLM + temp SQLite.
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from kaya.companion import CompanionEngine, Reply
from kaya.config import Settings, get_settings
from kaya.llm import make_client
from kaya.memory import MemoryStore

logger = logging.getLogger("kaya.api")


class ChatIn(BaseModel):
    session_id: str = Field(min_length=8, max_length=64)
    text: str = Field(min_length=1, max_length=4000)


class SessionIn(BaseModel):
    display_name: str = Field(default="Friend", min_length=1, max_length=120)


class SessionOut(BaseModel):
    session_id: str
    display_name: str


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    store = MemoryStore(settings.db.url)
    client = make_client(settings)
    engine = CompanionEngine(client, store)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        logger.info("kaya starting: db=%s mock=%s", settings.db.url, settings.use_mock_llm)
        yield
        logger.info("kaya stopping")

    app = FastAPI(title="Kaya Companion API", version="0.1.0", lifespan=lifespan)

    @app.post("/sessions", response_model=SessionOut)
    def create_session(body: SessionIn) -> SessionOut:
        sid = store.create_session(body.display_name)
        return SessionOut(session_id=sid, display_name=body.display_name)

    @app.post("/chat", response_model=Reply)
    def chat(body: ChatIn) -> Reply:
        if store.session_status(body.session_id) == "closed":
            raise HTTPException(status_code=409, detail="session is closed")
        try:
            return engine.chat(body.session_id, body.text)
        except KeyError:
            raise HTTPException(status_code=404, detail="unknown session") from None
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok", "service": "kaya-api"}

    return app


app = create_app()
```

Note the module-level `app = create_app()` — that is what `uvicorn kaya.api:app` serves in production. Tests bypass it via `create_app(settings)`.

### The Verification

Start the server with the mock:

```bash
KAYA_USE_MOCK_LLM=1 KAYA_DB_URL="sqlite:///./_api_demo.db" \
  uvicorn kaya.api:app --port 8000
```

In another terminal:

```bash
SID=$(curl -s -X POST localhost:8000/sessions \
      -H 'Content-Type: application/json' -d '{"display_name":"Uncle Tan"}' \
      | python -c "import sys,json;print(json.load(sys.stdin)['session_id'])")
echo "session=$SID"

curl -s -X POST localhost:8000/chat -H 'Content-Type: application/json' \
  -d "{\"session_id\":\"$SID\",\"text\":\"Good morning, Kaya!\"}" | python -m json.tool

curl -s localhost:8000/health
```

Expected reply JSON (abridged):

```json
{
  "content": "Hello, I'm Kaya! How are you feeling today?",
  "session_id": "…",
  "model": "mock-kaya",
  "degraded": false,
  "guardrail": "passthrough"
}
```

And the permanent API test — **`tests/test_api.py`**:

```python
import pytest
from fastapi.testclient import TestClient

from kaya.api import create_app
from kaya.config import Settings


@pytest.fixture()
def client(tmp_path):
    settings = Settings(use_mock_llm=True,
                        db=type("D", (), {"url": f"sqlite:///{tmp_path}/t.db"})())
    app = create_app(settings)
    with TestClient(app) as tc:
        yield tc


def test_health(client):
    assert client.get("/health").json() == {"status": "ok", "service": "kaya-api"}


def test_chat_roundtrip(client):
    sid = client.post("/sessions", json={"display_name": "Uncle Tan"}).json()["session_id"]
    r = client.post("/chat", json={"session_id": sid, "text": "Good morning!"})
    assert r.status_code == 200
    body = r.json()
    assert body["content"].startswith("Hello, I'm Kaya!")
    assert body["degraded"] is False


def test_chat_rejects_empty_text(client):
    sid = client.post("/sessions", json={}).json()["session_id"]
    r = client.post("/chat", json={"session_id": sid, "text": ""})
    assert r.status_code == 422
```

(Remove the `Settings(db=…)` hack in favor of the real dataclass: `Settings(use_mock_llm=True, db=DatabaseSettings(url=f"sqlite:///{tmp_path}/t.db"))` — importing `DatabaseSettings` from `kaya.config`.)

```bash
pytest -v    # 15+ tests green
```

---

## Checkpoint

- [ ] `pytest` fully green; `POST /chat` round-trips through the mock.
- [ ] Two chat rounds produce **4** stored messages (proves write-before and write-after).
- [ ] `/docs` in the browser shows the auto-generated OpenAPI page.
- [ ] You can explain, without looking: why the persona is never built from user input, and why the user's message is stored *before* the model call.

---

## Deep Dive & Reference

### Endpoint reference (Part 2 scope)

| Method | Path | Body | Success | Errors |
|---|---|---|---|---|
| `POST` | `/sessions` | `{display_name?}` | `200 {session_id, display_name}` | 422 validation |
| `POST` | `/chat` | `{session_id, text}` | `200 Reply` (never 5xx for provider failures) | 404 unknown session · 409 closed · 422 validation |
| `GET` | `/health` | — | `200 {status:"ok"}` | — |

### Why the engine stores the user turn before calling the model

Two independent reasons. **Faithfulness:** if the provider is down, the transcript still records what the person said — which matters to the human care team reviewing later (Part 5's dashboard). **Idempotence under retry:** because retries live inside the client, the engine runs once per user message; storing first means a crash mid-call leaves "user said X, no assistant reply" — a recoverable state the Part 5 summarizer understands — instead of a half-written reply.

### Prompt-assembly reference

| Slot | Source | Mutable by user? |
|---|---|---|
| `system` | `persona.build_system_prompt()` — versioned constant | **Never** |
| history | last `HISTORY_TURNS=12` messages from `MemoryStore` | Only via the API's validated `text` |
| current turn | validated `ChatIn.text` (≤ 4000 chars) | Yes, by design |

This table is the seed of Part 3's injection defence: anything a user types can only ever land in the two bottom slots, and Part 3's filter screens it before assembly.

### Next

Part 3 adds the rails: a deterministic topic classifier that refuses medical/financial/legal requests before any model call, a crisis detector that escalates to a human queue, and a prompt-injection filter that screens user text for persona-override attempts.
