# Week 1: Initial Thesis Documentation and Project Planning

## Title Page Metadata

- **Ministry**: Ministry of Science and Higher Education of the Republic of Kazakhstan
- **University**: Astana IT University
- **School / Programme**: School of Software Engineering (Educational Program: Software Engineering)
- **Graduation Project Title**: Development of a Compatibility-Based Peer Learning Platform
- **Student**: Zhumirov Bekzat Yerbolatuly (Group SE-2416)
- **Supervisor**: Aigerim Kydyrbekova
- **City and Year**: Astana, 2027

---

## 1. Abstract and Keywords

Peer collaboration helps self-directed learners in technical and academic subjects stay consistent and work through difficult material together. However, students arranging a study session in a group chat often need several messages to check whether a partner shares their goal, works at a compatible skill level, speaks the same language, and is free for the entire session. This graduation project aims to develop and evaluate a web platform that helps learners find compatible study partners, schedule one-to-one sessions, and record their study time. The main objectives are to define a deterministic multi-attribute compatibility model gated by language and full schedule overlap, design a modular monolithic architecture and relational database schema, implement a full-stack web application with clear match explanations, record server-authoritative session duration and terminal outcomes, and test partner discovery and usability with adult learners. Methodologically, the work combines comparative analysis of existing platforms, requirements engineering, software development with React, TypeScript, Node.js, Express, PostgreSQL, and WebSockets, automated testing, and a counterbalanced user study. Expected results include a complete engineering specification, a working full-stack peer learning application with unit and integration tests, and empirical findings on partner selection validity, selection time, explanation comprehension, and overall usability.

**Keywords:** peer learning, compatibility matching, explainable recommendation, study session scheduling, collaborative learning platform, modular monolith

---

## 2. Project Aim and Objectives

### 2.1 Main Aim

This project aims to design, develop, and evaluate a web platform that helps self-directed learners within topic-specific communities find compatible study partners, schedule one-to-one sessions, record server-accounted study time, and confirm session outcomes.

### 2.2 Specific Objectives

1. **Define an Explainable Compatibility Model**: Formulate a deterministic scoring model combining topic-tag overlap (40%), study-goal match (35%), and knowledge-level proximity (25%), gated strictly by channel membership, self-exclusion, spoken language match, full availability coverage, and bilateral booking conflict checks, paired with human-readable match explanations.
2. **Specify Requirements and Modular Monolithic Architecture**: Document functional requirements (FR-01 to FR-19), non-functional requirements (NFR-01 to NFR-07), a field-level role-based and relationship-based privacy matrix, and a modular monolithic architecture backed by a normalized PostgreSQL schema and ordered row-locking rules.
3. **Implement the Prototype and Full-Stack Web Application**: Build an interactive client-side prototype validating the end-to-end learner workflow and edge cases, followed by the full-stack Working-V1 platform using React, TypeScript, Node.js, Express, PostgreSQL 16, and native WebSockets.
4. **Implement the Complete Session Lifecycle and Time Accounting**: Implement scheduled, active, and ended sessions, with separate terminal outcomes for cancellations and no-shows; record session time on the server, including the permitted up-to-60-second reconnection period, within a 180-minute UTC daily allowance; and support version-safe mutual outcome confirmation and post-session reviews (minimum 300 accounted seconds).
5. **Verify System Rules and Evaluate Partner Discovery and Usability**: Test the matching, privacy, and booking rules through automated unit and integration tests. In a counterbalanced study with adult learners (aged 18 and older), compare the proportion of valid partner choices and the time to choose a partner across the compatibility-ranked and chronological feeds. After both study blocks, assess participants' understanding of the match explanations with a three-question test and measure overall usability with the System Usability Scale (SUS).

---

## 3. Expected Results

Completion of the graduation project yields five concrete engineering, verification, and research outputs:

1. **Engineering and Architectural Specification**: A complete requirements catalog (19 functional and 7 non-functional requirements), a field-level RBAC and ReBAC privacy matrix, a session lifecycle specification covering scheduled, active, ended, cancelled, and no-show sessions, architectural diagrams (System Context, Use Case, and Component Architecture), and a normalized PostgreSQL relational schema.
2. **Explainable Compatibility Ranking Engine**: A candidate filtering and ranking module that scores eligible listings out of 100 using `40T + 35G + 25L`. `T` measures topic-tag Jaccard overlap, `G` indicates whether the learners' study goals match, and `L` measures how close the learners' skill levels are, with each factor ranging from 0 to 1. Equal unrounded scores are ordered by earliest scheduled session start time, then by listing ID.
3. **Working Full-Stack Peer Learning Application (Working-V1)**: A reproducibly deployable modular monolithic web platform built with React, TypeScript, Node.js (Express), PostgreSQL 16, and native WebSockets, supporting channel-gated discovery, separate author listing management, race-safe booking acceptance (`SELECT FOR UPDATE`), synchronous text study sessions, server-recorded session duration (including the permitted reconnection grace window) within the 180-minute daily cap, and version-safe mutual outcome confirmation.
4. **Automated Unit and Integration Test Suite**: Executable verification suites testing candidate eligibility gates, compatibility scoring and tie-breaking, unauthorized field redaction, concurrent booking conflict locks, UTC midnight session splits, and the 300-second review eligibility guard.
5. **Empirical Evaluation Report and Graduation Thesis**: The thesis will report partner selection validity and selection time for each feed condition, together with participants' explanation comprehension scores and overall System Usability Scale ratings. It will also include anonymized adult interview findings and discuss study limitations. Recorded session time measures session duration on the server (including any permitted reconnection period) and cannot establish learner attention or academic learning gains.

---

## 4. Graduation Project Plan and Schedule

Table 1 defines the ten main stages of the graduation project across the academic lifecycle (October 2026 to June 2027), incorporating early chapter drafting alongside implementation, a pre-study pilot run, and an explicit revision window between pre-defence review and final thesis deposit.

| Stage | Planned Tasks | Deadlines | Expected Deliverables |
| :--- | :--- | :--- | :--- |
| **1. Literature review and subject-area analysis** | Analyze peer learning pedagogy, reciprocal accountability, and collaborative learning literature; synthesize 14 verified scholarly sources; conduct 3-5 semi-structured interviews with adult learners (aged 18+) on study coordination barriers. | 01 Oct 2026 - 27 Dec 2026 *(Literature baseline 20 Oct 2026; interview synthesis 27 Dec 2026)* | Literature review matrix and critical synthesis; interview guide, consent form, and anonymized adult fieldwork notes. |
| **2. Analysis of existing solutions** | Evaluate 5 peer study and learning platforms (Focusmate, Tandem, Brainly, Discord Study Communities, and Studypool) across 10 uniform criteria (C1-C10); identify gaps in explainability, schedule gating, privacy, and non-commercial reciprocity. | 10 Oct 2026 - 27 Dec 2026 *(Completed 20 Oct 2026; final baseline audit 27 Dec 2026)* | Comparative systems report and 5-platform by 10-criteria evaluation matrix. |
| **3. Requirements definition** | Specify functional requirements (FR-01 to FR-19) and non-functional requirements (NFR-01 to NFR-07); define compatibility rules, field-level RBAC/ReBAC privacy matrix, and session lifecycle accounting rules; apply supervisor review feedback. | 15 Oct 2026 - 04 Jan 2027 *(Drafted Oct 2026; supervisor-aligned freeze 04 Jan 2027)* | Requirements specification, compatibility rules, access control matrix, and session lifecycle specification. |
| **4. System design and architecture** | Define modular monolithic subsystem boundaries; prepare System Context, Use Case, and Component diagrams; specify PostgreSQL 16 relational schema, cascade rules, indexes, REST DTOs, WebSocket event schemas, and the Shared Lock Protocol. | 18 Oct 2026 - 18 Jan 2027 *(Diagrams Oct 2026; V1 database DDL and API contracts frozen 18 Jan 2027)* | System architecture specification, relational data model, and exported architectural diagrams. |
| **5. Technology selection** | Compare candidate technologies across frontend, backend, database, and real-time layers; document trade-offs separating the HTML/CSS/JS prototype from the React, TypeScript, Node.js/Express, PostgreSQL 16, and WebSocket V1 stack; configure build tooling. | 18 Oct 2026 - 25 Jan 2027 *(Trade-off report Oct 2026; V1 build toolchain verified 25 Jan 2027)* | Technology comparison report, architectural decision records, and reproducible Working-V1 build setup. |
| **6. Implementation** | Deliver client-side prototype (Oct 2026); build PostgreSQL migrations, JWT auth, privacy guards, channels, listings, compatibility engine, and row-locked booking API (by 15 Feb 2027); build WebSocket chat, 60s grace timer, UTC daily ledger, cancellations/no-shows, mutual outcomes, reviews, and React UI (by 15 Mar 2027). | 20 Oct 2026 - 15 Mar 2027 *(Prototype 22 Oct 2026; backend MVP 15 Feb 2027; V1 feature freeze 15 Mar 2027)* | Verified interactive prototype, full-stack Working-V1 application source code, SQL migrations, and local deployment setup. |
| **7. Testing and evaluation** | Run unit and integration suites; prepare isolated 20-listing study environment and complete pilot test by 29 Mar 2027; run counterbalanced main study with 10-20 adult learners (30 Mar - 08 Apr 2027); analyze feed validity, monotonic selection time, comprehension, and SUS (09 Apr - 12 Apr 2027). | 16 Mar 2027 - 12 Apr 2027 *(Tests and pilot by 29 Mar; main sessions 30 Mar - 08 Apr; analysis by 12 Apr 2027)* | Automated test verification report, pilot check log, anonymized study dataset, and empirical evaluation analysis. |
| **8. Documentation preparation** | Assemble REST API and WebSocket protocol documentation, PostgreSQL schema reference, reproducible setup and test runner guide, user and moderator operational guide, and YouTrack/Git traceability records. | 13 Apr 2027 - 26 Apr 2027 *(Technical documentation freeze 26 Apr 2027)* | System technical documentation, API and deployment guide, user manual, and tagged Git release baseline. |
| **9. Thesis writing** | Draft background, literature, requirements, and architecture chapters progressively from 01 Feb 2027 alongside implementation; add implementation and study chapters in April; send full draft to supervisor by 10 May 2027; submit manuscript for review on 20 May 2027; revise after review feedback for final deposit on 03 Jun 2027. | 01 Feb 2027 - 03 Jun 2027 *(Supervisor draft 10 May; manuscript submitted for review 20 May; final deposit 03 Jun 2027)* | Complete graduation thesis manuscript revised after supervisor, pre-defence, and reviewer feedback, plus final archive deposit. |
| **10. Final presentation and defence** | Complete departmental pre-defence and external review (20 May - 28 May 2027) feeding revisions into the 03 Jun final deposit; finalize defence slides and rehearse live Working-V1 demonstration (04 Jun - 11 Jun 2027); defend before the State Attestation Commission. | 20 May 2027 - 15 Jun 2027 *(Pre-defence and review 20-28 May; final rehearsal 11 Jun; proposed defence mid-June 2027)* | Pre-defence package, signed supervisor and external reviews, final defence slides, live demo script, and completed thesis defence. |
