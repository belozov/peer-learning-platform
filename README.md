# Development of a Compatibility-Based Peer Learning Platform

[![Status: Research & Prototype Delivered](https://img.shields.io/badge/Status-Research%20%26%20Prototype%20Delivered-blue.svg)](#4-current-development-status)
[![Diploma Project](https://img.shields.io/badge/Diploma%20Project-SE--2416-green.svg)](#2-team-and-supervision)

> A web platform that helps self-directed learners discover, evaluate, and connect with compatible one-to-one study partners within focused topic communities using explainable, multi-attribute matching.

---

## 1. Project Overview

### 1.1 Problem Statement
Self-directed and supplementary learning in technical and academic disciplines (such as Python programming, English language acquisition, and Mathematics) often faces persistence challenges due to isolation, lack of mutual accountability, and schedule misalignment. Existing channels (generic messaging groups, forums, and bulletin boards) suffer from high coordination friction: learners cannot easily assess peer compatibility, negotiate schedules across time zones, or verify commitment before initiating study sessions.

### 1.2 Target Users (V1 Scope: 18+)
The platform (V1) is designed for **university students and independent adult learners aged 18 and above** who seek compatible partners for structured one-to-one study sessions:
- **University Students (18+)**: Seeking collaborative problem-solving, exam preparation, and peer code practice.
- **Adult Independent Learners (18+)**: Balancing professional obligations with structured evening/weekend study routines.

> **Future Work**: Secondary school students (minors under 18) are **excluded from V1** and deferred strictly to potential Future Work, pending dedicated pedagogical research, institutional ethics approval, and parental-consent workflows.

### 1.3 Aim and Objectives
- **Aim**: Design, build, and evaluate a web application that facilitates structured, explainable discovery and scheduling of one-to-one study sessions based on multi-attribute learner compatibility.
- **Key Objectives**:
  1. Define a deterministic, multi-factor compatibility ranking model based on structured learner inputs (topics, goals, knowledge levels, language proficiency, and time overlap).
  2. Implement an explainable partner discovery interface where recommendations are accompanied by human-readable justifications.
  3. Design an accounted session workflow with server-authoritative time tracking and mutual outcome verification.
  4. Formulate and conduct an evaluation plan comparing compatibility-ranked discovery against baseline chronological browsing using identical eligibility filters.

---

## 2. Team and Supervision

| Role | Details |
| :--- | :--- |
| **Student / Author** | **Zhumirov Bekzat** / Жумиров Бекзат Ерболатулы |
| **Group / Programme** | **SE-2416**, Software Engineering |
| **Project Type** | Individual Diploma Project |
| **Responsibilities** | End-to-end delivery: domain analysis, requirements specification, architectural design, prototype development, user research, evaluation protocol, and documentation |
| **Academic Supervisor** | **Aigerim Kydyrbekova** / Айгерим Кыдырбекова |

---

## 3. Project Scope and Delivery Boundaries

### 3.1 Delivery Boundaries
The project explicitly delineates two distinct delivery phases:

1. **Immediate University Milestone (Target: 20–24 October 2026)**:
   - Working supervisor-review target: **20 October 2026**.
   - Stated repository milestone: **24 October 2026** *(Formal designation as "Pre-defense 1" pending institutional confirmation; deadline discrepancy unresolved)*.
   - Deliverables: Comprehensive domain analysis, functional/non-functional requirements, architectural diagrams (source and exports), research and interview protocols, technology comparisons, 14-source literature review, 5-system comparative matrix, evaluation plan, and an interactive demonstration prototype featuring honest coverage labels.
2. **Later Working V1 (Implementation Phase)**:
   - Persistent relational data storage in PostgreSQL, working authentication, real-time WebSocket messaging, server-side usage ledger tracking, and privacy control enforcement.

### 3.2 Confirmed Inclusions vs. Exclusions
- **In Scope (V1)**:
  - 1-to-1 study listings with single-session fulfillment.
  - Channel-gated discovery (learners must join a topic channel to post/respond).
  - Explicit multi-attribute ranking: topic tag overlap ($T$), goal alignment ($G$), and self-reported level proximity ($L$).
  - Eligibility gating: language match and complete scheduled interval overlap $[t_{\text{start}}, t_{\text{end}})$.
  - Server-authoritative session timer with a confirmed daily study allowance ($180\text{ min/day}$).
  - Accounted participation tracking (*measures accounted active participation duration, not verified attention or learning mastery*).
  - Post-session outcome recording (Confirmed) with proposed version-safe mutual confirmation and single-review submission ($\ge 300\text{ s}$ threshold).
- **Confirmed Exclusions**:
  - Commercial/monetized features: Paid teacher verification, paid tutoring services, creator rewards, and payment gateways.
  - Heavy media infrastructure: Excludes voice and video calling; sessions focus strictly on synchronous in-platform text chat.
  - File/cloud storage: Channel posts support text and external web links; no binary document hosting.
  - Black-box psychometrics: No opaque machine learning or personality-based matchmaking.
  - Architecture: Modular monolith deployment; no microservices infrastructure.

---

## 4. Current Development Status

| Deliverable Area | Current Status | Notes / Evidence |
| :--- | :--- | :--- |
| **Project Proposal & Scope** | **Drafted** | Complete baseline in `docs/project-proposal.md` & `docs/project-scope.md`. |
| **Requirements Specification** | **Drafted (Revised)** | FR-01..19, NFR-01..08, access matrix, session lifecycle, privacy lifecycle, and compatibility rules specified. |
| **Review Resolution Report** | **Drafted (Revised)** | Itemized resolution of Astra reviews 1, 2, and 3 in `docs/review-resolution.md`. |
| **Architectural Diagrams** | **Completed (Draft exports + Gantt)** | System Context, Use Case, and Component designs plus monthly Gantt source (`diagrams/src/gantt.mmd`). |
| **Interactive Prototype** | **Delivered (Simulation)** | Complete client-side prototype in `prototype/`; 18/18 automated tests pass on `app.js`. |
| **Working-V1 Monorepo** | **Core workflow implemented** | React, Express and PostgreSQL 16 support discovery, booking, live chat, session outcomes, reviews and reputation. |
| **Literature Review** | **Completed (14 sources)** | 14 verified scholarly works (11 peer-reviewed journal articles, 7 recent 2021–2024) in `docs/literature-review.md`. |
| **Existing Systems Comparison** | **Completed** | 5 systems compared across 10 uniform criteria (C1–C10) with access dates in `docs/existing-systems.md`. |
| **Technology Comparison** | **Completed (Revised)** | 4 decisions compared with official citations and prototype/V1 separation in `docs/technology-comparison.md`. |
| **Evaluation Plan** | **Completed (Protocol)** | RQ1–RQ3 protocol, counterbalanced design, identical filters, adult safeguards in `docs/evaluation-plan.md`. |
| **User Relevance Fieldwork** | **Pending Adult Fieldwork** | Protocol and anonymized template ready in `docs/user-research.md`; 6–8 adult (18+) interviews pending. |
| **Supervisor Review** | **Scheduled (20 Oct Target)**| Comprehensive review package prepared for submission to Aigerim Kydyrbekova. |

---

## 5. Technology Stack Selection

### 5.1 Milestone Demonstration Prototype (Batch 4 — Delivered)
- **Runtime**: Plain HTML5, CSS3, and standard client-side JavaScript (ECMAScript 2020+ universal UMD module).
- **Execution**: Zero build-step static web execution; runs directly in modern browsers and headless Node.js test environments.
- **State & Clock**: In-memory state store with deterministic demo clock and reconciler for canonical fixtures (A-01..A-04, A-06, S-01, M-01).

### 5.2 Proposed Working-V1 Production Architecture (Planned)
- **Frontend**: React 18/19 + TypeScript (Vite) — component-driven state handling, TSX type validation with backend DTOs.
- **Backend**: Node.js + Express 5 (TypeScript) — modular monolithic architecture supporting the Shared Lock Protocol (`SELECT FOR UPDATE`).
- **Database**: PostgreSQL 16 — relational consistency, check constraints, GIN array indexing, and row-level locking for concurrent acceptance.
- **Real-Time Communication**: WebSocket (`ws` / RFC 6455) — full-duplex session chat with immediate connection-state lifecycle detection and 60s grace buffer.

### 5.3 Monthly Project Schedule (Dec 2026 – Jun 2027)

Full Mermaid Gantt source with dependencies is maintained in [`diagrams/src/gantt.mmd`](diagrams/src/gantt.mmd).

| Workstream | Dec | Jan | Feb | Mar | Apr | May | Jun |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Documentation remediation (18+ scope, Gantt, privacy) | ■ | ■ | | | | | |
| Adult discovery interviews (6–8, PLP-16) | ■ | ■ | | | | | |
| Mathematical model justification & sensitivity analysis | ■ | ■ | | | | | |
| PostgreSQL schema & migrations | ■ | ■ | | | | | |
| Backend API & JWT auth | | ■ | ■ | | | | |
| Matching engine & atomic booking | | ■ | ■ | | | | |
| React frontend integration | | ■ | ■ | ■ | | | |
| WebSockets, accounting & Midnight Ledger | | | ■ | ■ | | | |
| Integration, E2E & concurrency testing | | | ■ | ■ | | | |
| Pilot study (PLP-19) | | | | ■ | | | |
| Main controlled experiment (10–20 adults) | | | | ■ | ■ | | |
| Statistical & SUS analysis | | | | | ■ | | |
| Thesis writing & diagram updates | | | ■ | ■ | ■ | ■ | |
| Pre-defense | | | | | | ■ | |
| Final defense | | | | | | | ■ |

---

## 6. Project Management and Tracking

- **Version Control**: Git repository tracking incremental progress through task-based branches (`PLP-X-feature-name`).
- **Remote Repository**: [https://github.com/belozov/peer-learning-platform](https://github.com/belozov/peer-learning-platform) (verified reachable and synchronized).
- **GitHub Pull Request**: [https://github.com/belozov/peer-learning-platform/pull/2](https://github.com/belozov/peer-learning-platform/pull/2) (PR #2: Pre-Defense 1 Milestone).
- **Task Management (YouTrack)**: [https://bekzat-diploma-2027.youtrack.cloud/projects/PLP](https://bekzat-diploma-2027.youtrack.cloud/projects/PLP)  
  *(Project Key: `PLP`, Project ID: `0-1`. All 22 milestone tasks `PLP-1` through `PLP-22` are synchronized and tracked on YouTrack Cloud; see [`docs/youtrack-tasks.md`](docs/youtrack-tasks.md))*.

---

## 7. Project Documentation Index

All primary project artifacts are maintained in the [`docs/`](docs/) directory using repository-relative paths:

- [Project Proposal](docs/project-proposal.md): Complete academic proposal, aim, objectives, and problem background.
- [Project Scope & Boundaries](docs/project-scope.md): Detailed functional boundaries, limits, and milestone definitions.
- [Requirements Specification](docs/requirements-spec.md): Complete functional (FR-01..19) and non-functional (NFR-01..08) catalog with two-tier acceptance criteria.
- [Access Control Matrix](docs/access-matrix.md): RBAC and ReBAC permissions matrix, friend relationship definitions, and password hash privacy.
- [Personal Data Privacy & Lifecycle Policy](docs/data-privacy.md): Personal data inventory, retention schedule, tombstone anonymization, user rights, and 18+ research safeguards.
- [Session Lifecycle & Accounting](docs/session-lifecycle.md): State machine, wall-clock timekeeping, 60s grace period, 180m daily allowance, and UTC day boundaries.
- [Compatibility Rules & Scoring](docs/compatibility-rules.md): Deterministic compatibility formula ($T, G, L$), hard eligibility filters, edge cases, and human-readable explanations.
- [Review Resolution Report](docs/review-resolution.md): Itemized resolution of Astra reviews 1, 2, and 3.
- [Architecture & System Design](docs/architecture.md): Modular monolith subsystem breakdown and concurrency boundaries.
- [Relational Data Model](docs/data-model.md): Comprehensive schema specification derived from requirements.
- [Literature Review & Critical Synthesis](docs/literature-review.md): 14 verified scholarly works, analysis matrix, and engineering synthesis.
- [Existing Systems Comparison](docs/existing-systems.md): Matrix comparing 5 platforms across 10 uniform criteria with access dates.
- [Technology Comparison](docs/technology-comparison.md): Comparative analysis of 4 technical decisions with prototype/V1 separation.
- [Empirical Evaluation Protocol](docs/evaluation-plan.md): RQ1–RQ3 protocol, counterbalanced design, and adult ethical safeguards.
- [Submission Checklist & Compliance Register](docs/submission-checklist.md): University evaluation criteria and artifact audit status.
- [Architectural Decision Records (ADR)](docs/project-decisions.md): Rationales for technology and algorithmic selections.
- [Parallel development plan (RU)](docs/development-plan.ru.md) — worktree ownership, handoffs, checkpoints and acceptance tests.
- [Matching proposals (RU)](docs/peer-matching-options.ru.md) and [isolated topic search demo](docs/examples/local-topics/README.md) — experimental, outside the V1 application.
- [YouTrack Task Backlog](docs/youtrack-tasks.md): Traceable task definitions with dependencies, risks, and supervisor checkpoints.
- [User Research Protocol](docs/user-research.md): Semi-structured interview protocol and adult consent template.
- [Supervisor Feedback Log](docs/supervisor-log.md): Academic supervisor meetings and feedback tracking.
- [Supervisor Review Package](docs/supervisor-review-package.md): Overview of deliverables compiled for supervisor review.
- [Supervisor Review Report](docs/supervisor-review-report.md): Narrative review report source (exported locally to `submissions/supervisor-review/`).
- [Week 1 Initial Documentation (Archive)](docs/archive/week1-initial-documentation.md): Archived Week 1 thesis metadata and initial planning draft.
- [PR #2 Description (Archive)](docs/archive/pr_body.md): Archived pull request summary for Pre-Defense 1.

### Repository Layout
- `packages/`: Working-V1 TypeScript monorepo (`shared`, `backend`, `frontend`).
- `prototype/`: Interactive static HTML/CSS/JS demonstration prototype.
- `docs/`: Markdown specifications, research, evaluation protocols, and `docs/archive/`.
- `diagrams/`: Mermaid sources (`diagrams/src/`) and rendered exports (`diagrams/exports/`).
- `scripts/`: `db/` (PostgreSQL test DB init), `reports/` (report/figure generators), and `youtrack/` (issue sync helpers). Set `YOUTRACK_TOKEN_FILE` to a local token file outside the repository. The two batch update scripts target the original 22 issues only and write to the live tracker.
- `submissions/` *(local, gitignored)*: Generated `.docx`/`.pdf` university deliverables. The final PDF generator reads optional local `student.json` fields `student_id` and `email` from this directory.
- `_archive/` *(local, gitignored)*: Old backups, diffs, one-off scripts, and raw YouTrack JSON logs.

---

## 8. Setup and Verification Instructions

### 8.1 Repository Root Execution
```bash
# Start local static web server from root
python -m http.server 3000 --directory prototype

# Run automated verification suite against app.js controller
node prototype/test-prototype.js
```
Open `http://localhost:3000` in any modern web browser.

### 8.2 Working-V1 Monorepo Execution

Run from the repository root. On Windows PowerShell use `npm.cmd` for the npm commands below.
The local demonstration environment uses Node.js 24 and PostgreSQL 16.16 on port 5433.

1. For an existing local installation, check that the PostgreSQL service is running
   (`Get-Service postgresql-x64-16` on Windows). Keep the existing root `.env`.
   Check that `DATABASE_URL` targets the development database (locally `plp_dev` on port 5433)
   and `TEST_DATABASE_URL` targets a separate `plp_test` database.
2. For a fresh Docker setup, follow the [database instructions](packages/backend/db/README.md)
   to create the root `.env` and start PostgreSQL with `npm run db:up`.
3. With either installation, set `CORS_ORIGIN` to `http://localhost:5173`.
   Install dependencies on first checkout and apply migrations before starting the API.

```bash
npm ci
npm run build -w @plp/shared
npm run db:migrate
```

Start one backend process per database. Use separate terminals for the two commands.

```bash

# Start backend and frontend in separate terminals (ports 4000 and 5173)
npm run dev:backend
npm run dev:frontend
```

Check [API health](http://localhost:4000/api/health) and open [Peerly](http://localhost:5173).
An empty database starts with an empty catalog. Follow the
[first administrator procedure](packages/backend/src/modules/communities/README.md#storage-and-access-checks)
for a verified account, then sign in again, create a community and create a channel.
For a two-person demo use separate browser profiles, join the same channel with both accounts
and set compatible availability and languages. Allow at least five minutes of active study for reviews.

Run verification from the repository root with the test database configured.

```bash
npm run typecheck
npm run test
npm run test:db
npm run build
```

### 8.3 Prototype Directory Execution
```bash
cd prototype

# Start local server from inside prototype/
python -m http.server 3000 --directory .

# Run automated tests via npm
npm test
```
