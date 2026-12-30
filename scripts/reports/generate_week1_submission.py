"""
generate_week1_submission.py
Generates the Week 1 Graduation Project deliverables:
  - SE-2416_Zhumirov_Week1.pdf  (Primary required PDF deliverable)
  - SE-2416_Zhumirov_Week1.docx (Editable companion Word document)

Strictly compliant with Week 1 assignment requirements and clean academic print style:
- Page format: A4 with 1-inch (72 pt) margins on all sides.
- Font: Times New Roman throughout (body, headings, tables, headers, footers).
- Color: Pure black text (#000000), white table backgrounds, thin 0.5 pt borders.
- Writing hygiene: 100% English, zero em/en dashes as prose punctuation, zero raw LaTeX tokens.
- Abstract word count verified strictly within 150-250 words.
"""

import os
import re

from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT, TA_CENTER, TA_JUSTIFY
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether
)
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase.pdfmetrics import registerFontFamily

import docx
from docx.shared import Inches, Pt, RGBColor, Mm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls


# =============================================================================
# SHARED CONTENT DEFINITIONS (SINGLE SOURCE OF TRUTH)
# =============================================================================

TITLE_PAGE = {
    "ministry": "MINISTRY OF SCIENCE AND HIGHER EDUCATION OF THE REPUBLIC OF KAZAKHSTAN",
    "university": "ASTANA IT UNIVERSITY",
    "school": "School of Software Engineering",
    "program": "Educational Program: Software Engineering",
    "doc_kind": "GRADUATION PROJECT",
    "doc_sub": "Initial Thesis Documentation and Project Planning",
    "title": "Development of a Compatibility-Based Peer Learning Platform",
    "student_name": "Zhumirov Bekzat Yerbolatuly",
    "student_group": "SE-2416",
    "supervisor_name": "Aigerim Kydyrbekova",
    "city_year": "Astana, 2027",
}

ABSTRACT_TEXT = (
    "Peer collaboration helps self-directed learners in technical and academic subjects "
    "stay consistent and work through difficult material together. However, students "
    "arranging a study session in a group chat often need several messages to check "
    "whether a partner shares their goal, works at a compatible skill level, speaks the "
    "same language, and is free for the entire session. This graduation project aims to "
    "develop and evaluate a web platform that helps learners find compatible study "
    "partners, schedule one-to-one sessions, and record their study time. The main "
    "objectives are to define a deterministic multi-attribute compatibility model gated "
    "by language and full schedule overlap, design a modular monolithic architecture and "
    "relational database schema, implement a full-stack web application with clear match "
    "explanations, record server-authoritative session duration and terminal outcomes, "
    "and test partner discovery and usability with adult learners. Methodologically, the "
    "work combines comparative analysis of existing platforms, requirements engineering, "
    "software development with React, TypeScript, Node.js, Express, PostgreSQL, and "
    "WebSockets, automated testing, and a counterbalanced user study. Expected results "
    "include a complete engineering specification, a working full-stack peer learning "
    "application with unit and integration tests, and empirical findings on partner "
    "selection validity, selection time, explanation comprehension, and overall usability."
)

KEYWORDS_LIST = [
    "peer learning",
    "compatibility matching",
    "explainable recommendation",
    "study session scheduling",
    "collaborative learning platform",
    "modular monolith",
]

MAIN_AIM = (
    "This project aims to design, develop, and evaluate a web platform that helps "
    "self-directed learners within topic-specific communities find compatible study "
    "partners, schedule one-to-one sessions, record server-accounted study time, and "
    "confirm session outcomes."
)

OBJECTIVES = [
    (
        "Define an Explainable Compatibility Model",
        "Formulate a deterministic scoring model combining topic-tag overlap (40%), "
        "study-goal match (35%), and knowledge-level proximity (25%), gated strictly by "
        "channel membership, self-exclusion, spoken language match, full availability "
        "coverage, and bilateral booking conflict checks, paired with human-readable "
        "match explanations."
    ),
    (
        "Specify Requirements and Modular Monolithic Architecture",
        "Document functional requirements (FR-01 to FR-19), non-functional requirements "
        "(NFR-01 to NFR-07), a field-level role-based and relationship-based privacy "
        "matrix, and a modular monolithic architecture backed by a normalized PostgreSQL "
        "schema and ordered row-locking rules."
    ),
    (
        "Implement the Prototype and Full-Stack Web Application",
        "Build an interactive client-side prototype validating the end-to-end learner "
        "workflow and edge cases, followed by the full-stack Working-V1 platform using "
        "React, TypeScript, Node.js, Express, PostgreSQL 16, and native WebSockets."
    ),
    (
        "Implement the Complete Session Lifecycle and Time Accounting",
        "Implement scheduled, active, and ended sessions, with separate terminal outcomes "
        "for cancellations and no-shows; record session time on the server, including the "
        "permitted up-to-60-second reconnection period, within a 180-minute UTC daily "
        "allowance; and support version-safe mutual outcome confirmation and post-session "
        "reviews (minimum 300 accounted seconds)."
    ),
    (
        "Verify System Rules and Evaluate Partner Discovery and Usability",
        "Test the matching, privacy, and booking rules through automated unit and "
        "integration tests. In a counterbalanced study with adult learners (aged 18 and "
        "older), compare the proportion of valid partner choices and the time to choose a "
        "partner across the compatibility-ranked and chronological feeds. After both "
        "study blocks, assess participants' understanding of the match explanations with "
        "a three-question test and measure overall usability with the System Usability "
        "Scale (SUS)."
    ),
]

EXPECTED_RESULTS_INTRO = (
    "Completion of the graduation project yields five concrete engineering, verification, "
    "and research outputs:"
)

EXPECTED_RESULTS = [
    (
        "Engineering and Architectural Specification",
        "A complete requirements catalog (19 functional and 7 non-functional "
        "requirements), a field-level RBAC and ReBAC privacy matrix, a session lifecycle "
        "specification covering scheduled, active, ended, cancelled, and no-show sessions, "
        "architectural diagrams (System Context, Use Case, and Component Architecture), "
        "and a normalized PostgreSQL relational schema."
    ),
    (
        "Explainable Compatibility Ranking Engine",
        "A candidate filtering and ranking module that scores eligible listings out of "
        "100 using 40T + 35G + 25L. T measures topic-tag Jaccard overlap, G indicates "
        "whether the learners' study goals match, and L measures how close the learners' "
        "skill levels are, with each factor ranging from 0 to 1. Equal unrounded scores "
        "are ordered by earliest scheduled session start time, then by listing ID."
    ),
    (
        "Working Full-Stack Peer Learning Application (Working-V1)",
        "A reproducibly deployable modular monolithic web platform built with React, "
        "TypeScript, Node.js (Express), PostgreSQL 16, and native WebSockets, supporting "
        "channel-gated discovery, separate author listing management, race-safe booking "
        "acceptance (SELECT FOR UPDATE), synchronous text study sessions, server-recorded "
        "session duration (including the permitted reconnection grace window) within the "
        "180-minute daily cap, and version-safe mutual outcome confirmation."
    ),
    (
        "Automated Unit and Integration Test Suite",
        "Executable verification suites testing candidate eligibility gates, compatibility "
        "scoring and tie-breaking, unauthorized field redaction, concurrent booking "
        "conflict locks, UTC midnight session splits, and the 300-second review "
        "eligibility guard."
    ),
    (
        "Empirical Evaluation Report and Graduation Thesis",
        "The thesis will report partner selection validity and selection time for each "
        "feed condition, together with participants' explanation comprehension scores and "
        "overall System Usability Scale ratings. It will also include anonymized adult "
        "interview findings and discuss study limitations. Recorded session time measures "
        "session duration on the server (including any permitted reconnection period) and "
        "cannot establish learner attention or academic learning gains."
    ),
]

SCHEDULE_INTRO = (
    "Table 1 presents the implementation schedule across all ten main stages of the "
    "graduation project (October 2026 to June 2027), incorporating progressive chapter "
    "drafting alongside implementation, a pre-study pilot check, and an explicit revision "
    "window between pre-defence review and final thesis deposit."
)

PROJECT_STAGES = [
    [
        "1. Literature review and subject-area analysis",
        "Analyze peer learning pedagogy, reciprocal accountability, and collaborative "
        "learning literature; synthesize 14 verified scholarly sources; conduct 3-5 "
        "semi-structured interviews with adult learners (aged 18+) on study coordination "
        "barriers.",
        "01 Oct 2026 -\n27 Dec 2026\n(Literature baseline 20 Oct 2026; interview notes 27 Dec 2026)",
        "14-source literature review matrix and synthesis; interview guide, consent form, "
        "and anonymized adult fieldwork summary."
    ],
    [
        "2. Analysis of existing solutions",
        "Evaluate 5 peer study and learning platforms (Focusmate, Tandem, Brainly, "
        "Discord Study Communities, and Studypool) across 10 uniform criteria (C1-C10); "
        "identify gaps in explainability, schedule gating, privacy, and non-commercial "
        "reciprocity.",
        "10 Oct 2026 -\n27 Dec 2026\n(Completed 20 Oct 2026; final baseline audit 27 Dec 2026)",
        "Comparative systems report and 5-platform by 10-criteria evaluation matrix with "
        "verified platform citations."
    ],
    [
        "3. Requirements definition",
        "Specify functional requirements (FR-01 to FR-19) and non-functional requirements "
        "(NFR-01 to NFR-07); define compatibility rules, field-level RBAC/ReBAC privacy "
        "matrix, and session lifecycle accounting rules; apply supervisor review feedback.",
        "15 Oct 2026 -\n04 Jan 2027\n(Drafted Oct 2026; supervisor-aligned freeze 04 Jan 2027)",
        "Requirements specification, compatibility scoring rules, access control matrix, "
        "and session lifecycle specification."
    ],
    [
        "4. System design and architecture",
        "Define modular monolithic subsystem boundaries; prepare System Context, Use Case, "
        "and Component diagrams; specify PostgreSQL 16 relational schema, cascade rules, "
        "indexes, REST DTOs, WebSocket event schemas, and the Shared Lock Protocol.",
        "18 Oct 2026 -\n18 Jan 2027\n(Diagrams Oct 2026; V1 database DDL and API contracts frozen 18 Jan 2027)",
        "System architecture specification, relational data model, and exported "
        "architectural diagrams."
    ],
    [
        "5. Technology selection",
        "Compare candidate technologies across frontend, backend, database, and real-time "
        "layers; document trade-offs separating the HTML/CSS/JS prototype from the React, "
        "TypeScript, Node.js/Express, PostgreSQL 16, and WebSocket V1 stack; configure "
        "build tooling.",
        "18 Oct 2026 -\n25 Jan 2027\n(Trade-off report Oct 2026; V1 build toolchain verified 25 Jan 2027)",
        "Technology comparison, architectural decision records, and a reproducible "
        "Working-V1 build setup."
    ],
    [
        "6. Implementation",
        "Deliver client-side prototype (Oct 2026); build PostgreSQL migrations, JWT auth, "
        "privacy guards, channels, listings, compatibility engine, and row-locked booking "
        "API (by 15 Feb 2027); build WebSocket chat, 60s grace timer, UTC daily ledger, "
        "cancellations/no-shows, mutual outcomes, reviews, and React UI (by 15 Mar 2027).",
        "20 Oct 2026 -\n15 Mar 2027\n(Prototype 22 Oct 2026; backend MVP 15 Feb 2027; V1 freeze 15 Mar 2027)",
        "Verified interactive prototype, full-stack Working-V1 source code, SQL "
        "migrations, and local deployment setup."
    ],
    [
        "7. Testing and evaluation",
        "Run unit and integration suites; prepare isolated 20-listing study environment "
        "and complete pilot test by 29 Mar 2027; run counterbalanced main study with "
        "10-20 adult learners (30 Mar - 08 Apr 2027); analyze feed validity, monotonic "
        "selection time, comprehension, and SUS (09 Apr - 12 Apr 2027).",
        "16 Mar 2027 -\n12 Apr 2027\n(Tests and pilot by 29 Mar; main study 30 Mar - 08 Apr; analysis by 12 Apr)",
        "Automated test verification report, pilot check log, anonymized study dataset, "
        "and empirical evaluation analysis."
    ],
    [
        "8. Documentation preparation",
        "Assemble REST API and WebSocket protocol documentation, PostgreSQL schema "
        "reference, reproducible setup and test runner guide, user and moderator "
        "operational guide, and YouTrack/Git traceability records.",
        "13 Apr 2027 -\n26 Apr 2027\n(Technical documentation freeze 26 Apr 2027)",
        "System technical documentation, API and deployment guide, user manual, and "
        "tagged Git release baseline."
    ],
    [
        "9. Thesis writing",
        "Draft background, literature, requirements, and architecture chapters "
        "progressively from 01 Feb 2027 alongside implementation; add implementation and "
        "study chapters in April; send full draft to supervisor by 10 May 2027; submit "
        "manuscript for review on 20 May 2027; revise after review feedback for final "
        "deposit on 03 Jun 2027.",
        "01 Feb 2027 -\n03 Jun 2027\n(Supervisor draft 10 May; submitted for review 20 May; final deposit 03 Jun)",
        "Complete graduation thesis manuscript revised after supervisor, pre-defence, and "
        "reviewer feedback, plus final archive deposit."
    ],
    [
        "10. Final presentation and defence",
        "Complete departmental pre-defence and external review (20 May - 28 May 2027) "
        "feeding revisions into the 03 Jun final deposit; finalize defence slides and "
        "rehearse live Working-V1 demonstration (04 Jun - 11 Jun 2027); defend before the "
        "State Attestation Commission.",
        "20 May 2027 -\n15 Jun 2027\n(Pre-defence and review 20-28 May; rehearsal 11 Jun; defence mid-June 2027)",
        "Pre-defence package, signed supervisor and external reviews, final defence "
        "slides, live demo script, and completed thesis defence."
    ],
]

CHECKPOINTS_INTRO = (
    "Table 2 summarizes the proposed project milestones anchoring the ten-stage plan "
    "(spring review, deposit, and defence dates are planning targets subject to official "
    "university scheduling)."
)

CHECKPOINT_ROWS = [
    [
        "M-1: Pre-Defense 1 Baseline",
        "24 Oct 2026",
        "Completed (Tag: prob-period-1)",
        "Scope, FR/NFR catalog, architecture diagrams, 14-source literature review, "
        "5-system matrix, evaluation protocol, and interactive prototype."
    ],
    [
        "M-2: Week 1 Planning and Freeze",
        "14 Dec 2026 - 04 Jan 2027",
        "Active Phase",
        "Initial thesis documentation (title page, abstract, aim, objectives, schedule), "
        "adult fieldwork completion, and supervisor-aligned V1 specification freeze."
    ],
    [
        "M-3: Working-V1 Feature Freeze",
        "15 Mar 2027",
        "Proposed",
        "Full-stack React, Express, PostgreSQL 16, and WebSocket platform supporting "
        "ranked discovery, row-locked booking, accounted sessions, and outcomes."
    ],
    [
        "M-4: Pilot and Empirical Study",
        "29 Mar 2027 - 12 Apr 2027",
        "Proposed",
        "Technical pilot check by 29 Mar, counterbalanced adult evaluation (N = 10-20) by "
        "08 Apr, and completed selection, comprehension, and SUS analysis by 12 Apr."
    ],
    [
        "M-5: Review, Revision and Defence",
        "20 May 2027 - 15 Jun 2027",
        "Proposed",
        "Manuscript submitted for review on 20 May, pre-defence and external review "
        "revisions incorporated before 03 Jun final deposit, and mid-June defence."
    ],
]


# =============================================================================
# PDF GENERATION (REPORTLAB)
# =============================================================================

pdfmetrics.registerFont(TTFont("TimesNewRoman", "C:/Windows/Fonts/times.ttf"))
pdfmetrics.registerFont(TTFont("TimesNewRoman-Bold", "C:/Windows/Fonts/timesbd.ttf"))
pdfmetrics.registerFont(TTFont("TimesNewRoman-Italic", "C:/Windows/Fonts/timesi.ttf"))
pdfmetrics.registerFont(TTFont("TimesNewRoman-BoldItalic", "C:/Windows/Fonts/timesbi.ttf"))
registerFontFamily(
    "TimesNewRoman",
    normal="TimesNewRoman",
    bold="TimesNewRoman-Bold",
    italic="TimesNewRoman-Italic",
    boldItalic="TimesNewRoman-BoldItalic",
)


class Week1NumberedCanvas(canvas.Canvas):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        total_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self._draw_header_footer(total_pages)
            canvas.Canvas.showPage(self)
        canvas.Canvas.save(self)

    def _draw_header_footer(self, total_pages):
        if self._pageNumber > 1:
            self.saveState()
            page_w, page_h = A4
            margin = 72.0
            self.setFont("TimesNewRoman", 9.5)
            self.setFillColor(colors.black)
            self.setStrokeColor(colors.HexColor("#666666"))
            self.setLineWidth(0.5)

            # Running header
            self.drawString(
                margin,
                page_h - 46,
                "Development of a Compatibility-Based Peer Learning Platform"
            )
            self.drawRightString(
                page_w - margin,
                page_h - 46,
                "Zhumirov Bekzat | SE-2416"
            )
            self.line(margin, page_h - 51, page_w - margin, page_h - 51)

            # Running footer
            self.line(margin, 52, page_w - margin, 52)
            self.drawCentredString(
                page_w / 2.0,
                38,
                f"Page {self._pageNumber} of {total_pages}"
            )
            self.restoreState()


def build_pdf(output_path):
    margin = 72.0
    printable_w = A4[0] - 2 * margin  # 451.28 pt

    doc = SimpleDocTemplate(
        output_path,
        pagesize=A4,
        leftMargin=margin,
        rightMargin=margin,
        topMargin=margin,
        bottomMargin=margin,
        title="Week 1 - Initial Thesis Documentation and Project Planning",
        author="Zhumirov Bekzat Yerbolatuly",
    )

    st_upper = ParagraphStyle(
        "TitleUpper",
        fontName="TimesNewRoman-Bold",
        fontSize=12,
        leading=17,
        alignment=TA_CENTER,
        textColor=colors.black,
        spaceAfter=4,
    )
    st_school = ParagraphStyle(
        "TitleSchool",
        fontName="TimesNewRoman",
        fontSize=12,
        leading=17,
        alignment=TA_CENTER,
        textColor=colors.black,
        spaceAfter=2,
    )
    st_kind = ParagraphStyle(
        "TitleKind",
        fontName="TimesNewRoman-Bold",
        fontSize=14,
        leading=20,
        alignment=TA_CENTER,
        textColor=colors.black,
        spaceAfter=10,
    )
    st_main_title = ParagraphStyle(
        "TitleMain",
        fontName="TimesNewRoman-Bold",
        fontSize=16,
        leading=22,
        alignment=TA_CENTER,
        textColor=colors.black,
        spaceAfter=10,
    )
    st_sub = ParagraphStyle(
        "TitleSub",
        fontName="TimesNewRoman",
        fontSize=12,
        leading=16,
        alignment=TA_CENTER,
        textColor=colors.black,
    )
    st_meta = ParagraphStyle(
        "TitleMeta",
        fontName="TimesNewRoman",
        fontSize=12,
        leading=18,
        alignment=TA_LEFT,
        textColor=colors.black,
    )
    st_city = ParagraphStyle(
        "TitleCity",
        fontName="TimesNewRoman",
        fontSize=12,
        leading=16,
        alignment=TA_CENTER,
        textColor=colors.black,
    )

    st_h1 = ParagraphStyle(
        "H1",
        fontName="TimesNewRoman-Bold",
        fontSize=12.5,
        leading=16,
        alignment=TA_LEFT,
        textColor=colors.black,
        spaceBefore=10,
        spaceAfter=5,
        keepWithNext=True,
    )
    st_h2 = ParagraphStyle(
        "H2",
        fontName="TimesNewRoman-Bold",
        fontSize=11.5,
        leading=15,
        alignment=TA_LEFT,
        textColor=colors.black,
        spaceBefore=6,
        spaceAfter=3,
        keepWithNext=True,
    )
    st_body = ParagraphStyle(
        "Body",
        fontName="TimesNewRoman",
        fontSize=11.5,
        leading=15.6,
        alignment=TA_JUSTIFY,
        textColor=colors.black,
        spaceAfter=5.5,
    )
    st_list = ParagraphStyle(
        "NumberedItem",
        fontName="TimesNewRoman",
        fontSize=11.0,
        leading=14.8,
        alignment=TA_JUSTIFY,
        textColor=colors.black,
        leftIndent=16,
        firstLineIndent=-16,
        spaceAfter=4,
    )
    st_caption = ParagraphStyle(
        "TableCaption",
        fontName="TimesNewRoman-Bold",
        fontSize=10.5,
        leading=14,
        alignment=TA_LEFT,
        textColor=colors.black,
        spaceBefore=4,
        spaceAfter=4,
        keepWithNext=False,
    )
    st_th = ParagraphStyle(
        "TH",
        fontName="TimesNewRoman-Bold",
        fontSize=9.5,
        leading=12,
        alignment=TA_LEFT,
        textColor=colors.black,
    )
    st_td = ParagraphStyle(
        "TD",
        fontName="TimesNewRoman",
        fontSize=9.0,
        leading=11.5,
        alignment=TA_LEFT,
        textColor=colors.black,
    )
    st_td_bold = ParagraphStyle(
        "TDBold",
        fontName="TimesNewRoman-Bold",
        fontSize=9.0,
        leading=11.5,
        alignment=TA_LEFT,
        textColor=colors.black,
    )

    story = []

    # -------------------------------------------------------------------------
    # PAGE 1: THESIS TITLE PAGE
    # Printable height on A4 with 72pt margins is ~697.9 pt.
    # Carefully budget vertical height so Astana, 2027 sits near bottom of Page 1.
    # -------------------------------------------------------------------------
    story.append(Spacer(1, 6))
    story.append(Paragraph(TITLE_PAGE["ministry"], st_upper))
    story.append(Paragraph(TITLE_PAGE["university"], st_upper))
    story.append(Spacer(1, 12))
    story.append(Paragraph(TITLE_PAGE["school"], st_school))
    story.append(Paragraph(TITLE_PAGE["program"], st_school))

    story.append(Spacer(1, 115))
    story.append(Paragraph(TITLE_PAGE["doc_kind"], st_kind))
    story.append(Paragraph(TITLE_PAGE["title"], st_main_title))
    story.append(Paragraph(TITLE_PAGE["doc_sub"], st_sub))

    story.append(Spacer(1, 110))
    right_block = (
        f"<b>Student:</b> {TITLE_PAGE['student_name']}<br/>"
        f"<b>Group:</b> {TITLE_PAGE['student_group']}<br/><br/>"
        f"<b>Supervisor:</b> {TITLE_PAGE['supervisor_name']}"
    )
    meta_table = Table(
        [["", Paragraph(right_block, st_meta)]],
        colWidths=[printable_w * 0.44, printable_w * 0.56],
    )
    meta_table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 0),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
    ]))
    story.append(meta_table)

    story.append(Spacer(1, 140))
    story.append(Paragraph(TITLE_PAGE["city_year"], st_city))
    story.append(PageBreak())

    # -------------------------------------------------------------------------
    # SECTION 1: ABSTRACT AND KEYWORDS
    # -------------------------------------------------------------------------
    story.append(Paragraph("1. Abstract and Keywords", st_h1))
    story.append(Paragraph(ABSTRACT_TEXT, st_body))
    keywords_str = ", ".join(KEYWORDS_LIST)
    story.append(Paragraph(f"<b>Keywords:</b> <i>{keywords_str}</i>.", st_body))

    # -------------------------------------------------------------------------
    # SECTION 2: PROJECT AIM AND OBJECTIVES
    # -------------------------------------------------------------------------
    story.append(Paragraph("2. Project Aim and Objectives", st_h1))
    story.append(Paragraph("2.1 Main Aim", st_h2))
    story.append(Paragraph(MAIN_AIM, st_body))

    story.append(Paragraph("2.2 Specific Objectives", st_h2))
    for idx, (obj_title, obj_desc) in enumerate(OBJECTIVES, start=1):
        story.append(
            KeepTogether([Paragraph(f"<b>{idx}. {obj_title}:</b> {obj_desc}", st_list)])
        )

    # -------------------------------------------------------------------------
    # SECTION 3: EXPECTED RESULTS
    # -------------------------------------------------------------------------
    story.append(Paragraph("3. Expected Results", st_h1))
    story.append(Paragraph(EXPECTED_RESULTS_INTRO, st_body))
    for idx, (res_title, res_desc) in enumerate(EXPECTED_RESULTS, start=1):
        story.append(
            KeepTogether([Paragraph(f"<b>{idx}. {res_title}:</b> {res_desc}", st_list)])
        )

    # -------------------------------------------------------------------------
    # SECTION 4: PROJECT PLAN AND SCHEDULE
    # -------------------------------------------------------------------------
    story.append(PageBreak())
    story.append(Paragraph("4. Graduation Project Plan and Schedule", st_h1))
    story.append(Paragraph(SCHEDULE_INTRO, st_body))
    story.append(
        Paragraph(
            "Table 1. Main Stages, Planned Tasks, Deadlines, and Expected Deliverables",
            st_caption
        )
    )

    sched_headers = [
        Paragraph("Stage", st_th),
        Paragraph("Planned Tasks", st_th),
        Paragraph("Deadlines", st_th),
        Paragraph("Expected Deliverables", st_th),
    ]
    sched_data = [sched_headers]
    for stage_name, tasks, deadline, deliverables in PROJECT_STAGES:
        dl_html = deadline.replace("\n", "<br/>")
        sched_data.append([
            Paragraph(stage_name, st_td_bold),
            Paragraph(tasks, st_td),
            Paragraph(dl_html, st_td),
            Paragraph(deliverables, st_td),
        ])

    col_widths = [
        printable_w * 0.18,  # ~81.2 pt
        printable_w * 0.37,  # ~167.0 pt
        printable_w * 0.17,  # ~76.7 pt
        printable_w * 0.28,  # ~126.4 pt
    ]
    t_sched = Table(sched_data, colWidths=col_widths, repeatRows=1)
    t_sched.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), colors.white),
        ("TEXTCOLOR", (0, 0), (-1, -1), colors.black),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 4.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
        ("LEFTPADDING", (0, 0), (-1, -1), 4.5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4.5),
        ("LINEBELOW", (0, 0), (-1, 0), 1.0, colors.black),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#777777")),
    ]))
    story.append(t_sched)
    story.append(Spacer(1, 10))

    cp_headers = [
        Paragraph("Milestone", st_th),
        Paragraph("Target Date", st_th),
        Paragraph("Status", st_th),
        Paragraph("Key Verification Scope", st_th),
    ]
    cp_data = [cp_headers]
    for cp_name, cp_date, cp_status, cp_scope in CHECKPOINT_ROWS:
        cp_data.append([
            Paragraph(cp_name, st_td_bold),
            Paragraph(cp_date, st_td),
            Paragraph(cp_status, st_td),
            Paragraph(cp_scope, st_td),
        ])

    cp_widths = [
        printable_w * 0.23,
        printable_w * 0.19,
        printable_w * 0.16,
        printable_w * 0.42,
    ]
    t_cp = Table(cp_data, colWidths=cp_widths, repeatRows=1)
    t_cp.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), colors.white),
        ("TEXTCOLOR", (0, 0), (-1, -1), colors.black),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 4.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
        ("LEFTPADDING", (0, 0), (-1, -1), 4.5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4.5),
        ("LINEBELOW", (0, 0), (-1, 0), 1.0, colors.black),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#777777")),
    ]))

    story.append(KeepTogether([
        Paragraph("4.1 Proposed Project Milestones", st_h2),
        Paragraph(CHECKPOINTS_INTRO, st_body),
        Paragraph("Table 2. Proposed Project Milestones", st_caption),
        t_cp,
    ]))

    doc.build(story, canvasmaker=Week1NumberedCanvas)


# =============================================================================
# DOCX GENERATION (PYTHON-DOCX)
# =============================================================================

BLACK = RGBColor(0, 0, 0)
FONT_NAME = "Times New Roman"


def set_cell_margins(cell, top=80, bottom=80, left=100, right=100):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = parse_xml(
        f'<w:tcMar {nsdecls("w")}>'
        f'<w:top w:w="{top}" w:type="dxa"/>'
        f'<w:bottom w:w="{bottom}" w:type="dxa"/>'
        f'<w:left w:w="{left}" w:type="dxa"/>'
        f'<w:right w:w="{right}" w:type="dxa"/>'
        f'</w:tcMar>'
    )
    tcPr.append(tcMar)


def set_table_grid_borders(table, color="777777", sz="4"):
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'<w:top w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:left w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:bottom w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:right w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:insideH w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:insideV w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'</w:tblBorders>'
    )
    tblPr.append(borders)


def set_row_repeat_header(row):
    trPr = row._tr.get_or_add_trPr()
    trPr.append(parse_xml(f'<w:tblHeader {nsdecls("w")}/>'))


def add_xml_field(paragraph, field_text):
    run = paragraph.add_run()
    run.font.name = FONT_NAME
    run.font.size = Pt(9.5)
    run.font.color.rgb = BLACK
    fldChar1 = parse_xml(r'<w:fldChar %s w:fldCharType="begin"/>' % nsdecls('w'))
    instrText = parse_xml(r'<w:instrText %s xml:space="preserve"> %s </w:instrText>' % (nsdecls('w'), field_text))
    fldChar2 = parse_xml(r'<w:fldChar %s w:fldCharType="separate"/>' % nsdecls('w'))
    fldChar3 = parse_xml(r'<w:fldChar %s w:fldCharType="end"/>' % nsdecls('w'))
    run._r.append(fldChar1)
    run._r.append(instrText)
    run._r.append(fldChar2)
    run._r.append(fldChar3)


def build_docx(output_path):
    doc = docx.Document()

    section = doc.sections[0]
    section.page_width = Mm(210)
    section.page_height = Mm(297)
    section.top_margin = Inches(1.0)
    section.bottom_margin = Inches(1.0)
    section.left_margin = Inches(1.0)
    section.right_margin = Inches(1.0)
    section.different_first_page_header_footer = True

    # Running Header & Footer for pages 2+
    hdr_p = section.header.paragraphs[0]
    hdr_p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    r_h = hdr_p.add_run(
        "Development of a Compatibility-Based Peer Learning Platform\t\tZhumirov Bekzat | SE-2416"
    )
    r_h.font.name = FONT_NAME
    r_h.font.size = Pt(9.5)
    r_h.font.color.rgb = BLACK

    ftr_p = section.footer.paragraphs[0]
    ftr_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r_f1 = ftr_p.add_run("Page ")
    r_f1.font.name = FONT_NAME
    r_f1.font.size = Pt(9.5)
    r_f1.font.color.rgb = BLACK
    add_xml_field(ftr_p, "PAGE")
    r_f2 = ftr_p.add_run(" of ")
    r_f2.font.name = FONT_NAME
    r_f2.font.size = Pt(9.5)
    r_f2.font.color.rgb = BLACK
    add_xml_field(ftr_p, "NUMPAGES")

    def add_para(text="", size=12, bold=False, italic=False, align=WD_ALIGN_PARAGRAPH.JUSTIFY,
                 space_before=0, space_after=6, line_spacing=1.35):
        p = doc.add_paragraph()
        p.alignment = align
        p.paragraph_format.space_before = Pt(space_before)
        p.paragraph_format.space_after = Pt(space_after)
        p.paragraph_format.line_spacing = line_spacing
        if text:
            r = p.add_run(text)
            r.font.name = FONT_NAME
            r.font.size = Pt(size)
            r.font.bold = bold
            r.font.italic = italic
            r.font.color.rgb = BLACK
        return p

    # Title page
    add_para(TITLE_PAGE["ministry"], size=12, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=3, line_spacing=1.2)
    add_para(TITLE_PAGE["university"], size=12, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=12, line_spacing=1.2)
    add_para(TITLE_PAGE["school"], size=12, bold=False, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2, line_spacing=1.2)
    add_para(TITLE_PAGE["program"], size=12, bold=False, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=72, line_spacing=1.2)

    add_para(TITLE_PAGE["doc_kind"], size=14, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=8, line_spacing=1.2)
    add_para(TITLE_PAGE["title"], size=16, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=8, line_spacing=1.25)
    add_para(TITLE_PAGE["doc_sub"], size=12, bold=False, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=70, line_spacing=1.2)

    for label, val in [
        ("Student: ", TITLE_PAGE["student_name"]),
        ("Group: ", TITLE_PAGE["student_group"]),
    ]:
        p = add_para("", align=WD_ALIGN_PARAGRAPH.LEFT, space_after=3, line_spacing=1.25)
        p.paragraph_format.left_indent = Inches(2.8)
        r1 = p.add_run(label)
        r1.font.name = FONT_NAME
        r1.font.size = Pt(12)
        r1.font.bold = True
        r1.font.color.rgb = BLACK
        r2 = p.add_run(val)
        r2.font.name = FONT_NAME
        r2.font.size = Pt(12)
        r2.font.color.rgb = BLACK

    p_sup = add_para("", align=WD_ALIGN_PARAGRAPH.LEFT, space_before=10, space_after=78, line_spacing=1.25)
    p_sup.paragraph_format.left_indent = Inches(2.8)
    r1 = p_sup.add_run("Supervisor: ")
    r1.font.name = FONT_NAME
    r1.font.size = Pt(12)
    r1.font.bold = True
    r1.font.color.rgb = BLACK
    r2 = p_sup.add_run(TITLE_PAGE["supervisor_name"])
    r2.font.name = FONT_NAME
    r2.font.size = Pt(12)
    r2.font.color.rgb = BLACK

    add_para(TITLE_PAGE["city_year"], size=12, bold=False, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=0, line_spacing=1.2)
    doc.add_page_break()

    # Section 1
    add_para("1. Abstract and Keywords", size=13, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=4, space_after=6)
    add_para(ABSTRACT_TEXT, size=12, align=WD_ALIGN_PARAGRAPH.JUSTIFY, space_after=8)
    p_kw = add_para("", align=WD_ALIGN_PARAGRAPH.JUSTIFY, space_after=10)
    rk1 = p_kw.add_run("Keywords: ")
    rk1.font.name = FONT_NAME
    rk1.font.size = Pt(12)
    rk1.font.bold = True
    rk1.font.color.rgb = BLACK
    rk2 = p_kw.add_run(", ".join(KEYWORDS_LIST) + ".")
    rk2.font.name = FONT_NAME
    rk2.font.size = Pt(12)
    rk2.font.italic = True
    rk2.font.color.rgb = BLACK

    # Section 2
    add_para("2. Project Aim and Objectives", size=13, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=8, space_after=4)
    add_para("2.1 Main Aim", size=12, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=4, space_after=4)
    add_para(MAIN_AIM, size=12, align=WD_ALIGN_PARAGRAPH.JUSTIFY, space_after=6)
    add_para("2.2 Specific Objectives", size=12, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=6, space_after=4)

    for idx, (title_txt, desc_txt) in enumerate(OBJECTIVES, start=1):
        p = add_para("", align=WD_ALIGN_PARAGRAPH.JUSTIFY, space_after=4, line_spacing=1.3)
        p.paragraph_format.left_indent = Inches(0.25)
        p.paragraph_format.first_line_indent = Inches(-0.25)
        p.paragraph_format.keep_together = True
        rb = p.add_run(f"{idx}. {title_txt}: ")
        rb.font.name = FONT_NAME
        rb.font.size = Pt(11.5)
        rb.font.bold = True
        rb.font.color.rgb = BLACK
        rn = p.add_run(desc_txt)
        rn.font.name = FONT_NAME
        rn.font.size = Pt(11.5)
        rn.font.color.rgb = BLACK

    # Section 3
    add_para("3. Expected Results", size=13, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=10, space_after=4)
    add_para(EXPECTED_RESULTS_INTRO, size=12, align=WD_ALIGN_PARAGRAPH.JUSTIFY, space_after=6)
    for idx, (title_txt, desc_txt) in enumerate(EXPECTED_RESULTS, start=1):
        p = add_para("", align=WD_ALIGN_PARAGRAPH.JUSTIFY, space_after=4, line_spacing=1.3)
        p.paragraph_format.left_indent = Inches(0.25)
        p.paragraph_format.first_line_indent = Inches(-0.25)
        p.paragraph_format.keep_together = True
        rb = p.add_run(f"{idx}. {title_txt}: ")
        rb.font.name = FONT_NAME
        rb.font.size = Pt(11.5)
        rb.font.bold = True
        rb.font.color.rgb = BLACK
        rn = p.add_run(desc_txt)
        rn.font.name = FONT_NAME
        rn.font.size = Pt(11.5)
        rn.font.color.rgb = BLACK

    # Section 4
    doc.add_page_break()
    add_para("4. Graduation Project Plan and Schedule", size=13, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=4, space_after=6)
    add_para(SCHEDULE_INTRO, size=12, align=WD_ALIGN_PARAGRAPH.JUSTIFY, space_after=6)
    add_para("Table 1. Main Stages, Planned Tasks, Deadlines, and Expected Deliverables", size=10.5, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT, space_after=4)

    def add_styled_table(headers, rows, widths_in):
        tbl = doc.add_table(rows=1 + len(rows), cols=len(headers))
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        set_table_grid_borders(tbl)
        set_row_repeat_header(tbl.rows[0])

        for c_idx, h_text in enumerate(headers):
            cell = tbl.rows[0].cells[c_idx]
            set_cell_margins(cell)
            p = cell.paragraphs[0]
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.15
            r = p.add_run(h_text)
            r.font.name = FONT_NAME
            r.font.size = Pt(9.5)
            r.font.bold = True
            r.font.color.rgb = BLACK

        for r_idx, row_vals in enumerate(rows):
            for c_idx, val in enumerate(row_vals):
                cell = tbl.rows[r_idx + 1].cells[c_idx]
                set_cell_margins(cell)
                p = cell.paragraphs[0]
                p.paragraph_format.space_before = Pt(0)
                p.paragraph_format.space_after = Pt(0)
                p.paragraph_format.line_spacing = 1.15
                r = p.add_run(val)
                r.font.name = FONT_NAME
                r.font.size = Pt(9.0)
                r.font.bold = (c_idx == 0)
                r.font.color.rgb = BLACK

        for c_idx, w_in in enumerate(widths_in):
            for cell in tbl.columns[c_idx].cells:
                cell.width = Inches(w_in)

    # Printable width on A4 with 1-in margins is 6.27 in
    add_styled_table(
        ["Stage", "Planned Tasks", "Deadlines", "Expected Deliverables"],
        PROJECT_STAGES,
        [1.19, 2.38, 1.13, 1.57],
    )

    add_para("4.1 Proposed Project Milestones", size=12, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=12, space_after=4)
    add_para(CHECKPOINTS_INTRO, size=12, align=WD_ALIGN_PARAGRAPH.JUSTIFY, space_after=4)
    add_para("Table 2. Proposed Project Milestones", size=10.5, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT, space_after=4)

    add_styled_table(
        ["Milestone", "Target Date", "Status", "Key Verification Scope"],
        CHECKPOINT_ROWS,
        [1.44, 1.19, 1.00, 2.64],
    )

    doc.save(output_path)


# =============================================================================
# VERIFICATION & ENTRYPOINT
# =============================================================================

def verify_constraints():
    words = ABSTRACT_TEXT.split()
    word_count = len(words)
    assert 150 <= word_count <= 250, f"Abstract word count {word_count} outside 150-250!"
    assert 5 <= len(KEYWORDS_LIST) <= 7, f"Keywords count {len(KEYWORDS_LIST)} outside 5-7!"
    assert 3 <= len(OBJECTIVES) <= 5, f"Objectives count {len(OBJECTIVES)} outside 3-5!"
    assert len(PROJECT_STAGES) == 10, f"Expected 10 stages, found {len(PROJECT_STAGES)}!"

    # Ensure zero em-dashes or en-dashes in all text blocks
    all_text = " ".join(
        [ABSTRACT_TEXT, MAIN_AIM, EXPECTED_RESULTS_INTRO, SCHEDULE_INTRO]
        + [t + " " + d for t, d in OBJECTIVES]
        + [t + " " + d for t, d in EXPECTED_RESULTS]
        + [" ".join(r) for r in PROJECT_STAGES]
        + [" ".join(r) for r in CHECKPOINT_ROWS]
    )
    assert "\u2014" not in all_text and "\u2013" not in all_text, "Found em/en dash!"
    assert "$" not in all_text, "Found raw LaTeX dollar sign!"
    return word_count


if __name__ == "__main__":
    wc = verify_constraints()
    root_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    out_dir = os.path.join(root_dir, "submissions", "week1")
    os.makedirs(out_dir, exist_ok=True)
    pdf_out = os.path.join(out_dir, "SE-2416_Zhumirov_Week1.pdf")
    docx_out = os.path.join(out_dir, "SE-2416_Zhumirov_Week1.docx")

    build_pdf(pdf_out)
    build_docx(docx_out)

    print(f"Verified Abstract word count: {wc} words (target: 150-250)")
    print(f"Verified Keywords count: {len(KEYWORDS_LIST)} keywords (target: 5-7)")
    print(f"Verified Objectives count: {len(OBJECTIVES)} objectives (target: 3-5)")
    print(f"Verified Schedule stages: {len(PROJECT_STAGES)} stages")
    print(f"Generated PDF:  {pdf_out} ({os.path.getsize(pdf_out)} bytes)")
    print(f"Generated DOCX: {docx_out} ({os.path.getsize(docx_out)} bytes)")
