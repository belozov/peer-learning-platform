# Standalone Empirical Evaluation Protocol & Verification Plan

**Project Title:** Development of a Compatibility-Based Peer Learning Platform  
**Student:** Жумиров Бекзат Ерболатулы (Zhumirov Bekzat) | Group: SE-2416  
**Supervisor:** Aigerim Kydyrbekova (Айгерим Кыдырбекова)  
**Academic Milestone:** Batch 5 Deliverable (Pre-Defense 1 Component 9)  
**Verification Date:** 20 October 2026  

---

## 1. Executive Summary & Epistemological Boundaries

This document defines the formal **Empirical Evaluation Protocol** designed to assess the usability, algorithmic transparency, and partner discovery efficiency of the peer learning platform.

> ### ⚠️ Academic Integrity & Epistemological Boundaries
> 1. **Protocol Only — No Pre-Claimed Results**: In accordance with academic honesty standards, this document represents a **Planned Evaluation Protocol**. No empirical findings, participant performance data, or statistical significance results are claimed prior to conducting the live evaluation.
> 2. **Accounted Time vs. Learning Gains**: As established in Invariant #12 and project scope, tracked session duration measures **accounted active participation duration** under mutual presence. This evaluation does **not** claim or measure improved exam grades, verified subject mastery, or long-term learning retention, which require longitudinal pedagogical studies beyond the scope of this software engineering diploma project.
> 3. **Proposed Sample Plan**: Recruiting 10–20 adult volunteers is an engineering-defensible **Proposed Research Plan**, not a university institutional minimum or a completed recruitment cohort.

---

## 2. Research Questions & Hypotheses

The evaluation addresses three specific research questions grounded in the literature and technical requirements:

### Research Question 1 (RQ1: Discovery Efficiency & Selection Validity)
*Does multi-attribute compatibility ranking improve partner selection validity and reduce time-to-selection compared to strict chronological ordering across an identical candidate pool?*
- **Hypothesis $H_{1A}$ (Selection Validity)**: Participants using the Compatibility Ranked feed will select a listing with significantly higher objective attribute alignment (topic overlap, goal agreement, and skill appropriateness) than participants using the Chronological feed ($p < 0.05$).
- **Hypothesis $H_{1B}$ (Time to Selection)**: Participants using the Compatibility Ranked feed will exhibit a lower mean time-to-selection ($T_{\text{select}}$, in seconds) compared to the Chronological feed.

### Research Question 2 (RQ2: Algorithmic Transparency & Explanation Comprehension)
*Can learners accurately interpret the composite compatibility score and understand its individual attribute contributions ($0.40T + 0.35G + 0.25L$)?*
- **Hypothesis $H_2$ (Comprehension Benchmark)**: At least 80% of participants will correctly identify the primary contributing factor to a match score and understand the chronological fallback mechanism on an objective 3-item comprehension test.

### Research Question 3 (RQ3: End-to-End System Usability & Interaction Friction)
*How do adult learners evaluate the overall usability and cognitive workload of the complete peer learning journey (Channel Membership $\to$ Listing $\to$ Discovery $\to$ Scheduled Session $\to$ Outcome Co-Confirmation)?*
- **Hypothesis $H_3$ (System Usability)**: The platform will achieve a mean System Usability Scale (SUS) score exceeding the established industry benchmark of $68.0$ (Brooke, 1996).

---

## 3. Participant Recruitment & Ethical Safeguards

### 3.1 Target Population & Sample Size (Proposed Plan)
- **Target Cohort**: Adult learners ($\ge 18$ years of age) currently enrolled in higher education or engaged in self-directed technical study (e.g., computer science, mathematics, software engineering).
- **Proposed Sample Size**: $N = 10\text{--}20$ participants. This sample size is statistically defensible for within-subjects counterbalanced usability testing and qualitative discovery (Nielsen & Landauer, 1993; Saksono et al., 2023).

### 3.2 Ethical Protocols & Adult Safeguards
1. **Strict Adult-Only Boundary (V1 Scope)**: Participation and V1 platform use are restricted exclusively to adults aged 18 and older (university students and independent adult learners). Secondary school students are excluded from V1 and deferred to Future Work requiring separate research and formal ethical approval.
2. **Voluntary Informed Consent**: Each participant receives a Participant Information Sheet detailing the study purpose, risks, and data handling procedures. Written informed consent is obtained prior to beginning.
3. **Right to Withdraw**: Participants may terminate the session or withdraw their data at any point without academic or personal penalty.
4. **Anonymization & Data Protection**: No personally identifiable information (PII) is stored in research ledgers. Participants are assigned arbitrary identifiers (`P-01`, `P-02`, etc.).

---

## 4. Evaluation Dataset & Candidate Pool

To ensure reproducible, controlled comparisons, all experimental tasks are executed in an **isolated evaluation environment** seeded with a **standardized dataset of 20 candidate study listings** (10 eligible candidate listings in Scenario A and 10 eligible candidate listings in Scenario B), alongside prepared scheduled and completed sessions for check-in and outcome confirmation tasks:

- **Subject Communities**: Software Engineering (`#algorithms-and-ds` for Scenario A; `#web-engineering` for Scenario B).
- **Controlled Listing Attributes**:
  - Structured duration: 30, 45, or 60 minutes (with 45 minutes designated as the target task duration).
  - Spoken languages: the prototype supports English (`en`), Kazakh (`kk`), and Russian (`ru`). All 20 standardized listings use English, and the assigned participant profile declares English. The candidates satisfy strict eligibility for the assigned profile, including channel membership, self-exclusion, full dated availability coverage, and zero bilateral booking collisions.
  - Knowledge levels: Beginner, Intermediate, Advanced.
  - Explicit start windows: Dated UTC half-open intervals `[starts_at, ends_at)` completely covered by the assigned participant profile's availability slots.
- **Controlled Compatibility Gradient (Calculated Against the Assigned Scenario Profile)**: Because compatibility scores are viewer-relative, every seeded listing's band is calculated explicitly against the assigned learner profile (`Score = 100 * (0.40T + 0.35G + 0.25L)`):
  - High compatibility ($S \ge 80.0 / 100$): Exact topic overlap ($T=1.0$), shared goal ($G=1.0$), identical or adjacent level ($L \ge 0.5$), e.g., $40(1.0) + 35(1.0) + 25(1.0) = 100.0 / 100$ or $40(1.0) + 35(1.0) + 25(0.5) = 87.5 / 100$.
  - Moderate compatibility ($50.0 \le S < 80.0 / 100$): Partial topic overlap ($T = 0.50$), shared goal ($G=1.0$), and adjacent level ($L=0.5$), yielding $40(0.50) + 35(1.0) + 25(0.5) = 67.5 / 100$ (or $T = 1/3, G = 1.0, L = 0.5 \to 60.8 / 100$; or $T = 1.0, G = 0.0, L = 1.0 \to 65.0 / 100$).
  - Low compatibility ($S < 50.0 / 100$): Conflicting study goal ($G=0.0$) with partial or minimal topic overlap, e.g., $T = 0.50, G = 0.0, L = 0.5 \to 32.5 / 100$, or $T \le 0.20, G = 0.0, L = 0.0 \to \le 8.0 / 100$.
- **Balanced Chronological Timestamp Arrangements (`early`, `middle`, `late`)**: Placing valid choices exclusively at the bottom of the newest-first feed (positions 9 and 10) would test only the case where suitable listings are older than all distractors. To provide an unbiased comparison across chronological positions while keeping the **exact same 10 candidate listings and compatibility scores** (where valid 45-minute targets rank at positions **1 and 4** under Compatibility sorting), three `created_at` timestamp arrangements are prepared and assigned evenly across counterbalanced participant cohorts:
  - **`early` arrangement**: Valid 45-minute choices appear near the top of the newest-first feed at positions **2 and 3**.
  - **`middle` arrangement**: Valid 45-minute choices appear near the center of the newest-first feed at positions **5 and 6**.
  - **`late` arrangement**: Valid 45-minute choices appear near the end of the newest-first feed at positions **9 and 10**.
  In all three arrangements, Compatibility and Chronological feeds display the **exact same 10 eligible listing IDs** in **different orders** (mean newest-first valid rank = $5.83$ vs. uniform expectation $5.50$).

---

## 5. Experimental Design & Counterbalanced Conditions

The study employs a **within-subjects ($2 \times 1$) counterbalanced factorial design**. Every participant experiences both conditions across two distinct, difficulty-balanced learning scenarios:

```
                            COUNTERBALANCING SCHEMA
                    Group 1 (50%)              Group 2 (50%)
               +----------------------+   +----------------------+
  Block 1      |     Condition A      |   |     Condition B      |
               | (Chronological Feed) |   | (Compatibility Feed) |
               +----------------------+   +----------------------+
                          │                          │
                          ▼                          ▼
  Block 2      |     Condition B      |   |     Condition A      |
               | (Compatibility Feed) |   | (Chronological Feed) |
               +----------------------+   +----------------------+
```

### Condition A: Baseline (Strict Chronological Ordering)
- **Candidate Pool**: The scenario's 10 eligible partner listings filtered by all seven hard eligibility constraints (channel membership, open future status, self-exclusion, no blocks, spoken language match, full dated availability coverage, and no bilateral booking collisions).
- **Ordering**: Strict chronological order: `created_at DESC, id ASC`.
- **Card & Score Presentation**: Identical card metadata, compatibility badges (`Score: X.Y / 100`), and factor explanations ($T, G, L$) as Condition B.

### Condition B: Experimental (Multi-Attribute Compatibility Ranking)
- **Candidate Pool**: The **identical candidate pool** filtered by the **exact same seven hard eligibility constraints** (Invariant #11).
- **Ordering**: Unrounded compatibility score descending, followed by earliest scheduled start, then listing ID: `compatibility_score DESC, starts_at ASC, id ASC`.
- **Card & Score Presentation**: Identical card metadata, compatibility badges (`Score: X.Y / 100`), and factor explanations ($T, G, L$) as Condition A (FR-07).

> **Critical Methodological Invariant (#11)**: Candidate eligibility filters, badges, and explanations are **strictly identical** in both conditions; the viewer's own listings are kept in a separate author management section outside the candidate feed. Changing **only the sorting rule** directly isolates the effect of multi-attribute ranking order in RQ1 (aligned with `docs/compatibility-rules.md` §2.2).

---

## 6. Experimental Tasks & Workflow

Participants execute four standardized tasks reflecting the complete peer learning journey:

1. **Task 1: Partner Discovery & Selection (Primary Evaluated Task)**
   - *Scenario A Prompt (`#algorithms-and-ds`)*: *"Your study goal is **Exam Prep** (`exam_prep`) for an upcoming Algorithms assessment focusing on **Dynamic Programming** and **Graphs**, and your current level is **Intermediate**. Find and select a valid **45-minute** study listing that matches your study goal, covers at least half of your topic focus, and is within one knowledge level of yours."*
   - *Scenario B Prompt (`#web-engineering`)*: *"Your study goal is **Code Review** (`code_review`) focusing on **TypeScript** and **React**, and your current level is **Intermediate**. Find and select a valid **45-minute** study listing that matches your study goal, covers at least half of your topic focus, and is within one knowledge level of yours."*
   - *Execution*: Participant opens the assigned channel candidate feed, evaluates the 10 eligible listings, and clicks **"Respond to Listing"** on their chosen candidate.
   - *Logged Metrics*: Real monotonic elapsed selection time ($T_{\text{select}}$, measured via `performance.now()` from feed render to first `"Respond to Listing"` click), participant code, scenario ID, assigned condition, eligible/displayed listing IDs, selected listing ID, and pre-registered valid-choice classification ($V_{\text{select}}$).

2. **Task 2: Listing Creation & Constraint Specification**
   - *Prompt*: *"Create a new study listing for a 60-minute review session starting tomorrow at 15:00 UTC with required topic tags, knowledge level, study goal, and spoken language."*
   - *Execution*: Participant completes the listing creation form and verifies that their newly authored listing appears in the separate author management section rather than polluting their own partner candidate feed.
   - *Logged Metrics*: Input validation errors encountered, form completion success.

3. **Task 3: Prepared Scheduled Session Check-In**
   - *Prompt*: *"Open your prepared scheduled session whose start window is currently open and check in to transition the session into the active study state."*
   - *Execution*: In the technical pilot, the facilitator prepares the scheduled session in the isolated client-side prototype and sets `demoClock` before presenting the task. The main study is planned for Working-V1 after the backend is implemented.
   - *Logged Metrics*: Successful state transition from `scheduled` to `active`, elapsed check-in time.

4. **Task 4: Collaborative Outcome Editing & Mutual Confirmation**
   - *Prompt*: *"Open your prepared completed session, review the partner's v1 outcome summary, and either confirm v1 or update the summary and complete mutual version approval."*
   - *Execution*: Participant inspects versioned outcome state on the prepared completed session and completes version-safe confirmation.
   - *Logged Metrics*: Successful outcome confirmation without unhandled 409 conflict errors.

---

## 7. Quantitative & Qualitative Dependent Measures

| Measure | Metric Type | Operational Definition / Calculation | Addressed RQ |
| :--- | :--- | :--- | :-: |
| **Selection Validity Rate ($V_{\text{select}}$)** | Quantitative Objective | Count and percentage of selected listings in each condition satisfying **all four pre-registered criteria**: exact study goal match ($G = 1.0$), topic overlap $T \ge 0.50$, skill differential $|L_{\text{viewer}} - L_{\text{listing}}| \le 1$ ($L \ge 0.50$), and exact 45-minute session duration. | **RQ1** |
| **Time to Selection ($T_{\text{select}}$)** | Quantitative Objective | Real elapsed duration in seconds measured via a monotonic high-resolution timer (`performance.now()`) from initial candidate feed render to the first `"Respond to Listing"` click (never derived from simulated demo clocks). | **RQ1** |
| **Inspected Cards Count ($C_{\text{inspect}}$)** | Quantitative, observer-recorded | An observer manually counts listing-card clicks or expansions before the first selection. This count is recorded separately from the prototype telemetry. | **RQ1** |
| **Explanation Comprehension Score ($C_{\text{score}}$)** | Quantitative Objective | Single post-study score out of 3 per participant (administered once in Phase 6 after both blocks): (1) identifying the primary factor in a 3-part score, (2) interpreting why a score is partial, and (3) identifying missing-preference chronological fallback. | **RQ2** |
| **Perceived Transparency Rating** | Quantitative Subjective | 7-point Likert item: *"I understood why each study candidate received its compatibility score"* (1 = Strongly Disagree, 7 = Strongly Agree). | **RQ2** |
| **System Usability Scale (SUS)** | Quantitative Standardized | Single post-study overall usability score per participant (administered once in Phase 6 after both blocks; Brooke, 1996, 0–100 scale; evaluates overall system usability rather than comparing SUS between feeds). | **RQ3** |
| **Task Completion Rate ($R_{\text{complete}}$)** | Quantitative Objective | Percentage of participants successfully executing Tasks 1–4 without critical fatal errors. | **RQ3** |
| **Qualitative Feedback / Friction Log** | Qualitative Semistructured | Thematic analysis of post-task verbal responses regarding confusing UI states, trust, and perceived fairness. | **RQ1–RQ3** |

---

## 8. Pre-Recruitment Pilot & Step-by-Step Experimental Procedure

Before recruiting main-study participants, a **technical pilot run** will verify four invariants in the in-memory client-side prototype (`prototype/app.js`). The pilot uses `exportStudyTelemetry(participant_code)` to inspect both task blocks. The same checks are planned for Working-V1 after the backend is implemented.

1. Both conditions export identical eligible listing ID sets for each scenario across all three chronological placements (`early`, `middle`, and `late`). The displayed order differs.
2. An active timed trial locks the sort mode, channel, persona, preferences, and exploratory browsing. Selections outside the displayed candidate set are rejected. The monotonic timer (`performance.now()`) starts when the assigned feed becomes visible.
3. Switching scenarios retains the in-memory records from both blocks. `exportStudyTelemetry(participant_code)` yields two records with distinct scenario IDs per participant.
4. Prepared sessions enforce both participants' check-in within the 10-minute `no_show` window and reset between participants.

Each main-study participant session is structured into six sequential phases totaling approximately 55 minutes:

```
┌────────────────────────────────────────────────────────────────────────┐
│ Phase 1: Onboarding & Informed Consent (5 min)                         │
│ - Explain voluntary study, privacy safeguards, and adult consent       │
│ - Collect basic demographics (academic discipline, study habits)       │
└───────────────────────────────────┬────────────────────────────────────┘
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ Phase 2: Interface Familiarization (5 min)                             │
│ - Walk through interface layout, channel switcher, and persona selector │
│ - Conduct one non-evaluated trial task                                 │
└───────────────────────────────────┬────────────────────────────────────┘
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ Phase 3: Block 1 Execution (Condition A or B) (15 min)                 │
│ - Execute Tasks 1 through 4 under first assigned ordering condition    │
│ - System logs timing, clicks, and selections automatically             │
└───────────────────────────────────┬────────────────────────────────────┘
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ Phase 4: Intermediate Assessment (5 min)                               │
│ - Administer condition-specific subjective satisfaction items          │
│ - 2-minute cognitive rest break                                        │
└───────────────────────────────────┬────────────────────────────────────┘
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ Phase 5: Block 2 Execution (Alternate Condition) (15 min)              │
│ - Execute Tasks 1 through 4 under second assigned ordering condition   │
│ - Scenario topic is varied to prevent recall bias                      │
└───────────────────────────────────┬────────────────────────────────────┘
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ Phase 6: Post-Study Evaluation & Debrief (10 min)                      │
│ - Standardized 10-item System Usability Scale (SUS) questionnaire       │
│ - 3-item Objective Explanation Comprehension Test                      │
│ - Short semi-structured qualitative exit interview & debriefing        │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 9. Threats to Validity & Methodological Limitations

1. **Construct Validity (Recorded Session Duration vs. Attention or Mastery)**:
   - *Limitation*: The server timer records session duration (including any permitted reconnection grace period up to 60 seconds) alongside self-reported mutual outcomes; it cannot verify sustained cognitive attention or administer longitudinal subject pre- and post-tests.
   - *Mitigation*: The project explicitly frames its scope around **partner coordination, discovery efficiency, and workflow usability**, without claiming verified attention or academic grade gains.
2. **Internal Validity (Order & Carryover Effects)**:
   - *Limitation*: Participants may perform faster in the second block due to interface familiarity.
   - *Mitigation*: Systematic $A \to B$ vs. $B \to A$ counterbalancing across cohorts, paired with distinct subject scenarios (`#algorithms-and-ds` vs. `#web-engineering`) and identical card badges/explanations so only sort order varies.
3. **External Validity (Sample Generalizability)**:
   - *Limitation*: A convenience sample of 10–20 adult learners cannot represent all global self-directed learners across disparate ages and domains.
   - *Mitigation*: Findings are explicitly reported as an exploratory evaluation of a software engineering platform, avoiding sweeping sociological generalizations.
4. **Ecological Validity (Isolated Seeded Evaluation Environment)**:
   - *Limitation*: The current technical-pilot environment is an isolated, in-memory client-side prototype with `demoClock`, 20 standardized listings, and prepared session fixtures. The main study is planned for Working-V1 after backend implementation. Both settings use scripted tasks and a fixed candidate pool.
   - *Mitigation*: Scripted scenarios isolate partner selection validity and selection speed without confounding availability noise, and this limitation is discussed explicitly in the thesis evaluation chapter.
