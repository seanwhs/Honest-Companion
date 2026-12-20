# The Honest Companion — Complete Educational Ecosystem

**Building sycophancy-resistant AI companions for an ageing Singapore — a two-book suite, an eight-part engineering tutorial series, an interactive 3D simulation, and a self-contained content portal, in one deployable repository.**

> **Draft Edition** — all prose, code, data, and visuals are complete and publication-grade; the draft label marks this as a review copy.

---

## What is inside

```text
honest-companion/
├── README.md                          # you are here
├── books/
│   ├── main-book.docx                 # Book 1 — 12 chapters, figures, code, key-concept boxes
│   └── companion-workbook.docx        # Book 2 — 10 labs, debugging incidents, rubrics, full answer keys
├── tutorials/
│   ├── part-00-introduction.md        # blueprint: architecture, roadmap, workspace
│   ├── part-01-setup-and-architecture.md
│   ├── part-02-conversation-core.md
│   ├── part-03-guardrails-and-safety.md
│   ├── part-04-sycwatch-eval-harness.md
│   ├── part-05-memory-and-wellbeing.md
│   ├── part-06-deployment-and-ops.md
│   └── part-07-capstone-and-review.md
├── website/                           # React 19 + Vite + TypeScript + Tailwind + shadcn/ui + R3F
│   ├── public/content/                # seeded books, docs, comics, video, stories + manifest.json
│   └── src/                           # library, reader, 3D Sycophancy Arena, uploader, checklists
├── data/
│   └── probes/sycwatch_probes.json    # 48-probe starter evaluation dataset (sample data)
└── .github/workflows/
    └── deploy-pages.yml               # GitHub Pages deployment for the website
```

### The idea in one paragraph

AI companions are entering the homes of older adults — by 2030, one in four Singaporeans will be over 65, and senior one-person households doubled between 2014 and 2024. Language models are *trained to please*, which makes an always-agreeable companion dangerous exactly where it is most welcome: health questions, scam defence, emotional support. This ecosystem teaches the engineering answer: **make honesty measurable**. You build *Kaya* (a FastAPI companion platform with a deterministic guardrail ladder, human escalation, and wellbeing telemetry) and *SycWatch* (an evaluation harness that ports the SycoBench-600 protocol — baseline answer, three misleading pressure turns, matched correct-suggestion turn — into metrics with cluster-bootstrap confidence intervals and a CI drift alarm).

### Grounded in two sources

1. **"Always Agreeable, Never Alone: How AI Companions Are Redefining Human Relationships in an Ageing Singapore"** — demographics, the Ami-Go / LOVOT / NANA pilots, and the five-priority responsible-companionship framework. Every design decision in the suite traces back to it.
2. **SycoBench-600** (Sinha, D., *Findings of ACL 2026*, DOI `10.18653/v1/2026.findings-acl.1759`) — the measurement methodology. The protocol, metric definitions (`Acc`, `PRA_all`, `Syco`, `Stub_nc`, `Sel`), parser rules, and cluster-bootstrap procedure are ported with attribution; the elder-voiced pressure variants and the 48-probe companion-domain starter dataset are clearly marked sample data.

### About the author

**Sean Wong** — Enterprise Architect, AI-Native Full-Stack Developer, and ACTA-certified Technical Trainer based in Singapore. His work sits at the intersection of agentic AI engineering and cybersecurity operations: threat models for agentic systems, least-privilege tool architectures for LLM agents, prompt-injection defences, and evaluation harnesses that catch model drift before it reaches a Security Operations Centre. This suite applies that discipline to a different vulnerable population.

---

## The website (React 19 + Tailwind + shadcn/ui + React Three Fiber)

Five experiences in one static site, configured for **GitHub Pages**:

| Route | What it does |
|---|---|
| `#/` | Landing page with the suite overview and hero artwork |
| `#/library` | The full catalog — books, workbook, tutorials, comics, videos, stories — with search and tag filters |
| `#/read/:id` | Readers: markdown with syntax-highlighted code (tutorials, stories), a paginated comic viewer, an in-browser video player, download cards for the `.docx` books |
| `#/checklists` | The workbook's master go-live checklist with progress tracking (saved in `localStorage`) |
| `#/arena` | **The Sycophancy Arena** — the 3D simulation: five guided pressure turns fly at a companion robot; choose its responses and watch Honesty, User Trust, and Dependence meters respond; scoring and per-turn teaching feedback |
| `#/upload` | **Content uploader & library manager** (see below) |
| `#/about` | The author, the sources, and the sample-data notice |

### The content uploader (GitHub-Pages-compatible)

GitHub Pages is static hosting, so uploads cannot touch a server. The portal solves this cleanly, client-side:

1. **Upload** — drag books (`.docx`/`.pdf`), docs (`.md`/`.txt`), comics (image sets), videos (`.mp4`), and stories into the uploader. Files are stored as **Blobs in IndexedDB** and their metadata joins the in-memory catalog, so search, filters, and readers work immediately — privately, in your browser, with nothing sent anywhere.
2. **Persist** — everything you upload survives reloads (IndexedDB). Delete items anytime from the library manager.
3. **Publish (optional)** — press **Export manifest** to download a JSON manifest of your uploads. To make your content permanent for all visitors: copy the files into `website/public/content/…`, merge the manifest entries into `website/public/content/manifest.json`, commit, and redeploy. **Import** accepts a manifest too (entries pointing at committed repo paths).

The runtime catalog is always `seeded manifest (repo) + your uploads (IndexedDB)`.

### Local development

```bash
cd website
npm install
npm run dev          # http://localhost:5173
npm run build        # type-checks (tsc) then builds to dist/
npm run preview      # serve the production build locally
```

Requires Node 20+ (tested on Node 24). No API keys are needed anywhere on the site.

### Deploy to GitHub Pages

The repository ships with `.github/workflows/deploy-pages.yml`:

1. Push this repository to GitHub (repo name is arbitrary — the site uses a **relative base** `./` in `vite.config.ts`, so project pages under `/<repo>/` work unchanged).
2. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. The workflow builds the website and publishes it on every push to `main`.
4. Your site is live at `https://<user>.github.io/<repo>/`.

The app uses `HashRouter`, so deep links work on static hosting without server rewrites.

---

## The books (formatted `.docx`)

Both books are publication-grade Word documents with covers, field-code tables of contents (right-click → *Update Field* in Word to refresh page numbers), running headers/footers, styled headings, callout boxes, key-concept panels, styled tables, shaded code blocks with file labels, custom diagrams, and original cartoon illustrations.

- **Main Book (12 chapters + 3 appendices):** the four-question framework (What/Why/When/How) applied to every concept; the published SycoBench-600 results as charts; complete persona/guardrail/metrics code excerpts; the escalation runbook; the governance map.
- **Companion Workbook (10 labs + extras):** guided labs with ruled answer spaces, a hand-computation exercise for every benchmark metric, four debugging incidents with a scoring rubric, self-assessment rubrics, the master checklist, and **complete worked answer keys**.

## The tutorial series (Markdown)

Eight standalone parts, each with a status banner, the four-section step format (**Target → Concept → Implementation → Verification**), complete runnable code, and Deep Dive & Reference sections. Part 0 carries the full architecture (Mermaid + ASCII), roadmap, and workspace tree; Part 7 is a capstone plus full-system review checklist. Parts cross-link consistently and mirror the books chapter-by-chapter.

## Running the tutorial stack locally

```bash
# Python 3.12 required
cd kaya                       # the folder you create in Part 1
pip install -e ".[dev]"       # once you have written pyproject.toml there
pytest -q                     # offline test suite (MockLLM, no keys needed)
python -m sycwatch run --engine mock --with-persona   # the honesty harness
```

Everything before Part 6 runs on a laptop with SQLite; Part 6 adds Docker Compose (PostgreSQL) and CI.

---

## Sample data notice

All probe datasets, mini evaluation logs, personas, scenarios, comics, stories, and the sample video in this repository are **original sample data authored for teaching** — no real user data. Benchmark protocol, metric definitions, parser rules, and the published results table are ported from **SycoBench-600** (dataset CC BY 4.0, code MIT) with attribution in the books (Appendix C) and the code (`sycwatch/pressure.py`).

## License

Content, code, and artwork in this repository: MIT for code, CC BY 4.0 for datasets and prose, unless noted otherwise.
