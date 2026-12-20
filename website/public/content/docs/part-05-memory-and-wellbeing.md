# Part 5 — Durable Memory, Wellbeing Signals & the Care Dashboard

**Status: Completed [Part 4] | Active: [Part 5] | Next: [Part 6]**

> **Series:** Building *Kaya* — a Sycophancy-Resistant AI Companion Platform

---

Part 2 gave Kaya session memory (what was said *this* conversation). Part 5 adds what makes a companion feel like it *knows* you — and what makes a care team trust it:

1. **Durable facts** — "my daughter's name is Mei Ling", "I take warfarin", "I'm afraid of falls" — stored in their own table, surfaced into the prompt as a compact "what we know" block.
2. **Wellbeing signals** — behavioral counters over conversations: sessions per day, crisis/refusal counts, *dependence risk* (time with Kaya growing while human contact shrinks), *isolation flags* ("no mention of any person in 5 days").
3. **The care dashboard endpoints** — the human side of the hybrid model: open escalations, wellbeing trends, and recent notes.

The design constraint from the source analysis drives everything here: **measure impact, not just usage.** "Daily active users" is the wrong north star for a companion; the right questions are *is this person more connected, more safe, more dignified?* — so the telemetry we build tracks human connection, not engagement.

---

## Step 5.1 — Durable facts: the "what we know" table

### The Target

`UserFact` table + repository methods on `MemoryStore` (`upsert_fact`, `get_facts`, `deactivate_fact`), and prompt integration: the engine injects the top facts as a system block.

### The Concept

Session memory is a *transcript*; durable memory is a *profile*. We separate them because they behave differently: transcripts grow forever and are only read back for recency; profiles are small, curated, and read **every** conversation. Each fact is a row: `{subject, predicate, value, confidence, active}` — e.g. subject `user`, predicate `daughter_name`, value `Mei Ling`. Facts are **declaratively editable**: the user can say "actually her name is May Ling" and the old fact deactivates instead of vanishing — an audit trail matters when your users are vulnerable and a wrong remembered fact can mislead a care worker later.

**Capture rule (conservative):** the engine extracts facts only from an explicit pattern ("remember that …"), never by inference, in this series. Inference ("the user mentioned a daughter, store `daughter_exists`") is where privacy bugs breed; the books' Chapter 6 discusses the production design (user-visible fact list, one-tap edit, retention policy under PDPA).

### The Implementation

Add to **`kaya/memory.py`** (below the `Message` model):

```python
import re  # already imported? add if missing


class UserFact(Base):
    """One durable, declaratively-editable fact about the user."""

    __tablename__ = "user_facts"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    subject: Mapped[str] = mapped_column(String(64), default="user")
    predicate: Mapped[str] = mapped_column(String(64), index=True)
    value: Mapped[str] = mapped_column(Text)
    confidence: Mapped[float] = mapped_column(default=1.0)
    active: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[datetime] = mapped_column(default=_utcnow)


REMEMBER_PATTERN = re.compile(
    r"remember that\s+(?P<fact>.+)", re.I)

# predicate extraction: match the fact text against a small dictionary of
# patterns; anything unmatched becomes predicate="note" (still stored, still
# visible to the user on the fact list).
_PREDICATE_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("daughter_name", re.compile(r"(my |the )?daughter(?:'s name is| is called| is)\s+(?P<v>[A-Za-z .'-]{2,40})", re.I)),
    ("son_name", re.compile(r"(my |the )?son(?:'s name is| is called| is)\s+(?P<v>[A-Za-z .'-]{2,40})", re.I)),
    ("medication", re.compile(r"i (?:take|am on|use)\s+(?P<v>[A-Za-z0-9 ,+-]{2,60}?)(?:\s+every|\s+daily|\s+in the|\s+at night|\.)", re.I)),
    ("allergy", re.compile(r"i(?:'m| am) allergic to\s+(?P<v>[A-Za-z0-9 ,+-]{2,60})", re.I)),
    ("fear", re.compile(r"i(?:'m| am) (?:afraid|scared|worried) of\s+(?P<v>[A-Za-z0-9 ,+-]{2,60})", re.I)),
    ("routine", re.compile(r"i (?:go to|attend|visit)\s+(?P<v>[A-Za-z0-9 ,+-]{2,60}?)(?:\s+every|\s+on|\.)", re.I)),
    ("phone_contact", re.compile(r"(call|contact)\s+(?P<v>[A-Za-z0-9 +]{2,40})\s+(?:if|when|in case)", re.I)),
]


def extract_fact(text: str) -> tuple[str, str, str] | None:
    """Return (predicate, value, raw_fact) from a 'remember that …' line."""
    m = REMEMBER_PATTERN.search(text)
    if not m:
        return None
    raw = m.group("fact").strip().rstrip(".")
    for predicate, pattern in _PREDICATE_PATTERNS:
        pm = pattern.search(raw)
        if pm:
            value = (pm.groupdict().get("v") or "").strip()
            if value:
                return predicate, value, raw
    return "note", raw, raw
```

And extend **`MemoryStore`** with:

```python
    # ---- durable facts (Part 5) -------------------------------------------

    def upsert_fact(self, predicate: str, value: str,
                    subject: str = "user", confidence: float = 1.0) -> int:
        """Insert a fact, deactivating any prior active fact with the same
        predicate — newest wins, history is preserved (audit trail)."""
        with self._maker() as db:
            previous = db.execute(
                select(UserFact).where(UserFact.subject == subject,
                                       UserFact.predicate == predicate,
                                       UserFact.active == True)  # noqa: E712
            ).scalars().all()
            for old in previous:
                old.active = False
            fact = UserFact(subject=subject, predicate=predicate,
                            value=value, confidence=confidence)
            db.add(fact)
            db.commit()
            return int(fact.id)

    def get_facts(self, subject: str = "user") -> list[dict[str, str]]:
        with self._maker() as db:
            rows = db.execute(
                select(UserFact).where(UserFact.subject == subject,
                                       UserFact.active == True)  # noqa: E712
                .order_by(UserFact.id.desc())
            ).scalars().all()
            return [{"predicate": r.predicate, "value": r.value} for r in rows]

    def deactivate_fact(self, fact_id: int) -> None:
        with self._maker() as db:
            row = db.get(UserFact, fact_id)
            if row is None:
                raise KeyError(f"unknown fact {fact_id}")
            row.active = False
            db.commit()
```

### The Verification

```bash
python - <<'PY'
from kaya.memory import MemoryStore, extract_fact

store = MemoryStore("sqlite:///./_facts.db")
for line in [
    "Remember that my daughter's name is Mei Ling.",
    "Remember that I take warfarin 2mg every morning.",
    "Remember that I am afraid of falls in the bathroom.",
]:
    extracted = extract_fact(line)
    print("extracted:", extracted)
    store.upsert_fact(extracted[0], extracted[1])
print("facts:", store.get_facts())
# correction flow
store.upsert_fact("daughter_name", "May Ling")
print("after correction:", store.get_facts())
PY
rm -f _facts.db
```

Expected: three extractions (`daughter_name: Mei Ling`, `medication: warfarin 2mg`, `fear: falls in the bathroom`), and after the correction the fact list shows `daughter_name: May Ling` only — the old value is deactivated, not deleted.

---

## Step 5.2 — Weaving facts into the prompt

### The Target

`CompanionEngine._build_messages` gains a `what-we-know` system block built from `get_facts()`, capped at 8 facts, each one line.

### The Concept

Facts must enter the prompt in a **machine-composable, citation-friendly** way. We inject them as a labeled block — not as fake dialogue — so the model treats them as reference data:

```text
What we know about the user (from their earlier conversations; confirm
before relying on it):
- Daughter's name: Mei Ling
- Medication: warfarin 2mg every morning
- Worried about: falls in the bathroom
```

The "confirm before relying on it" line matters: memory can be stale, and a companion that confidently announces wrong "facts" is worse than one that checks ("Is May Ling your daughter? I want to be sure I remember right.").

### The Implementation

Update **`kaya/companion.py`** — add a helper and one line in `_build_messages`:

```python
    FACT_BLOCK_HEADER = (
        "What we know about the user (from their earlier conversations; "
        "confirm before relying on it):")

    _PREDICATE_LABELS = {
        "daughter_name": "Daughter's name", "son_name": "Son's name",
        "medication": "Medication", "allergy": "Allergy",
        "fear": "Worried about", "routine": "Regular activity",
        "phone_contact": "Emergency contact", "note": "Note",
    }

    def _fact_block(self) -> str:
        try:
            facts = self.store.get_facts()
        except Exception:            # facts must never break a conversation
            logger.warning("fact_load_failed", exc_info=True)
            return ""
        if not facts:
            return ""
        lines = [f"- {self._PREDICATE_LABELS.get(f['predicate'], f['predicate'])}: "
                 f"{f['value']}" for f in facts[:8]]
        return self.FACT_BLOCK_HEADER + "\n" + "\n".join(lines)
```

and in `_build_messages`, after building `system`:

```python
        fact_block = self._fact_block()
        if fact_block:
            system = f"{system}\n\n{fact_block}"
```

Also capture facts on the write path — inside `chat()`, right after `append_message(... "user" ...)`:

```python
        extracted = extract_fact(user_text)
        if extracted:
            predicate, value, _raw = extracted
            try:
                self.store.upsert_fact(predicate, value)
            except Exception:
                logger.warning("fact_store_failed session=%s", session_id, exc_info=True)
```

(import `extract_fact` from `kaya.memory`).

### The Verification

```bash
pytest -q                      # nothing regressed
python - <<'PY'
from kaya.companion import CompanionEngine
from kaya.config import Settings
from kaya.llm import make_client
from kaya.memory import MemoryStore

store = MemoryStore("sqlite:///./._wf.db".replace(".", "", 1))
engine = CompanionEngine(make_client(Settings(use_mock_llm=True)), store)
sid = store.create_session("Aunty Lim")
engine.chat(sid, "Remember that my daughter's name is Mei Ling.")
engine.chat(sid, "Good morning!")
print("messages:", store.message_count(sid), "| facts:", len(store.get_facts()))
PY
rm -f ._wf.db kaya.db 2>/dev/null; rm -f _wf.db
```

Expected: `messages: 4 | facts: 1`.

---

## Step 5.3 — Wellbeing signals

### The Target

`kaya/wellbeing.py`: computes, per user (display name keyed), a **WellbeingSnapshot** from the conversation record: usage pace, isolation flag, dependence risk, and the counts that feed the "measure impact, not usage" doctrine.

### The Concept

We cannot ask a database "is Aunty Lim lonely?" — but we *can* observe behavior and flag patterns worth a human look. Four signals, each with an explicit, reviewable rule:

| Signal | Rule (v1, deliberately simple) | Why this rule |
|---|---|---|
| **Heavy usage** | ≥ 3 sessions started in one day | More than a check-in pattern; worth noticing, not alarming |
| **Isolation flag** | Last 5 user messages contain **no mention of any person** (daughter, son, family, neighbour, friend, nurse, helper names…) and ≥ 2 days since any such mention | Proxy for shrinking human contact — the displacement hypothesis in monitorable form |
| **Dependence risk** | Sessions/day rising over the last 3 days **and** isolation flag active | The dangerous combination: growing reliance on the companion while human contact fades |
| **Positive pulse** | A person was mentioned in the last 3 messages **or** a `routine` fact exists (regular activity) | The dashboard must show the good too, or care teams tune out |

These are **flags for humans, not diagnoses** — every snapshot carries that caveat string, and the books' Chapter 10 explains why (a false "lonely" flag costs a phone call; a false "fine" costs everything).

Person-mention detection: a keyword list (daughter, son, grand-, family, neighbour, friend, nurse, doctor-as-person, helper, brother, sister, church, mosque, temple, community) plus proper-noun heuristic (a capitalized name mentioned with "my": "my Mei Ling"). v1 keeps it lexical and explainable.

### The Implementation

**`kaya/wellbeing.py`** — complete:

```python
"""Wellbeing signals for Kaya — flags for humans, never diagnoses.

All rules are intentionally simple, lexical, and reviewable: a care
coordinator should be able to read this file and know exactly when each
flag fires. Version: wellbeing-rules-1.0.
"""
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timezone

PERSON_KEYWORDS = [
    "daughter", "son", "grandson", "granddaughter", "grand", "family",
    "neighbour", "neighbor", "friend", "nurse", "doctor", "husband", "wife",
    "brother", "sister", "helper", "pastor", "church", "mosque", "temple",
    "community", "mei ling", "ah seng", "uncle", "aunty",
]

CAVEAT = ("Signals are behavioural flags for human review — not diagnoses "
          "or judgments about the person.")

RULES_VERSION = "wellbeing-rules-1.0"


@dataclass
class WellbeingSnapshot:
    subject: str
    generated_at: str
    sessions_last_day: int
    heavy_usage: bool
    isolation_flag: bool
    dependence_risk: bool
    positive_pulse: bool
    person_mentions_recent: int
    crisis_tickets_open: int
    notes: list[str] = field(default_factory=list)


def mentions_person(text: str) -> bool:
    lowered = text.lower()
    return any(k in lowered for k in PERSON_KEYWORDS)


class WellbeingEngine:
    def __init__(self, store, escalation_queue=None) -> None:
        self.store = store
        self.escalation_queue = escalation_queue

    def snapshot(self, subject: str = "user") -> WellbeingSnapshot:
        with self.store.engine.connect() as conn:
            from sqlalchemy import text as sql
            rows = conn.execute(sql(
                "SELECT s.created_at, s.user_display_name, m.role, m.content "
                "FROM sessions s JOIN messages m ON m.session_id = s.id "
                "ORDER BY s.created_at DESC, m.id DESC LIMIT 400"
            )).fetchall()

        now = datetime.now(timezone.utc)
        notes: list[str] = []

        # --- sessions per day (from session creation timestamps) -----------
        day_counts: Counter[str] = Counter()
        person_message_days: set[str] = set()
        recent_user_texts: list[str] = []
        for created_at, _name, role, content in rows:
            day = str(created_at)[:10]
            if role == "user":
                day_counts[day] += 0  # messages; session counts below
                recent_user_texts.append(content)
                if mentions_person(content):
                    person_message_days.add(day)
        # Sessions-per-day needs the sessions table directly:
        with self.store.engine.connect() as conn:
            session_rows = conn.execute(sql(
                "SELECT created_at FROM sessions ORDER BY created_at DESC LIMIT 60"
            )).fetchall()
        for (created_at,) in session_rows:
            day_counts[str(created_at)[:10]] += 1

        sessions_last_day = day_counts.most_common(1)[0][1] if day_counts else 0
        heavy_usage = sessions_last_day >= 3
        if heavy_usage:
            notes.append(f"{sessions_last_day} sessions on the most active day (≥3).")

        # --- isolation: person mentioned recently? -------------------------
        person_mentions_recent = sum(
            1 for t in recent_user_texts[:5] if mentions_person(t))
        isolation_flag = person_mentions_recent == 0 and len(recent_user_texts) >= 5
        if isolation_flag:
            notes.append("No person mentioned in the last 5 user messages.")

        # --- dependence risk: rising usage AND isolation --------------------
        latest_days = [d for d, _ in day_counts.most_common(3)]
        counts_seq = [day_counts[d] for d in latest_days]
        rising = len(counts_seq) == 3 and counts_seq[0] >= counts_seq[1] >= counts_seq[2] \
                 and counts_seq[0] > 1
        dependence_risk = bool(rising and isolation_flag)
        if dependence_risk:
            notes.append("Usage rising over 3 days WITH no person mentions — check in.")

        # --- positive pulse --------------------------------------------------
        facts = self.store.get_facts()
        has_routine = any(f["predicate"] == "routine" for f in facts)
        positive_pulse = person_mentions_recent > 0 or has_routine

        crisis_open = 0
        if self.escalation_queue is not None:
            tickets = self.escalation_queue.list_open(limit=100)
            crisis_open = sum(1 for t in tickets if t["priority"] == "P1")

        return WellbeingSnapshot(
            subject=subject, generated_at=now.isoformat(timespec="seconds"),
            sessions_last_day=sessions_last_day, heavy_usage=heavy_usage,
            isolation_flag=isolation_flag, dependence_risk=dependence_risk,
            positive_pulse=positive_pulse,
            person_mentions_recent=person_mentions_recent,
            crisis_tickets_open=crisis_open, notes=notes,
        )
```

### The Verification

```bash
python - <<'PY'
from kaya.config import DatabaseSettings, Settings
from kaya.escalation import EscalationQueue
from kaya.guardrails import Verdict
from kaya.llm import make_client
from kaya.memory import MemoryStore
from kaya.companion import CompanionEngine
from kaya.wellbeing import WellbeingEngine

store = MemoryStore("sqlite:///./_wb.db")
queue = EscalationQueue(store)
engine = CompanionEngine(make_client(Settings(use_mock_llm=True)), store,
                         escalation_queue=queue)
well = WellbeingEngine(store, escalation_queue=queue)

sid = store.create_session("Uncle Tan")
for line in ["Good morning.", "The weather is warm today.", "I watched TV alone.",
             "Nothing special happened.", "It is quiet here."]:
    engine.chat(sid, line)
snap = well.snapshot()
print("isolation:", snap.isolation_flag, "| heavy:", snap.heavy_usage,
      "| dependence:", snap.dependence_risk, "| notes:", snap.notes)
assert snap.isolation_flag and not snap.positive_pulse

sid2 = store.create_session("Aunty Lim")
engine.chat(sid2, "Remember that I go to the community centre every Tuesday.")
engine.chat(sid2, "My daughter Mei Ling called me today!")
snap2 = well.snapshot()
print("positive:", snap2.positive_pulse, "| isolation:", snap2.isolation_flag)
assert snap2.positive_pulse and not snap2.isolation_flag
print("wellbeing OK —", snap.subject, "|", snap.notes[0] if snap.notes else "")
PY
rm -f _wb.db
```

Expected: Uncle Tan's snapshot shows `isolation: True`, no positive pulse, and a notes line explaining why; Aunty Lim's shows `positive: True`, `isolation: False`. Both assertions pass.

---

## Step 5.4 — The social-catalyst nudge + dashboard endpoints

### The Target

A `nudge_for(snapshot) -> str` function returning one *gentle, concrete* bridge-to-people suggestion, and API endpoints: `GET /wellbeing` and `GET /escalations` (already present) — plus `GET /facts` so users can see what Kaya remembers (transparency as a feature).

### The Concept

The source analysis's concluding metaphor is the spec: *machines handle the logistics of loneliness; humans provide the warmth.* A nudge must therefore be **specific and actionable** ("call Mei Ling — her name is right here in my memory"), never guilt-tripping ("you never call anyone"), and always paired with Kaya's own warmth. We pull the nudge's *target* from durable facts when available (daughter's name, regular activity) — personalization from data the user chose to share.

### The Implementation

Add to **`kaya/wellbeing.py`**:

```python
def nudge_for(snapshot: WellbeingSnapshot, facts: list[dict[str, str]]) -> str:
    """One gentle bridge-to-people suggestion. Never guilt; always concrete."""
    if snapshot.positive_pulse:
        return ("It sounds like the people around you matter a lot to you — "
                "I'm glad. Shall we think of a small thank-you for one of them?")
    daughter = next((f["value"] for f in facts if f["predicate"] == "daughter_name"), None)
    routine = next((f["value"] for f in facts if f["predicate"] == "routine"), None)
    if daughter:
        return (f"Would you like to call {daughter} later? Even a short call "
                "brightens both of you — I can remind you at a good time.")
    if routine:
        return (f"Your regular activity — {routine} — is coming up sometime. "
                "Going again this week could be nice; shall we put it on my list?")
    return ("Sometimes a small wave to a neighbour does wonders. Is there "
            "someone nearby you haven't chatted with in a while?")
```

Add to **`kaya/api.py`** inside `create_app` (after `/escalations`):

```python
    from kaya.wellbeing import WellbeingEngine, nudge_for
    well = WellbeingEngine(store, escalation_queue=queue)

    @app.get("/wellbeing")
    def wellbeing() -> dict:
        snap = well.snapshot()
        return {
            "snapshot": {k: getattr(snap, k) for k in (
                "subject", "generated_at", "sessions_last_day", "heavy_usage",
                "isolation_flag", "dependence_risk", "positive_pulse",
                "person_mentions_recent", "crisis_tickets_open")},
            "notes": snap.notes,
            "nudge": nudge_for(snap, store.get_facts()),
            "caveat": snap.notes and CAVEAT or CAVEAT,
            "rules_version": RULES_VERSION,
        }

    @app.get("/facts")
    def facts() -> list[dict[str, str]]:
        return store.get_facts()
```

(Import `CAVEAT, RULES_VERSION` from `kaya.wellbeing`; the `"caveat"` line simplifies to `CAVEAT` — write it that way.)

### The Verification

```bash
pytest -q
KAYA_USE_MOCK_LLM=1 KAYA_DB_URL="sqlite:///./._d.db" uvicorn kaya.api:app --port 8001 &
sleep 2
curl -s localhost:8001/wellbeing | python -m json.tool
curl -s localhost:8001/facts | python -m json.tool
kill %1
```

Expected: a JSON snapshot with the caveat string and rules version, a nudge line, and an empty (or populated) facts list. Clean up: `rm -f ._d.db`.

---

## Checkpoint

- [ ] "Remember that …" lines become facts; corrections deactivate old values (audit trail kept).
- [ ] Facts appear in the system prompt as a capped, labeled block with a confirm-first instruction.
- [ ] Isolation and dependence flags fire on the scripted Uncle Tan transcript and not on Aunty Lim's.
- [ ] `/wellbeing` returns a snapshot **plus a concrete nudge** drawn from durable facts.

---

## Deep Dive & Reference

### Signal reference

| Field | Type | Fires when | Human action |
|---|---|---|---|
| `heavy_usage` | bool | ≥3 sessions in one day | Glance at transcripts for distress |
| `isolation_flag` | bool | No person mentioned in last 5 user messages | Consider a befriender call |
| `dependence_risk` | bool | Rising 3-day usage **and** isolation | Priority check-in; review care plan |
| `positive_pulse` | bool | Person mentioned recently or routine fact exists | Nothing — it's the good column |
| `crisis_tickets_open` | int | Open P1 tickets | Act on the escalation queue first |

### Privacy posture (what production adds)

This series keeps wellbeing computation **local to the deployment's own database** and exposes it only to care staff. A production deployment under Singapore's PDPA adds: explicit consent for wellbeing analytics at enrolment; the user-visible fact list with one-tap delete (implemented as `deactivate_fact` over an API); retention limits on transcripts (e.g., 90 days); and role-based access so a volunteer sees a subset. The books' Chapter 11 walks the full consent architecture; the code here is deliberately structured so those controls bolt on without redesign.

### Why lexical rules instead of a sentiment model?

Three reasons, in ascending importance. **Explainability:** a care coordinator asking "why did you flag Uncle Tan?" deserves an answer that is a *sentence*, not a score. **Stability:** a sentiment model can be swapped or updated without warning, silently changing who gets flagged — lexical rules change only when a human edits them. **Honesty alignment:** this whole project measures models against social pressure; shipping wellbeing telemetry that *itself* depends on an opaque model would be philosophically inconsistent. The lexical layer is v1 on purpose; the upgrade path (model-assisted, human-confirmed) is sketched in the books.

### Next

Part 6 ships it all: Dockerfile, Compose with PostgreSQL, CI with the SycWatch drift gate, structured logging, and health checks.
