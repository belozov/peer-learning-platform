"""
generate_final_submission_pdf.py
Generates the canonical university milestone report: SE-2416_Zhumirov_ProbPeriod1.pdf
Strictly compliant with Item 9 of the university evaluation form, prob-period-1 deliverables,
and the clean print-style document formatting rules from Untitled_Document.md:
- Font: Times New Roman throughout (body, headings, tables, headers, footers).
- Black text only. No colored headings. No blue headers or colored fills.
- Tables: Header row in bold, white background, Times New Roman, thin 0.5 pt borders.
- Margins: 1 inch on all sides (72 pt). Page numbers centered in footer.
- Writing: Zero em dashes or en dashes as punctuation (replaced with commas, colons, or parentheses).
- 100% English language throughout (all Russian text translated).
- Section 8 compacted to eliminate the almost-empty page; execution commands consolidated.
- WebSocket discussion in Section 5 corrected (no NFR-03 latency confusion; no unverified <50ms claims).
- Section 8.1 phrasing: "evaluates selected client-side simulation scenarios" with clear limitations.
- Figure 5 caption: "Simulated Chat Messages".
"""

import os
import json
from pathlib import Path
from html import escape
import re
from PIL import Image

import reportlab
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether, HRFlowable, Image as RLImage, Flowable
)
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase.pdfmetrics import registerFontFamily

# Register Times New Roman with full Unicode and Cyrillic support
pdfmetrics.registerFont(TTFont('TimesNewRoman', 'C:/Windows/Fonts/times.ttf'))
pdfmetrics.registerFont(TTFont('TimesNewRoman-Bold', 'C:/Windows/Fonts/timesbd.ttf'))
pdfmetrics.registerFont(TTFont('TimesNewRoman-Italic', 'C:/Windows/Fonts/timesi.ttf'))
pdfmetrics.registerFont(TTFont('TimesNewRoman-BoldItalic', 'C:/Windows/Fonts/timesbi.ttf'))
registerFontFamily('TimesNewRoman', normal='TimesNewRoman', bold='TimesNewRoman-Bold', italic='TimesNewRoman-Italic', boldItalic='TimesNewRoman-BoldItalic')

font_normal = 'TimesNewRoman'
font_bold = 'TimesNewRoman-Bold'
font_italic = 'TimesNewRoman-Italic'

class NumberedCanvas(canvas.Canvas):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_decorations(num_pages)
            canvas.Canvas.showPage(self)
        canvas.Canvas.save(self)

    def draw_page_decorations(self, total_pages):
        if self._pageNumber > 1:  # skip cover
            self.saveState()
            self.setFont('TimesNewRoman', 9)
            self.setFillColor(colors.HexColor('#000000'))

            # Running Header: clean black text with thin 0.5pt line
            self.drawString(72, letter[1] - 44, "Peer Learning Platform: Milestone 1 Submission (prob-period-1)")
            self.drawRightString(letter[0] - 72, letter[1] - 44, "SE-2416 | Zhumirov Bekzat")
            self.setStrokeColor(colors.HexColor('#666666'))
            self.setLineWidth(0.5)
            self.line(72, letter[1] - 48, letter[0] - 72, letter[1] - 48)

            # Running Footer: Page number centered in footer as per clean style
            self.line(72, 54, letter[0] - 72, 54)
            footer_text = f"Page {self._pageNumber} of {total_pages}"
            self.drawCentredString(letter[0] / 2.0, 40, footer_text)
            self.restoreState()

class PageRecorder(Flowable):
    def __init__(self, key, registry):
        super().__init__()
        self.key = key
        self.registry = registry
        self.width = 0
        self.height = 0

    def draw(self):
        self.registry[self.key] = self.canv._pageNumber

def get_scaled_image(path, max_w=468, max_h=285):
    if not os.path.exists(path):
        return None
    im = Image.open(path)
    w, h = im.size
    ratio = w / float(h)

    target_w = min(max_w, w)
    target_h = target_w / ratio

    if target_h > max_h:
        target_h = max_h
        target_w = target_h * ratio

    return RLImage(path, width=target_w, height=target_h)

def create_styles():
    styles = getSampleStyleSheet()

    title_cover = ParagraphStyle(
        'CoverTitle',
        fontName=font_bold,
        fontSize=14,
        leading=18,
        textColor=colors.HexColor('#000000'),
        alignment=1, # Center
        spaceAfter=12
    )
    subtitle_cover = ParagraphStyle(
        'CoverSubtitle',
        fontName=font_normal,
        fontSize=12,
        leading=16,
        textColor=colors.HexColor('#000000'),
        alignment=1,
        spaceAfter=18
    )
    h1 = ParagraphStyle(
        'SectionH1',
        fontName=font_bold,
        fontSize=12,
        leading=15,
        textColor=colors.HexColor('#000000'),
        spaceBefore=12,
        spaceAfter=6,
        keepWithNext=True
    )
    h2 = ParagraphStyle(
        'SectionH2',
        fontName=font_bold,
        fontSize=12,
        leading=15,
        textColor=colors.HexColor('#000000'),
        spaceBefore=8,
        spaceAfter=4,
        keepWithNext=True
    )
    body = ParagraphStyle(
        'CustomBody',
        fontName=font_normal,
        fontSize=10.5,
        leading=13.5,
        textColor=colors.HexColor('#000000'),
        spaceAfter=5
    )
    bullet = ParagraphStyle(
        'CustomBullet',
        parent=body,
        leftIndent=14,
        firstLineIndent=-9,
        spaceAfter=2.5
    )
    callout = ParagraphStyle(
        'CustomCallout',
        fontName=font_italic,
        fontSize=8.5,
        leading=10.5,
        textColor=colors.HexColor('#000000'),
        backColor=colors.HexColor('#FAFAFA'),
        borderColor=colors.HexColor('#666666'),
        borderWidth=0.5,
        borderPadding=4,
        spaceBefore=2,
        spaceAfter=3
    )
    warning_box = ParagraphStyle(
        'CustomWarning',
        fontName=font_normal,
        fontSize=10,
        leading=13,
        textColor=colors.HexColor('#000000'),
        backColor=colors.HexColor('#FAFAFA'),
        borderColor=colors.HexColor('#333333'),
        borderWidth=0.5,
        borderPadding=6,
        spaceBefore=4,
        spaceAfter=5
    )
    code_block = ParagraphStyle(
        'CustomCode',
        fontName='Courier',
        fontSize=6.5,
        leading=7.8,
        textColor=colors.HexColor('#000000'),
        backColor=colors.HexColor('#F8F8F8'),
        borderColor=colors.HexColor('#999999'),
        borderWidth=0.5,
        borderPadding=4,
        spaceBefore=3,
        spaceAfter=5
    )
    caption_style = ParagraphStyle(
        'FigureCaption',
        fontName=font_bold,
        fontSize=8.5,
        leading=11,
        textColor=colors.HexColor('#000000'),
        alignment=1,
        spaceBefore=3,
        spaceAfter=6
    )
    th_style = ParagraphStyle(
        'TH',
        fontName=font_bold,
        fontSize=7.5,
        leading=9,
        textColor=colors.HexColor('#000000'),
        alignment=0
    )
    td_style = ParagraphStyle(
        'TD',
        fontName=font_normal,
        fontSize=7.2,
        leading=8.6,
        textColor=colors.HexColor('#000000'),
        alignment=0
    )
    td_req = ParagraphStyle(
        'TDReq',
        fontName=font_normal,
        fontSize=7.2,
        leading=8.5,
        textColor=colors.HexColor('#000000'),
        alignment=0
    )
    toc_title = ParagraphStyle(
        'TOCTitle',
        fontName=font_bold,
        fontSize=14,
        leading=18,
        textColor=colors.HexColor('#000000'),
        spaceAfter=12
    )
    toc_row = ParagraphStyle(
        'TOCRow',
        fontName=font_normal,
        fontSize=10,
        leading=14,
        textColor=colors.HexColor('#000000')
    )
    toc_row_bold = ParagraphStyle(
        'TOCRowBold',
        fontName=font_bold,
        fontSize=10,
        leading=14,
        textColor=colors.HexColor('#000000')
    )

    return {
        'cover_title': title_cover,
        'cover_subtitle': subtitle_cover,
        'h1': h1,
        'h2': h2,
        'body': body,
        'bullet': bullet,
        'callout': callout,
        'warning': warning_box,
        'code': code_block,
        'caption': caption_style,
        'th': th_style,
        'td': td_style,
        'td_req': td_req,
        'toc_title': toc_title,
        'toc_row': toc_row,
        'toc_row_bold': toc_row_bold
    }

def create_table(header_row, data_rows, col_widths, styles, total_width=468, padding=(2.5, 3.0), custom_td=None):
    th_style = styles['th']
    td_style = custom_td if custom_td is not None else styles['td']

    norm_factor = total_width / float(sum(col_widths))
    actual_widths = [w * norm_factor for w in col_widths]

    table_data = []
    hdr = [Paragraph(f"<b>{c}</b>", th_style) for c in header_row]
    table_data.append(hdr)

    for row in data_rows:
        r = [Paragraph(str(c), td_style) for c in row]
        table_data.append(r)

    t = Table(table_data, colWidths=actual_widths, repeatRows=1)
    # Style strictly per Untitled_Document.md: white header, thin 0.5pt black/gray border, no blue
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.white),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.black),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('BOTTOMPADDING', (0, 0), (-1, -1), padding[0]),
        ('TOPPADDING', (0, 0), (-1, -1), padding[0]),
        ('LEFTPADDING', (0, 0), (-1, -1), padding[1]),
        ('RIGHTPADDING', (0, 0), (-1, -1), padding[1]),
        ('LINEBELOW', (0, 0), (-1, 0), 1, colors.HexColor('#000000')),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#888888')),
    ]))
    return t

def make_link(url, label=None):
    if label is None:
        label = url
    return f'<a href="{url}" color="#000000"><u>{label}</u></a>'

def build_story(styles, toc_pages, registry):
    story = []

    # =========================================================================
    # COVER PAGE
    # =========================================================================
    story.append(Spacer(1, 18))
    story.append(Paragraph("ASTANA IT UNIVERSITY, DIPLOMA PROJECT MILESTONE", styles['cover_subtitle']))
    story.append(Paragraph("<b>Development of a Compatibility-Based Peer Learning Platform</b>", styles['cover_title']))
    story.append(Paragraph("<b>Item 9 Deliverable: Comprehensive Milestone Report (Pre-Defense 1 / Probation Period 1)</b>", styles['cover_subtitle']))
    story.append(Spacer(1, 10))

    private_file = Path(__file__).resolve().parents[2] / "submissions" / "student.json"
    student = json.loads(private_file.read_text(encoding="utf-8")) if private_file.exists() else {}
    student_id = escape(str(student.get("student_id", "[ID]")))
    email = escape(str(student.get("email", "[email]")))

    meta_rows = [
        ["Student Name and ID:", f"Zhumirov Bekzat | Student ID: {student_id}"],
        ["Academic Email:", email],
        ["Academic Programme:", "SE-2416 (Software Engineering)"],
        ["Academic Supervisor:", "Aigerim Kydyrbekova"],
        ["Academic Milestone:", "Probation Period 1 / Pre-Defense 1 (Checkpoint: October 2026, Prepared, awaiting submission)"],
        ["Official Submission Tag:", f"<b>prob-period-1</b> ({make_link('https://github.com/belozov/peer-learning-platform/tree/prob-period-1', 'GitHub Tag URL')})"],
        ["Git Remote Repository:", make_link("https://github.com/belozov/peer-learning-platform")],
        ["Active Task Branch and PR:", f"PLP-16-research-literature-and-evaluation | {make_link('https://github.com/belozov/peer-learning-platform/pull/2', 'Pull Request #2')}"],
        ["YouTrack Cloud Instance:", f"{make_link('https://bekzat-diploma-2027.youtrack.cloud/projects/PLP', 'PLP Project (Tasks PLP-1 through PLP-22)')}"]
    ]
    t_meta = Table([[Paragraph(f"<b>{r[0]}</b>", styles['td']), Paragraph(r[1], styles['td'])] for r in meta_rows], colWidths=[140, 328])
    t_meta.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.white),
        ('BOX', (0, 0), (-1, -1), 0.5, colors.HexColor('#000000')),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 0), (-1, -1), 3.5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 3.5),
        ('LEFTPADDING', (0, 0), (-1, -1), 6),
        ('RIGHTPADDING', (0, 0), (-1, -1), 6),
        ('LINEBELOW', (0, 0), (-1, -2), 0.5, colors.HexColor('#CCCCCC')),
    ]))
    story.append(t_meta)
    story.append(Spacer(1, 12))

    story.append(Paragraph(
        "<b>Executive Milestone Notice:</b> This document constitutes the comprehensive deliverable for Item 9 of the university evaluation form. "
        "It compiles the complete research, requirements specifications, architectural blueprints, verified literature, runnable demonstration prototype, "
        "and task management records corresponding strictly to Git commit <code>b22f31b</code> tagged as <b>prob-period-1</b>.<br/><br/>"
        "<b>Epistemological Integrity and Scope Boundaries:</b> In strict accordance with academic honesty standards, this submission clearly differentiates delivered software "
        "artifacts from pending research phases. The demonstration prototype is delivered with 13 out of 13 passing automated test suites in Node.js. "
        "Qualitative adult learner interviews (YouTrack task PLP-16) and formal supervisor review feedback (task PLP-21) remain honestly designated as "
        "<b>Pending</b> without simulated findings. Furthermore, commercial monetization and paid tutoring are clarified as deferred to future platform evolution and are not included in V1.",
        styles['callout']
    ))

    story.append(PageBreak())

    # =========================================================================
    # TABLE OF CONTENTS
    # =========================================================================
    story.append(Paragraph("<b>Table of Contents</b>", styles['toc_title']))
    story.append(HRFlowable(width='100%', thickness=0.8, color=colors.HexColor('#000000'), spaceBefore=2, spaceAfter=8))

    toc_entries = [
        ("1. Project Proposal", "sec1", "Problem statement, aim, 4 objectives, scope boundaries, and non-commercial V1 model"),
        ("2. Evidence of the Relevance", "sec2", "Semi-structured interview protocol, adult ethical safeguard, and pending fieldwork"),
        ("3. Literature Review", "sec3", "14 verified scholarly sources, thematic matrix, and calibrated engineering connections"),
        ("4. Existing System Comparison", "sec4", "Comparative analysis of 5 platforms across 10 uniform criteria (C1 through C10)"),
        ("5. Technology Comparison", "sec5", "4 architectural decisions, trade-offs, and prototype vs. Working-V1 separation"),
        ("6. Requirements Specification", "sec6", "19 functional (FR-01 through FR-19) and 7 non-functional (NFR-01 through NFR-07) requirements"),
        ("7. Architecture and Diagrams", "sec7", "System Context, Use Case, Component Diagrams, and 18-entity relational data model"),
        ("8. UX / Prototype", "sec8", "9-step core journey, selected session view (chat, timer, outcomes), and 13 test suites"),
        ("9. Verification and Evaluation Plan", "sec9", "Within-subjects counterbalanced evaluation protocol (RQ1 through RQ3) and clean metrics"),
        ("10. Project Management, Risks & Backlog", "sec10", "WBS (PLP-1 through PLP-22), YouTrack synchronization, risk register, and Git governance"),
        ("11. Supervisor Feedback", "sec11", "Supervisor review governance, action item log, and architectural alignment questions")
    ]

    toc_data = []
    for title, key, desc in toc_entries:
        page_str = str(toc_pages.get(key, "--"))
        toc_data.append([
            Paragraph(f"<b>{title}</b><br/><font color='#444444' size='8'>{desc}</font>", styles['toc_row']),
            Paragraph(f"<b>{page_str}</b>", ParagraphStyle('TOCPage', parent=styles['toc_row_bold'], alignment=2))
        ])

    t_toc = Table(toc_data, colWidths=[420, 48])
    t_toc.setStyle(TableStyle([
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
        ('TOPPADDING', (0, 0), (-1, -1), 3),
        ('LINEBELOW', (0, 0), (-1, -1), 0.5, colors.HexColor('#EEEEEE'))
    ]))
    story.append(t_toc)
    story.append(Spacer(1, 10))

    story.append(Paragraph(
        "<b>Repository and Tag Reference Notice:</b> All file references in this report correspond strictly to the official milestone submission tag "
        f"<b>prob-period-1</b> ({make_link('https://github.com/belozov/peer-learning-platform/tree/prob-period-1')}). "
        "Zero machine-local paths are utilized. All diagram source files (<code>.mmd</code>) and scalable vector exports (<code>.svg</code>) "
        "can be inspected directly online.",
        styles['warning']
    ))

    # =========================================================================
    # SECTION 1: PROJECT PROPOSAL
    # =========================================================================
    story.append(PageBreak())
    story.append(PageRecorder('sec1', registry))
    story.append(Paragraph("1. Project Proposal", styles['h1']))
    story.append(Paragraph(
        f"<b>Primary Tagged Sources:</b> {make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/docs/project-proposal.md', 'docs/project-proposal.md')} | "
        f"{make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/docs/project-scope.md', 'docs/project-scope.md')}",
        styles['caption']
    ))
    story.append(HRFlowable(width='100%', thickness=0.8, color=colors.HexColor('#000000'), spaceBefore=2, spaceAfter=6))

    story.append(Paragraph("1.1 Problem Statement and Background", styles['h2']))
    story.append(Paragraph(
        "Modern self-directed learners enrolled in technical degree programmes (such as Software Engineering, Computer Science, and Data Science) "
        "frequently seek study partners to tackle demanding coursework, practice algorithmic problem solving, and sustain academic motivation. "
        "However, current options for finding study peers introduce severe coordination and compatibility friction:",
        styles['body']
    ))
    story.append(Paragraph("&bull; <b>Generic Messaging and Discord Servers:</b> High conversational noise, lack of structured discovery, no scheduling alignment, and zero commitment tracking.", styles['bullet']))
    story.append(Paragraph("&bull; <b>Commercial Q&A Platforms (Brainly, Studypool):</b> Focus on transactional homework outsourcing and commercial bidding rather than genuine collaborative learning.", styles['bullet']))
    story.append(Paragraph("&bull; <b>Time-Bounded Virtual Coworking (Focusmate):</b> Provides accountability through presence but is completely topic-agnostic and subject-blind.", styles['bullet']))

    story.append(Paragraph("1.2 Target Audience and Pedagogical Model", styles['h2']))
    story.append(Paragraph(
        "The platform is specifically engineered for adult higher-education learners (&ge; 18 years) engaged in collaborative technical study. "
        "In accordance with peer learning theory (Topping, 2005; Boud et al., 2001/2014), the platform enforces <b>complete role parity</b>: "
        "all registered accounts hold the uniform <code>Learner</code> role. Contextual roles (Listing Author and Listing Respondent) have identical agency.<br/><br/>"
        "<b>Delivery Scope Notice (DEC-001):</b> Paid tutoring sessions, commercial billing, and platform monetization are not included in the first version of the system (V1); "
        "they are designated as prospective directions for future platform evolution. The initial version focuses exclusively on non-commercial mutual peer learning among equal participants (peer reciprocity).",
        styles['body']
    ))

    story.append(Paragraph("1.3 Project Aim and Core Objectives", styles['h2']))
    story.append(Paragraph(
        "<b>Aim:</b> Design, develop, and empirically evaluate a web-based, compatibility-driven peer learning platform that eliminates partner coordination friction "
        "through channel-gated communities, explainable multi-attribute matching, accounted synchronous study sessions, and version-safe collaborative outcomes.",
        styles['body']
    ))
    story.append(Paragraph("The aim is realized through four concrete engineering objectives:", styles['body']))
    story.append(Paragraph("1. <b>Requirements and Compatibility Model:</b> Formalize functional requirements (FR-01 through FR-19), non-functional constraints (NFR-01 through NFR-07), and an explainable matching formula (<i>S</i> = 0.40<i>T</i> + 0.35<i>G</i> + 0.25<i>L</i>).", styles['bullet']))
    story.append(Paragraph("2. <b>Architectural Design and Relational Persistence:</b> Architect a Modular Monolith with Node.js/Express, native WebSockets, PostgreSQL 16 row-level locking, and strict concurrency protocols.", styles['bullet']))
    story.append(Paragraph("3. <b>Demonstration Prototype and Automated Harness:</b> Implement an interactive client-side web application verifying the end-to-end user journey with 13 out of 13 passing automated test suites in Node.js.", styles['bullet']))
    story.append(Paragraph("4. <b>Empirical Evaluation Protocol:</b> Formulate a within-subjects counterbalanced protocol (RQ1 through RQ3) measuring partner selection validity, explainability comprehension, and usability (SUS).", styles['bullet']))

    story.append(Paragraph("1.4 Expected Outcomes and Deliverables", styles['h2']))
    story.append(Paragraph(
        "The expected outcome is a fully verified, non-commercial software platform enabling learners to discover compatible peers within 60 seconds, "
        "conduct structured time-bounded sessions with server-authoritative time accounting, and maintain a verifiable collaborative outcome history.",
        styles['body']
    ))

    story.append(Paragraph("1.5 Delivery Scope and Architectural Invariants", styles['h2']))
    story.append(Paragraph(
        "To uphold academic rigor, the project defines strict system boundaries through <b>Architectural Invariants</b>:",
        styles['body']
    ))
    story.append(Paragraph("<b>Invariant #1 (Non-Commercial Scope for V1):</b> The first version of the system (Working-V1) excludes payment gateways, fiat balances, and paid subscription tiers. Monetization mechanisms and paid study formats are deferred to future roadmap phases.", styles['bullet']))
    story.append(Paragraph("<b>Invariant #2 (Zero Third-Party Video Dependency):</b> Platform focuses exclusively on structured scheduling and real-time text chat; learners may optionally share external meeting links if desired.", styles['bullet']))
    story.append(Paragraph("<b>Invariant #12 (Accounted Active Time vs. Learning Gains):</b> Tracked session time measures accounted active mutual participation duration under mutual presence; it does not claim to verify internal cognitive attention or guarantee course grade improvement.", styles['bullet']))

    # =========================================================================
    # SECTION 2: EVIDENCE OF THE RELEVANCE
    # =========================================================================
    story.append(PageBreak())
    story.append(PageRecorder('sec2', registry))
    story.append(Paragraph("2. Evidence of the Relevance", styles['h1']))
    story.append(Paragraph(
        f"<b>Primary Tagged Sources:</b> {make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/docs/user-research.md', 'docs/user-research.md')} | "
        f"YouTrack Task: {make_link('https://bekzat-diploma-2027.youtrack.cloud/issue/PLP-16', 'PLP-16')}",
        styles['caption']
    ))
    story.append(HRFlowable(width='100%', thickness=0.8, color=colors.HexColor('#000000'), spaceBefore=2, spaceAfter=6))

    story.append(Paragraph("2.1 Qualitative Research Protocol and Target Population", styles['h2']))
    story.append(Paragraph(
        "To gather empirical evidence regarding study partner discovery friction, a semi-structured discovery interview protocol has been designed. "
        "The protocol investigates three core dimensions: (1) past partner search friction, (2) decision factors influencing peer trust and compatibility, and "
        "(3) privacy expectations regarding study histories and online availability.",
        styles['body']
    ))

    story.append(Paragraph("2.2 Adult Ethics Safeguard (&ge; 18 Years)", styles['h2']))
    story.append(Paragraph(
        "<b>Institutional Ethics Safeguard:</b> While the broader product vision encompasses secondary school learners, <b>all preliminary user research and "
        "prototype evaluations are strictly restricted to adult participants aged 18 and older</b>. Minor recruitment is deferred pending formal institutional "
        "ethics clearance and parental consent protocols. All participant data is anonymized using participant codes (<code>P-01</code>, <code>P-02</code>, etc.).",
        styles['warning']
    ))

    story.append(Paragraph("2.3 Semi-Structured Interview Guide (8 Core Questions)", styles['h2']))
    story.append(Paragraph("The prepared interview protocol comprises 8 focused discovery prompts:", styles['body']))

    q_data = [
        ["Q1 (Search Experience)", "Describe the last time you tried to find someone to study with. What led you to search?"],
        ["Q2 (Coordination Friction)", "How did you search for potential candidates, and what specific factors made that process difficult or time-consuming?"],
        ["Q3 (Decision Criteria)", "What information did you need to know about the other person before you felt comfortable agreeing to study together?"],
        ["Q4 (Compatibility Dimensions)", "How did specific dimensions (topic tags, current knowledge level, spoken language, study goals, and schedule overlap) affect your choice?"],
        ["Q5 (No-Show Handling)", "Have you experienced a study partner cancelling at the last minute or failing to show up? How was that handled?"],
        ["Q6 (Privacy Expectations)", "What personal information or study history would you prefer to keep completely private versus share publicly?"],
        ["Q7 (Accountability and Trust)", "What would make a study history record or peer review trustworthy to you when evaluating a potential partner?"],
        ["Q8 (Journey Walkthrough)", "Walking through the proposed workflow (Channel, Listing, Ranked Discovery, Accepted Chat, Outcome), what feels intuitive or unnecessary?"]
    ]
    t_q = create_table(["Question ID and Focus", "Interview Prompt"], q_data, [130, 338], styles)
    story.append(t_q)
    story.append(Spacer(1, 6))

    story.append(Paragraph("2.4 Honest Operational Status: Pending Adult Fieldwork (PLP-16)", styles['h2']))
    story.append(Paragraph(
        "<b>Verification Status: PENDING ADULT FIELDWORK (Tracked in YouTrack Task PLP-16).</b><br/>"
        "In accordance with truth-in-reporting standards, no interview notes or participant findings have been simulated or fabricated for this milestone. "
        "The semi-structured protocol, participant information sheet, ethics safeguards, and recording templates are fully formalized in <code>docs/user-research.md</code>. "
        "Participant recruitment and execution of 3 to 5 adult interviews will take place during the Post-Pre-Defense 1 sprint.",
        styles['callout']
    ))

    # =========================================================================
    # SECTION 3: LITERATURE REVIEW
    # =========================================================================
    story.append(PageBreak())
    story.append(PageRecorder('sec3', registry))
    story.append(Paragraph("3. Literature Review", styles['h1']))
    story.append(Paragraph(
        f"<b>Primary Tagged Sources:</b> {make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/docs/literature-review.md', 'docs/literature-review.md')} | "
        f"YouTrack Task: {make_link('https://bekzat-diploma-2027.youtrack.cloud/issue/PLP-17', 'PLP-17')}",
        styles['caption']
    ))
    story.append(HRFlowable(width='100%', thickness=0.8, color=colors.HexColor('#000000'), spaceBefore=2, spaceAfter=6))

    story.append(Paragraph("3.1 Bibliographic Synthesis and Compliance Count", styles['h2']))
    story.append(Paragraph(
        "The literature review surveyed <b>14 verified scholarly publications</b>, satisfying and exceeding all institutional requirements "
        "(&ge; 12 meaningfully used sources, &ge; 8 scientific publications; core works within the last 5 years):",
        styles['body']
    ))
    story.append(Paragraph("&bull; <b>11 Peer-Reviewed Scientific Journal Articles:</b> IEEE TLT, IEEE TE, ACM TOCHI, ACM TACCESS, PACM HCI/CSCW, Computers and Education, ijCSCL, Review of Educational Research, Educational Psychology, Topics in Cognitive Science, and PLOS ONE.", styles['bullet']))
    story.append(Paragraph("&bull; <b>2 Scholarly Edited Book Chapters:</b> Elsevier Science, Routledge.", styles['bullet']))
    story.append(Paragraph("&bull; <b>1 Foundational Academic Monograph:</b> Harvard University Press.", styles['bullet']))
    story.append(Paragraph("&bull; <b>Recent Research (2021 to 2024):</b> 7 publications (50.0% of all cited works published within the last 5 years).", styles['bullet']))
    story.append(Paragraph(
        "All citations were audited against official publisher catalogs, CrossRef records, and Digital Object Identifiers (DOIs). "
        "Previously identified unverified or hallucinated entries from exploratory phases were quarantined or expunged in accordance with academic integrity guidelines.",
        styles['body']
    ))

    story.append(Paragraph("3.2 Verified Bibliographic Register", styles['h2']))

    bib_data = [
        ["S-01", "Topping, K. J. (2005)", "Trends in peer learning.", "Educ. Psychol., 25(6), pp. 631-645", "10.1080/01443410500345172", "Peer-Reviewed Journal"],
        ["S-02", "Chi, M. T. H. (2009)", "Active-constructive-interactive framework.", "Top. Cogn. Sci., 1(1), pp. 73-105", "10.1111/j.1756-8765.2008.01005.x", "Peer-Reviewed Journal"],
        ["S-03", "Kulkarni, C. et al. (2013)", "Peer and self assessment in massive online classes.", "ACM TOCHI, 20(6), Art. 33", "10.1145/2505057", "Peer-Reviewed Journal"],
        ["S-04", "Roscoe & Chi (2007)", "Understanding tutor learning in explanations.", "Rev. Educ. Res., 77(4), pp. 534-574", "10.3102/0034654307309920", "Peer-Reviewed Journal"],
        ["S-05", "Dillenbourg, P. (1999)", "What do you mean by 'collaborative learning'?", "Elsevier Science, pp. 1-19", "ISBN: 9780080435398", "Scholarly Book Chapter"],
        ["S-06", "Boud, D. et al. (2001/14)", "Peer Learning in Higher Education.", "Routledge (Kogan Page)", "ISBN: 9781138007628", "Scholarly Edited Book"],
        ["S-07", "Vygotsky, L. S. (1978)", "Mind in Society: Development of Higher Processes.", "Harvard University Press", "ISBN: 9780674576292", "Academic Monograph"],
        ["S-08", "Revelo-Sánchez et al. (2021)", "Homogeneous Group Formation in CSCL.", "IEEE TLT, 14(4), pp. 486-499", "10.1109/TLT.2021.3105008", "Peer-Reviewed Journal"],
        ["S-09", "Misiejuk & Wasson (2021)", "Backward evaluation in peer assessment.", "Comput. and Educ., 175, 104319", "10.1016/j.compedu.2021.104319", "Peer-Reviewed Journal"],
        ["S-10", "Avila, D. T. et al. (2022)", "Improving Teamwork in Agile Software Education.", "IEEE Trans. Educ., 65(1), pp. 18-29", "10.1109/TE.2021.3084095", "Peer-Reviewed Journal"],
        ["S-11", "Vallès-Català & Palau (2023)", "Minimum entropy collaborative groupings.", "PLOS ONE, 18(3), e0280604", "10.1371/journal.pone.0280604", "Peer-Reviewed Journal"],
        ["S-12", "Tan, J. S. H. et al. (2023)", "Class-wide peer feedback on conceptual knowledge.", "ijCSCL, 18(3), pp. 393-424", "10.1007/s11412-023-09390-4", "Peer-Reviewed Journal"],
        ["S-13", "Saksono, H. et al. (2023)", "Evaluating Similarity Variables for Peer Matching.", "PACM HCI (CSCW2), 7, Art. 269", "10.1145/3610060", "Peer-Reviewed Journal"],
        ["S-14", "Eagle, T. et al. (2024)", "Investigation of Body Doubling with Neurodivergent.", "ACM TACCESS, 17(3), Art. 16", "10.1145/3689648", "Peer-Reviewed Journal"]
    ]
    t_bib = create_table(["ID", "Authors and Year", "Publication Title", "Venue / Publisher", "DOI / ISBN", "Type"], bib_data, [30, 85, 130, 95, 78, 50], styles)
    story.append(t_bib)
    story.append(Spacer(1, 6))

    story.append(Paragraph("3.3 Thematic Matrix and Calibrated Engineering Connections", styles['h2']))

    theme_data = [
        ["1. Reciprocal Symmetrical Collaboration", "Topping (2005), Dillenbourg (1999), Boud et al. (2001/2014)", "Symmetrical problem-solving and absence of evaluative anxiety drive cognitive gains. Commercial tutor-student hierarchies introduce transactional friction and erode mutual accountability.", "<b>DEC-001 and Scope §4:</b> All users hold uniform <code>Learner</code> role. Both have equal agency; paid tutoring is excluded from V1."],
        ["2. Interactive Discourse and Body Doubling", "Chi (2009), Roscoe & Chi (2007), Eagle et al. (2024)", "Interactive dialogue triggers constructive cognitive updates. Virtual co-presence ('body doubling') acts as an external commitment device facilitating self-regulation.", "<b>FR-10, FR-11, FR-17:</b> Real-time synchronous text chat; deterministic 180-min daily allowance; 60s reconnection buffer."],
        ["3. Algorithmic Matching and Explainability", "Vygotsky (1978), Revelo-Sánchez et al. (2021), Vallès-Català & Palau (2023), Saksono et al. (2023)", "Multi-criteria pairing outperforms random search. Recent CSCL literature highlights that opaque recommendations risk reducing user explainability and perceived control, motivating transparent score breakdowns.", "<b>FR-07:</b> Multi-attribute formula <i>S</i> = 0.40<i>T</i> + 0.35<i>G</i> + 0.25<i>L</i> with transparent score breakdown and chronological fallback (C-04)."],
        ["4. Reciprocal Feedback and Version-Safe Closure", "Kulkarni et al. (2013), Misiejuk & Wasson (2021), Tan et al. (2023), Avila et al. (2022)", "Closing feedback loops via structured rubrics and backward evaluation mitigates rating bias and ensures mutual accountability.", "<b>FR-12, FR-13:</b> Version-safe outcome co-confirmation; 300s review eligibility gate (S-01) preventing zero-second review spam."]
    ]
    t_theme = create_table(["Thematic Pillar", "Key Citations", "Core Academic Findings", "Direct Engineering Implementation"], theme_data, [85, 85, 149, 149], styles)
    story.append(t_theme)

    # =========================================================================
    # SECTION 4: EXISTING SYSTEM COMPARISON
    # =========================================================================
    story.append(PageBreak())
    story.append(PageRecorder('sec4', registry))
    story.append(Paragraph("4. Existing System Comparison", styles['h1']))
    story.append(Paragraph(
        f"<b>Primary Tagged Sources:</b> {make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/docs/existing-systems.md', 'docs/existing-systems.md')} | "
        f"YouTrack Task: {make_link('https://bekzat-diploma-2027.youtrack.cloud/issue/PLP-18', 'PLP-18')}",
        styles['caption']
    ))
    story.append(HRFlowable(width='100%', thickness=0.8, color=colors.HexColor('#000000'), spaceBefore=2, spaceAfter=6))

    story.append(Paragraph("4.1 Comparative Systems and Evaluation Principles", styles['h2']))
    story.append(Paragraph(
        "To establish practical necessity, five relevant systems were evaluated across ten uniform criteria (C1 through C10, established in <code>docs/project-scope.md</code> §5) "
        "using official documentation, user manuals, and recorded empirical observations (October 2026): Focusmate, Tandem, Brainly, Discord (Study Servers), and Studypool.",
        styles['body']
    ))
    story.append(Paragraph(
        "<b>Epistemological Standard:</b> Claims are grounded in evidence. Features are marked <b>Yes</b> (fully verified available), <b>Partial</b> (limited or manual format), "
        "or <b>No</b> (verified absent). The project avoids unsubstantiated 'uniqueness' claims and instead addresses practical coordination gaps.",
        styles['body']
    ))

    story.append(Paragraph("4.2 Uniform Evaluation Matrix (Criteria C1 through C10)", styles['h2']))

    sys_data = [
        ["C1: Community Structure", "No (Global pool)", "Partial (Language)", "Yes (Subject boards)", "Yes (Channels / Roles)", "Yes (Subject categories)", "<b>Yes (FR-03)</b>"],
        ["C2: Structured Listings", "Partial (Slot + note)", "No (Bio profile only)", "No (Q&A post only)", "Partial (Unstructured post)", "Yes (Homework request)", "<b>Yes (FR-06)</b>"],
        ["C3: Multi-Attribute Matching", "No (Time-only match)", "Partial (Language swap)", "No (Async Q&A)", "No (Manual browsing)", "No (Commercial bidding)", "<b>Yes (0.40<i>T</i> + 0.35<i>G</i> + 0.25<i>L</i>)</b>"],
        ["C4: Match Explainability", "No (Opaque slot assign)", "No (Algorithmic feed)", "No (Not applicable)", "No (No algorithm)", "No (Ranked by bid price)", "<b>Yes (Score: X/100, FR-07)</b>"],
        ["C5: Knowledge Level Handling", "No (Skill-agnostic)", "Partial (Self-reported)", "No (Points / ranks)", "No (Informal roles)", "Partial (School grade)", "<b>Yes (FR-02 / FR-06)</b>"],
        ["C6: Availability Gating", "Yes (Strict calendar)", "No (Async chat)", "No (Async)", "No (Manual coordination)", "No (Deadline bidding)", "<b>Yes (Half-Open Intervals)</b>"],
        ["C7: Accounted Active Time", "Yes (25/50/75m sessions)", "No (Untracked calls)", "No (Async)", "Partial (Voice timer)", "No (Untracked async)", "<b>Yes (10,800s Daily Cap)</b>"],
        ["C8: Mutual Outcome Co-Approval", "Partial (Verbal wrap-up)", "No (No outcome tool)", "No (Best answer only)", "No (No outcome tool)", "No (Unilateral complete)", "<b>Yes (Version-Safe, FR-12)</b>"],
        ["C9: Default Privacy and Safety", "Partial (Public profile)", "Partial (Public bio)", "No (Public Q&A)", "Partial (Server roles)", "No (Public tutor bio)", "<b>Yes (Default-Private, FR-15)</b>"],
        ["C10: Non-Commercial Reciprocity", "Partial (Freemium: 3/wk)", "Partial (Freemium Pro)", "Partial (Subscription)", "Yes (Free platform)", "No (Bidding / payments)", "<b>Yes (V1 Scope: DEC-001)</b>"]
    ]
    t_sys = create_table(["Criterion", "Focusmate", "Tandem", "Brainly", "Discord", "Studypool", "Proposed Platform"], sys_data, [80, 64, 64, 64, 64, 64, 68], styles)
    story.append(t_sys)
    story.append(Spacer(1, 6))

    story.append(Paragraph("4.3 Practical Engineering Opportunity", styles['h2']))
    story.append(Paragraph(
        "The comparison demonstrates that self-directed learners currently face a frustrating fragmentation: "
        "they must either coordinate manually on unstructured chat platforms (Discord) with high friction and no scheduling enforcement, "
        "use rigid subject-blind accountability tools (Focusmate) with no topic alignment, or resort to commercial homework outsourcing platforms (Brainly, Studypool). "
        "The proposed platform unifies <b>structured subject channels</b> and <b>explainable multi-attribute compatibility</b> with <b>accounted synchronous study time</b>.",
        styles['body']
    ))

    # =========================================================================
    # SECTION 5: TECHNOLOGY COMPARISON
    # =========================================================================
    story.append(PageBreak())
    story.append(PageRecorder('sec5', registry))
    story.append(Paragraph("5. Technology Comparison", styles['h1']))
    story.append(Paragraph(
        f"<b>Primary Tagged Sources:</b> {make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/docs/technology-comparison.md', 'docs/technology-comparison.md')} | "
        f"YouTrack Task: {make_link('https://bekzat-diploma-2027.youtrack.cloud/issue/PLP-13', 'PLP-13')}",
        styles['caption']
    ))
    story.append(HRFlowable(width='100%', thickness=0.8, color=colors.HexColor('#000000'), spaceBefore=2, spaceAfter=6))

    story.append(Paragraph("5.1 Technical Roadmap: Prototype vs. Working-V1 Production", styles['h2']))
    story.append(Paragraph(
        "To prevent technical conflation, the project establishes a clear architectural separation:",
        styles['body']
    ))
    story.append(Paragraph("&bull; <b>Milestone Demonstration Prototype (Batch 4, Delivered and Verified):</b> Client-side single page simulation implemented in universal JavaScript (UMD module), CSS3, and HTML5. Evaluates UX flow, state invariants, and canonical test fixtures in-memory without database dependencies.", styles['bullet']))
    story.append(Paragraph("&bull; <b>Proposed Working-V1 Production Architecture (Specified):</b> Modular Monolith in Node.js/Express (TypeScript), PostgreSQL 16 relational database with row-level locking, native WebSockets (<code>ws</code>), and React 18/19 SPA.", styles['bullet']))

    story.append(Paragraph("5.2 Evaluation of Four Key Architectural Decisions (Working-V1)", styles['h2']))

    tech_data = [
        ["Decision 1: Frontend Client", "<b>React 18/19 + TS (Selected)</b><br/>Vue 3 + TS<br/>SSR Templates (EJS/Pug)", "Vite build pipeline, component modularity, virtual DOM diffing for chat appending, and TypeScript interface sharing.", "React provides declarative component lifecycle required for concurrent HUD timers, chat streams, and optimistic 409 outcome locking."],
        ["Decision 2: Backend Runtime", "<b>Node.js + Express TS (Selected)</b><br/>Python 3 + Django 5 / DRF<br/>Node.js + NestJS 10 TS", "Language unification across stack; lightweight un-opinionated pipeline; native co-hosted WebSocket server without Redis.", "Enforces the Shared Lock Protocol (Invariant #3) with explicit SQL transaction control without ORM abstraction hiding lock timing."],
        ["Decision 3: Persistence Engine", "<b>PostgreSQL 16 (Selected)</b><br/>SQLite 3 (WAL Mode)<br/>MongoDB 7.0 (Document)", "ACID row-level locking (<code>SELECT FOR UPDATE</code>); <code>TEXT[]</code> arrays with GIN indexing for tag overlap; native interval arithmetic.", "PostgreSQL guarantees atomic response acceptance (FR-09, NFR-02) and midnight ledger partitioning (`UNIQUE(session_id, user_id, utc_date)`)."],
        ["Decision 4: Real-Time Protocol", "<b>Native WebSockets ws (Selected)</b><br/>Socket.IO Framework<br/>HTTP Long Polling", "RFC 6455 standard protocol with minimal frame overhead (2 to 10 bytes) and no mandatory external message broker for single-instance deployments.", "Provides direct bidirectional text messaging for active sessions (FR-10) without Socket.IO framework dependencies or HTTP polling overhead."]
    ]
    t_tech = create_table(["Technical Decision", "Evaluated Alternatives", "Evaluation Criteria and Trade-offs", "Selection Rationale and Project Alignment"], tech_data, [85, 95, 144, 144], styles)
    story.append(t_tech)

    # =========================================================================
    # SECTION 6: REQUIREMENTS SPECIFICATION
    # =========================================================================
    story.append(PageBreak())
    story.append(PageRecorder('sec6', registry))
    story.append(Paragraph("6. Requirements Specification", styles['h1']))
    story.append(Paragraph(
        f"<b>Primary Tagged Sources:</b> {make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/docs/requirements-spec.md', 'docs/requirements-spec.md')} | "
        f"{make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/docs/access-matrix.md', 'docs/access-matrix.md')} | "
        f"{make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/docs/session-lifecycle.md', 'docs/session-lifecycle.md')}",
        styles['caption']
    ))
    story.append(HRFlowable(width='100%', thickness=0.8, color=colors.HexColor('#000000'), spaceBefore=2, spaceAfter=6))

    story.append(Paragraph("6.1 Requirements Scope and Traceability", styles['h2']))
    story.append(Paragraph(
        "The specification catalog details <b>19 Functional Requirements (FR-01 through FR-19)</b> and <b>7 Non-Functional Requirements (NFR-01 through NFR-07)</b> "
        "strictly reconciled with <code>docs/requirements-spec.md</code>:",
        styles['body']
    ))

    req_data = [
        ["FR-01..04", "Identity, Preferences & Communities", "User profiles, topic preferences (<i>T</i>), community/channel hierarchy, and membership gating before listing discovery.", "P0 (Pre-Defense 1)"],
        ["FR-05..09", "Listings, Matching & Acceptance", "Structured listings (dates, duration 15 to 180m, language, level), compatibility score (<i>S</i> = 0.40<i>T</i> + 0.35<i>G</i> + 0.25<i>L</i>), atomic partner acceptance.", "P0 (Pre-Defense 1)"],
        ["FR-10..13", "Sessions, Time & Outcomes", "Real-time synchronous chat, 180-minute daily allowance accounting, version-safe outcome co-confirmation, discrete 1 to 5 star reviews.", "P0 (Pre-Defense 1)"],
        ["FR-14..17", "History, Privacy & Presence", "Profile history, default-private partner visibility, active session blocking termination, presence tracking with 60s grace buffer.", "P0 / P1"],
        ["FR-18..19", "Admin Moderation & Channels", "Moderator channel creation, listing removal, user suspension for code-of-conduct violations.", "P1 (Milestone 2)"],
        ["NFR-01", "Authorization & Data Privacy", "Security: RBAC and ReBAC enforcing owner privacy on history, private notes, and chat transcripts.", "P0 (Pre-Defense 1)"],
        ["NFR-02", "Data Integrity & Concurrency", "Integrity: Shared Lock Protocol preventing double-booking race conditions and cross-listing collisions.", "P0 (Pre-Defense 1)"],
        ["NFR-03", "Responsive Viewport Support", "Usability: Responsive layout supporting mobile (360px) and desktop (1280px) viewports without horizontal scrolling.", "P0 (Pre-Defense 1)"],
        ["NFR-04", "Usability & Accessibility", "Accessibility: Full keyboard navigability (Tab, Shift+Tab, Enter, Space), visible focus rings, Axe/Lighthouse score &ge; 90.", "P0 (Pre-Defense 1)"],
        ["NFR-05", "Discovery Performance", "Performance: Listing discovery API response latency p95 under 1,000ms with 1,000 open listings and 10 concurrent clients.", "P1 (Working-V1)"],
        ["NFR-06", "Deployment Reproducibility", "DevOps: Deterministic local setup from a clean checkout using documented scripts and fictional seed data.", "P0 (Pre-Defense 1)"],
        ["NFR-07", "Security Hygiene & Cryptography", "Security: Zero committed secrets; robust cryptographic password hashing (Argon2id/bcrypt cost &ge; 12); server validation.", "P0 (Pre-Defense 1)"]
    ]
    t_req = create_table(["Requirement Group", "Functional Scope", "Key Technical Behaviors and Acceptance Criteria", "Priority"], req_data, [60, 105, 245, 58], styles, padding=(1.2, 2.5), custom_td=styles['td_req'])
    story.append(t_req)
    story.append(Spacer(1, 4))

    story.append(Paragraph("6.2 State Machine, Session Lifecycle and Accounting Rules", styles['h2']))
    story.append(Paragraph(
        "Study sessions strictly transition through three states: <code>scheduled &rarr; active &rarr; ended</code>. "
        "In accordance with Invariant #5, listing acceptance creates a session in <code>scheduled</code> state with duration 0s; "
        "the session activates only when the clock reaches the scheduled start and participants confirm check-in.",
        styles['body']
    ))
    story.append(Paragraph(
        "<b>Deterministic Accounting and Midnight Policy:</b><br/>"
        "&bull; <b>Fixed Scheduled End:</b> <code>scheduled_end = scheduled_start + duration</code>. Late participant starts do not extend the end boundary.<br/>"
        "&bull; <b>Across-Midnight Split (Fixture A-01):</b> Sessions traversing 00:00:00 UTC split accounting into daily ledgers. "
        "If Day 1 allowance exhausts at midnight, the session terminates immediately with reason <code>allowance_exhaustion</code>; Day 2 reset never revives an ended session.<br/>"
        "&bull; <b>Terminal Reason Priority:</b> (1) <code>blocked</code>, (2) <code>allowance_exhaustion</code>, (3) <code>scheduled_end</code>, (4) <code>connection_interruption</code>, (5) <code>manual_exit</code>.",
        styles['callout']
    ))

    story.append(Paragraph("6.3 Shared Lock Protocol for Concurrency (Invariant #3 and #4)", styles['h2']))
    story.append(Paragraph(
        "To prevent double-booking race conditions during simultaneous response acceptances (NFR-02), all transactional booking operations "
        "acquire row-level locks in strict global ascending order:<br/>"
        "<code>users (UUID ASC) &rarr; study_listings (ID ASC) &rarr; listing_responses (ID ASC) &rarr; study_sessions (ID ASC) &rarr; session_outcomes (ID ASC)</code>.<br/>"
        "Acquiring locks on both participants upfront guarantees that competing listings are rejected atomically without deadlock.",
        styles['body']
    ))

    # =========================================================================
    # SECTION 7: ARCHITECTURE AND DIAGRAMS
    # =========================================================================
    story.append(PageBreak())
    story.append(PageRecorder('sec7', registry))
    story.append(Paragraph("7. Architecture and Diagrams", styles['h1']))
    story.append(Paragraph(
        f"<b>Primary Tagged Sources:</b> {make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/docs/architecture.md', 'docs/architecture.md')} | "
        f"{make_link('https://github.com/belozov/peer-learning-platform/tree/prob-period-1/diagrams/src', 'diagrams/src/')} | "
        f"{make_link('https://github.com/belozov/peer-learning-platform/tree/prob-period-1/diagrams/exports', 'diagrams/exports/')}",
        styles['caption']
    ))
    story.append(HRFlowable(width='100%', thickness=0.8, color=colors.HexColor('#000000'), spaceBefore=2, spaceAfter=6))

    story.append(Paragraph("7.1 System Context Diagram", styles['h2']))
    story.append(Paragraph(
        "The System Context Diagram delineates system boundaries, external browser clients, and explicit architectural exclusions. "
        "The platform operates without third-party video call dependencies or commercial payment processors.",
        styles['body']
    ))

    img_context = get_scaled_image("diagrams/exports/fig_system_context.png", max_w=440, max_h=260)
    if img_context:
        story.append(img_context)
        story.append(Paragraph(
            f"<b>Figure 1: System Context Diagram</b> (Source: {make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/diagrams/src/system-context.mmd', 'system-context.mmd')} | "
            f"SVG: {make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/diagrams/exports/system-context.svg', 'system-context.svg')})",
            styles['caption']
        ))
    story.append(Spacer(1, 6))

    story.append(Paragraph("7.2 Use Case Diagram (UML Semantics)", styles['h2']))
    story.append(Paragraph(
        "The Use Case Diagram formalizes interactions for Visitor, Registered Learner, Listing Author, Listing Respondent, and Platform Administrator. "
        "Channel membership is modeled as a strict precondition (<code>«precondition»</code>) before listing creation and discovery. "
        "Session check-in and outcome confirmation are decoupled into distinct collaborative actions.",
        styles['body']
    ))

    img_uc = get_scaled_image("diagrams/exports/fig_use_case.png", max_w=450, max_h=270)
    if img_uc:
        story.append(img_uc)
        story.append(Paragraph(
            f"<b>Figure 2: Use Case Diagram with UML Semantics</b> (Source: {make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/diagrams/src/use-case.mmd', 'use-case.mmd')} | "
            f"SVG: {make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/diagrams/exports/use-case.svg', 'use-case.svg')})",
            styles['caption']
        ))
    story.append(Spacer(1, 6))

    story.append(Paragraph("7.3 Component Architecture Diagram (Proposed Working-V1)", styles['h2']))
    story.append(Paragraph(
        "Labelled <i>Proposed Working-V1 Architecture</i>, the Component Diagram details the internal module structure: "
        "React SPA client layer, API Gateway co-hosting REST endpoints and native WebSocket server (<code>ws</code>), "
        "five core domain modules, and PostgreSQL 16 persistence repositories.",
        styles['body']
    ))

    img_comp = get_scaled_image("diagrams/exports/fig_component.png", max_w=330, max_h=290)
    if img_comp:
        story.append(img_comp)
        story.append(Paragraph(
            f"<b>Figure 3: Proposed Working-V1 Component Architecture</b> (Source: {make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/diagrams/src/component.mmd', 'component.mmd')} | "
            f"SVG: {make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/diagrams/exports/component.svg', 'component.svg')})",
            styles['caption']
        ))
    story.append(Spacer(1, 6))

    story.append(Paragraph("7.4 Relational Data Model Specification (18 Tables)", styles['h2']))
    story.append(Paragraph(
        f"The relational data model specification ({make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/docs/data-model.md', 'docs/data-model.md')}) "
        "formalizes **18 relational tables** organized across four core domain boundaries:<br/>"
        "1. <b>Identity, Preferences and Availability (3 tables):</b> <code>users</code>, <code>learning_preferences</code>, <code>availability_slots</code>.<br/>"
        "2. <b>Communities, Channels and Posts (5 tables):</b> <code>communities</code>, <code>channels</code>, <code>channel_memberships</code>, <code>posts</code>, <code>post_acknowledgements</code>.<br/>"
        "3. <b>Study Listings, Responses and Sessions (4 tables):</b> <code>study_listings</code>, <code>listing_responses</code>, <code>study_sessions</code>, <code>session_messages</code>.<br/>"
        "4. <b>Accounting, Outcomes, Reputation and Moderation (6 tables):</b> <code>usage_ledgers</code>, <code>session_outcomes</code>, <code>peer_reviews</code>, <code>friendships</code>, <code>user_blocks</code>, <code>moderation_reports</code>.<br/>"
        "Relational integrity enforces composite constraints such as <code>UNIQUE(session_id, user_id, utc_date)</code> to guarantee accurate midnight accounting.",
        styles['body']
    ))

    # =========================================================================
    # SECTION 8: UX / PROTOTYPE
    # =========================================================================
    story.append(PageBreak())
    story.append(PageRecorder('sec8', registry))
    story.append(Paragraph("8. UX / Prototype", styles['h1']))
    story.append(Paragraph(
        f"<b>Primary Tagged Sources:</b> {make_link('https://github.com/belozov/peer-learning-platform/tree/prob-period-1/prototype', 'prototype/')} | "
        f"{make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/prototype/app.js', 'prototype/app.js')} | "
        f"{make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/prototype/test-prototype.js', 'prototype/test-prototype.js')}",
        styles['caption']
    ))
    story.append(HRFlowable(width='100%', thickness=0.8, color=colors.HexColor('#000000'), spaceBefore=2, spaceAfter=6))

    story.append(Paragraph("8.1 Prototype Architecture and Scope", styles['h2']))
    story.append(Paragraph(
        "The milestone demonstration prototype is a self-contained, client-side web application built in HTML5, CSS3, and modern JavaScript. "
        "It features an in-memory transactional store, deterministic demo clock, and an automated reconciler that evaluates selected client-side simulation scenarios. "
        "The presence of documented simulation boundaries does not claim full verification of distributed edge cases, such as concurrent multi-client presence "
        "or asynchronous late starts, which require the production Working-V1 backend.",
        styles['body']
    ))

    story.append(Paragraph("8.2 The 9-Step Demonstrated User Journey", styles['h2']))
    story.append(Paragraph("1. <b>Channel Membership Gating:</b> Navigating to a channel locks the feed until the user clicks <b>Join Channel</b>.", styles['bullet']))
    story.append(Paragraph("2. <b>Explainable Compatibility:</b> Listings render scores strictly as <code>Score: 80.0 / 100</code> (never a percentage sign '%').", styles['bullet']))
    story.append(Paragraph("3. <b>Chronological Fallback:</b> Switching to Eve (lacks saved topic preferences) automatically reverts sorting to chronological order (<code>created_at DESC, id ASC</code>) and updates the indicator.", styles['bullet']))
    story.append(Paragraph("4. <b>Strict Listing Validation:</b> Listing creation enforces future start time, positive duration (15 to 180m), language, and explicit author knowledge level.", styles['bullet']))
    story.append(Paragraph("5. <b>Scheduled Acceptance:</b> Alice accepts Bob's response; the session is created in <code>scheduled</code> state with duration 0s.", styles['bullet']))
    story.append(Paragraph("6. <b>Demo Clock Advance and Check-In:</b> Advancing the demo clock to the scheduled start enables participant check-in, transitioning state to <code>active</code>.", styles['bullet']))
    story.append(Paragraph("7. <b>Outsider Privacy Guards:</b> Switching to an outsider persona (Eve or Carol) renders an access restricted barrier, hiding chat messages and outcome controls.", styles['bullet']))
    story.append(Paragraph("8. <b>Deterministic Time Reconciler:</b> Interactive buttons execute canonical accounting fixtures (A-01 through A-06, S-01) with consistent HUD duration tracking.", styles['bullet']))
    story.append(Paragraph("9. <b>Version-Safe Outcomes:</b> Alice increments outcome text to v2. Bob attempting to confirm stale v1 receives a <code>409 OUTCOME_VERSION_CONFLICT</code> until reviewing v2.", styles['bullet']))

    story.append(Paragraph("8.3 Local Execution and Verification Commands", styles['h2']))
    story.append(Paragraph("The prototype can be executed and tested locally using standard commands:", styles['body']))
    exec_cmds = (
        "# Launch interactive web prototype (browser: http://localhost:3000)\n"
        "python -m http.server 3000 --directory prototype\n\n"
        "# Execute automated test suite (13 out of 13 tests pass)\n"
        "node prototype/test-prototype.js"
    )
    story.append(Paragraph(exec_cmds.replace('\n', '<br/>'), styles['code']))

    story.append(Paragraph("8.4 Prototype User Interface Views", styles['h2']))

    img_feed = get_scaled_image("diagrams/exports/fig_prototype_feed.png", max_w=440, max_h=230)
    if img_feed:
        story.append(img_feed)
        story.append(Paragraph("<b>Figure 4: Prototype View: Find a Partner Feed with Channel Membership Gating and Score: 80.0 / 100</b>", styles['caption']))
    story.append(Spacer(1, 4))

    img_sess = get_scaled_image("diagrams/exports/fig_prototype_session.png", max_w=440, max_h=230)
    if img_sess:
        story.append(img_sess)
        story.append(Paragraph("<b>Figure 5: Prototype View: Selected Study Session (sess-901) showing Simulated Chat Messages, Timer HUD, Mutually Confirmed Outcome (v1), Reviews, and Fixture Triggers</b>", styles['caption']))
    story.append(Spacer(1, 4))

    story.append(Paragraph("8.5 Automated Test Suite Verification and Explicit Simulation Limitations", styles['h2']))
    story.append(Paragraph(
        "The prototype includes an automated verification harness (<code>node prototype/test-prototype.js</code>) that executes the actual application "
        "controller directly in Node.js via its universal UMD export. All 13 test suites pass successfully on client-side state machine guards:<br/><br/>"
        "<b>Explicit Prototype Limitations and Simulation Boundaries:</b><br/>"
        "&bull; <b>Simulated Second-Participant Presence:</b> In the single-page prototype, participant presence is simulated via persona switching (Alice / Bob) rather than independent distributed WebSocket clients. True multi-user concurrency is scoped for Working-V1.<br/>"
        "&bull; <b>Late-Start Accounting and Live Clock Drift:</b> Evaluated in discrete deterministic demo clock steps; real-time asynchronous late-start synchronization across distributed clocks is a production Working-V1 requirement.<br/>"
        "&bull; <b>Midnight Ledger Persistence:</b> Across-midnight splits (A-01, A-02) and tie-breaking (A-04) are verified against in-memory JavaScript objects; live midnight rollover with concurrent multi-row transaction locking requires production PostgreSQL.",
        styles['body']
    ))

    test_output_text = (
        "> peer-learning-platform-prototype@1.0.0 test\n"
        "> node test-prototype.js\n\n"
        "[PASS] Test 1: Compatibility Formula Exactness & Format (Fixture M-01: 60.8 / 100)\n"
        "[PASS] Test 2: Invariant #10: Missing Preferences Suppress Scoring Without Invented Values\n"
        "[PASS] Test 3: Priority 1: Channel Membership Gating & Join/Leave Interactions\n"
        "[PASS] Test 4: Priority 1: Strict Listing Validation (Future Start, Positive Duration, Language)\n"
        "[PASS] Test 5: Invariant #8 & Fixture R-01: Response Row Reuse on Withdrawal (UNIQUE constraint)\n"
        "[PASS] Test 6: Priority 1 & Invariant #5: Acceptance Creates Scheduled Session (Not Active)\n"
        "[PASS] Test 7: Priority 2: Outsider Persona Cannot Interfere with Private Session\n"
        "[PASS] Test 8: Canonical Fixture A-01: Exact-Midnight Exhaustion (900s Day 1, None on Day 2)\n"
        "[PASS] Test 9: Canonical Fixtures A-02 & A-03: Across-Midnight Split (2,700s) & Midnight End\n"
        "[PASS] Test 10: Canonical Fixture A-04: End / Exhaustion Tie Priority Rule (allowance wins)\n"
        "[PASS] Test 11: Canonical Fixtures A-06 & S-01: 31-Second Session & Review Eligibility Gate\n"
        "[PASS] Test 12: Invariant #17 & Fixtures O-01..O-03: Version-Safe Collaborative Outcomes (409 Conflict)\n"
        "[PASS] Test 13: Invariants #18 & #19: Exact 5 Terminal Reasons & Active Session Blocking Guard\n\n"
        "TEST SUITE RESULTS: 13/13 TESTS PASSED (100%)\n"
        "Verified: Client-side interactions, canonical fixtures, and state machine guards (In-memory simulation)."
    )
    story.append(Paragraph(test_output_text.replace('\n', '<br/>'), styles['code']))

    # =========================================================================
    # SECTION 9: VERIFICATION AND EVALUATION PLAN
    # =========================================================================
    story.append(PageBreak())
    story.append(PageRecorder('sec9', registry))
    story.append(Paragraph("9. Verification and Evaluation Plan", styles['h1']))
    story.append(Paragraph(
        f"<b>Primary Tagged Sources:</b> {make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/docs/evaluation-plan.md', 'docs/evaluation-plan.md')} | "
        f"YouTrack Task: {make_link('https://bekzat-diploma-2027.youtrack.cloud/issue/PLP-19', 'PLP-19')}",
        styles['caption']
    ))
    story.append(HRFlowable(width='100%', thickness=0.8, color=colors.HexColor('#000000'), spaceBefore=2, spaceAfter=6))

    story.append(Paragraph("9.1 Research Questions and Hypotheses", styles['h2']))
    story.append(Paragraph(
        "The standalone evaluation protocol investigates three specific research questions grounded in the literature and requirements:",
        styles['body']
    ))
    story.append(Paragraph("<b>RQ1 (Discovery Efficiency and Selection Validity):</b> <i>Does multi-attribute compatibility ranking improve partner selection validity and reduce time-to-selection compared to strict chronological ordering across an identical candidate pool?</i><br/>"
                           "&bull; <b><i>H</i><sub>1A</sub> (Selection Validity):</b> Participants using the Compatibility Ranked feed will select a listing with significantly higher objective attribute alignment than participants using the Chronological feed (<i>p</i> &lt; 0.05).<br/>"
                           "&bull; <b><i>H</i><sub>1B</sub> (Time to Selection):</b> Participants using the Compatibility Ranked feed will exhibit a lower mean time-to-selection (<i>T</i><sub>select</sub>, in seconds) compared to the Chronological feed.", styles['body']))
    story.append(Paragraph("<b>RQ2 (Algorithmic Transparency and Comprehension):</b> <i>Can learners accurately interpret the composite compatibility score and understand its individual attribute contributions (0.40<i>T</i> + 0.35<i>G</i> + 0.25<i>L</i>)?</i><br/>"
                           "&bull; <b><i>H</i><sub>2</sub> (Comprehension Benchmark):</b> At least 80% of participants will correctly identify the primary contributing factor to a match score and understand the chronological fallback mechanism on an objective 3-item comprehension test.", styles['body']))
    story.append(Paragraph("<b>RQ3 (System Usability and Cognitive Workload):</b> <i>How do adult learners evaluate the overall usability and cognitive workload of the complete peer learning journey?</i><br/>"
                           "&bull; <b><i>H</i><sub>3</sub> (System Usability):</b> The platform will achieve a mean System Usability Scale (SUS) score exceeding the established industry benchmark of 68.0.", styles['body']))

    story.append(Paragraph("9.2 Methodological Controls and Within-Subjects Design", styles['h2']))
    story.append(Paragraph(
        "To isolate the effect of compatibility scoring from extraneous variables, the experiment utilizes a <b>within-subjects counterbalanced design</b> "
        "(Condition A: Chronological vs. Condition B: Compatibility Ranked). Participants evaluate two distinct task scenarios in randomized order (A &rarr; B vs. B &rarr; A).",
        styles['body']
    ))
    story.append(Paragraph(
        "<b>Invariant #11 (Strictly Identical Filtering):</b> Both conditions apply <b>identical hard eligibility filters</b> (channel membership, date interval overlap, language, absence of blocks). "
        "The candidate pool is identical; only the ordering permutation differs.",
        styles['callout']
    ))

    story.append(Paragraph("9.3 Target Population and Proposed Sample Size", styles['h2']))
    story.append(Paragraph(
        "&bull; <b>Target Cohort:</b> Adult university students (&ge; 18 years) enrolled in software engineering and technical degree programmes.<br/>"
        "&bull; <b>Proposed Sample Size:</b> <i>N</i> = 10 to 20 adult volunteers. Statistically adequate for counterbalanced within-subjects usability testing (Saksono et al., 2023).<br/>"
        "&bull; <b>Designation:</b> <b>PROPOSED EVALUATION PROTOCOL.</b> In accordance with academic honesty, the protocol is fully drafted; execution will occur in Sprint 3.",
        styles['body']
    ))

    # =========================================================================
    # SECTION 10: PROJECT MANAGEMENT, RISKS & BACKLOG
    # =========================================================================
    story.append(PageBreak())
    story.append(PageRecorder('sec10', registry))
    story.append(Paragraph("10. Project Management, Risks & Backlog", styles['h1']))
    story.append(Paragraph(
        f"<b>Primary Tagged Sources:</b> {make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/docs/youtrack-tasks.md', 'docs/youtrack-tasks.md')} | "
        f"{make_link('https://bekzat-diploma-2027.youtrack.cloud/projects/PLP', 'YouTrack Cloud Project PLP')}",
        styles['caption']
    ))
    story.append(HRFlowable(width='100%', thickness=0.8, color=colors.HexColor('#000000'), spaceBefore=2, spaceAfter=6))

    story.append(Paragraph("10.1 Work Breakdown Structure and YouTrack Cloud Integration", styles['h2']))
    story.append(Paragraph(
        "The project is managed through JetBrains YouTrack Cloud at "
        f"{make_link('https://bekzat-diploma-2027.youtrack.cloud/projects/PLP', 'bekzat-diploma-2027.youtrack.cloud/projects/PLP')} (Project Key: <code>PLP</code>). "
        "All 22 milestone tasks (PLP-1 through PLP-22) are created, assigned to <b>Zhumirov Bekzat</b>, populated with planned deadlines, and linked to repository deliverables:",
        styles['body']
    ))

    yt_summary_data = [
        ["Batch 1 (PLP-1..4)", "Scope, Governance and Research Protocol", "2026-10-18", "4 tasks", "All 4 Completed", "Done (100%)"],
        ["Batch 2 (PLP-5..8)", "Detailed Requirements Specification", "2026-10-19", "4 tasks", "All 4 Completed (Revised)", "Done (100%)"],
        ["Batch 3 (PLP-9..13)", "Architecture and Technology Comparison", "2026-10-20", "5 tasks", "All 5 Completed (Revised)", "Done (100%)"],
        ["Batch 4 (PLP-14..15)", "Demonstration Prototype and Exceptions", "2026-10-21 / 22", "2 tasks", "All 2 Completed", "Done (100%)"],
        ["Batch 5 (PLP-16..19)", "Literature, Systems and Evaluation Plan", "2026-10-20 / 22", "4 tasks", "PLP-17..19 Done; PLP-16 Pending", "3 Done, 1 In Progress"],
        ["Batch 6 (PLP-20..22)", "Review Package, Tagging and Feedback", "2026-10-20 / 23", "3 tasks", "PLP-20/22 Done; PLP-21 Pending", "2 Done, 1 To do"]
    ]
    t_yt = create_table(["Batch and Task Range", "Milestone Focus", "Planned Due Date", "Tasks Count", "Delivery State in prob-period-1", "YouTrack State"], yt_summary_data, [85, 120, 68, 50, 95, 50], styles)
    story.append(t_yt)
    story.append(Spacer(1, 6))

    story.append(Paragraph("10.2 Project Risk Register", styles['h2']))

    risk_data = [
        ["RSK-01", "Supervisor Feedback Delay: Formal review comments delayed beyond target checkpoint.", "Schedule", "High", "Medium", "Submit self-contained review package on 20 Oct; proceed with prototype enhancements."],
        ["RSK-02", "Participant Recruitment Friction: Difficulty scheduling adult interviews before milestone.", "Research", "Medium", "Medium", "Utilize university peer networks; prepare standardized async questionnaire as contingency."],
        ["RSK-03", "Institutional Deadline Discrepancy: Committee requires review earlier than 24 Oct.", "Governance", "High", "Low", "Enforce 20 Oct operational freeze; all 11 compliance artifacts review-ready."],
        ["RSK-04", "Underage Ethics Non-Compliance: Accidental recruitment of secondary students.", "Ethics", "High", "Low", "Strict adult-only safeguard (&ge; 18) for all preliminary interviews and testing."]
    ]
    t_risk = create_table(["Risk ID", "Risk Description and Threat", "Category", "Impact", "Likelihood", "Mitigation Strategy"], risk_data, [45, 140, 55, 40, 40, 148], styles)
    story.append(t_risk)
    story.append(Spacer(1, 6))

    story.append(Paragraph("10.3 Git Repository Governance and Synchronized Deliverables", styles['h2']))
    story.append(Paragraph(
        "&bull; <b>Remote Repository:</b> " + make_link("https://github.com/belozov/peer-learning-platform") + "<br/>"
        "&bull; <b>Official University Submission Tag:</b> " + make_link("https://github.com/belozov/peer-learning-platform/tree/prob-period-1", "prob-period-1") + " (points to commit <code>b22f31b</code>).<br/>"
        "&bull; <b>Active Review Pull Request:</b> " + make_link("https://github.com/belozov/peer-learning-platform/pull/2", "PR #2 (PLP-16-research-literature-and-evaluation)") + " merged and tagged.<br/>"
        "&bull; <b>Zero Credentials Committed:</b> Scanned working tree and history confirm zero committed secrets, tokens, or private credentials.",
        styles['body']
    ))

    # =========================================================================
    # SECTION 11: SUPERVISOR FEEDBACK
    # =========================================================================
    story.append(PageBreak())
    story.append(PageRecorder('sec11', registry))
    story.append(Paragraph("11. Supervisor Feedback", styles['h1']))
    story.append(Paragraph(
        f"<b>Primary Tagged Sources:</b> {make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/docs/supervisor-log.md', 'docs/supervisor-log.md')} | "
        f"{make_link('https://github.com/belozov/peer-learning-platform/blob/prob-period-1/docs/supervisor-review-package.md', 'docs/supervisor-review-package.md')} | "
        f"YouTrack Task: {make_link('https://bekzat-diploma-2027.youtrack.cloud/issue/PLP-21', 'PLP-21')}",
        styles['caption']
    ))
    story.append(HRFlowable(width='100%', thickness=0.8, color=colors.HexColor('#000000'), spaceBefore=2, spaceAfter=6))

    story.append(Paragraph("11.1 Supervisor Review Governance and Audit Rule", styles['h2']))
    story.append(Paragraph(
        "In strict accordance with academic integrity guidelines, <b>no supervisor approval or fabricated review comments may be recorded prior to "
        "genuine evaluation by Academic Supervisor Aigerim Kydyrbekova</b>. Once feedback is received, comments, requested modifications, and "
        "agreed action items will be entered verbatim into the traceability register (YouTrack task PLP-21).",
        styles['warning']
    ))

    story.append(Paragraph("11.2 Key Architectural Decisions Formulated for Supervisor Alignment", styles['h2']))
    story.append(Paragraph(
        "The student specifically requests review and guidance on three core architectural decision records (<code>docs/project-decisions.md</code>):",
        styles['body']
    ))
    story.append(Paragraph("1. <b>Approval of Proposed Design Rules:</b> Multi-attribute compatibility weights (0.40<i>T</i> + 0.35<i>G</i> + 0.25<i>L</i>), UTC daily reset (00:00:00 UTC), 60-second disconnection grace timer, 300-second review threshold, and mutual outcome confirmation requirement. <i>Review Question: Does the supervisor approve these rules as the working baseline for V1?</i>", styles['bullet']))
    story.append(Paragraph("2. <b>Accounted Time Framing (Invariant #12):</b> Platform time accounting tracks accounted active participation duration under mutual presence, without claiming to verify internal cognitive attention or guarantee course grades. <i>Review Question: Is this phrasing acceptable to the committee?</i>", styles['bullet']))
    story.append(Paragraph("3. <b>Underage Ethics Safeguard:</b> Restriction of preliminary fieldwork and prototype testing to adult participants (&ge; 18) pending institutional ethics clearance. <i>Review Question: Does this safeguard satisfy departmental research ethics guidelines?</i>", styles['bullet']))

    story.append(Paragraph("11.3 Action Item Log and Tracking Register", styles['h2']))

    rev_data = [
        ["REV-01", "Matching Weights and Fallback", "[Awaiting supervisor review comments]", "High", "To be derived post-review", "PLP-21", "Pending Review"],
        ["REV-02", "Session Time Accounting and UTC", "[Awaiting supervisor review comments]", "High", "To be derived post-review", "PLP-21", "Pending Review"],
        ["REV-03", "Prototype Journey and Reconciler", "[Awaiting supervisor review comments]", "Medium", "To be derived post-review", "PLP-21", "Pending Review"],
        ["REV-04", "Evaluation Protocol (RQ1 through RQ3)", "[Awaiting supervisor review comments]", "Medium", "To be derived post-review", "PLP-21", "Pending Review"]
    ]
    t_rev = create_table(["Item ID", "Review Area", "Supervisor Comment / Finding", "Priority", "Required Student Action", "Task", "Status"], rev_data, [45, 105, 120, 45, 95, 30, 28], styles)
    story.append(t_rev)
    story.append(Spacer(1, 6))

    story.append(Paragraph("11.4 Operational Status: Prepared, Awaiting Submission (PLP-21)", styles['h2']))
    story.append(Paragraph(
        "<b>Verification Status: PENDING SUPERVISOR REVIEW (Tracked in YouTrack Task PLP-21).</b><br/>"
        "The review package was prepared for the 20 October 2026 milestone checkpoint and <b>currently awaits submission</b> to Academic Supervisor Aigerim Kydyrbekova. "
        "Formal feedback logging and resulting revisions will be recorded following the review session.",
        styles['callout']
    ))

    return story

def generate_pdf():
    output_path = os.path.abspath(os.path.join("submissions", "prob-period-1", "SE-2416_Zhumirov_ProbPeriod1.pdf"))
    os.makedirs(os.path.dirname(output_path), exist_ok=True)

    styles = create_styles()

    print("--- PASS 1: Recording Section Page Numbers ---")
    registry = {}
    dummy_toc = {f"sec{i}": 99 for i in range(1, 12)}
    story_pass1 = build_story(styles, dummy_toc, registry)

    doc1 = SimpleDocTemplate(
        "temp_pass1.pdf",
        pagesize=letter,
        leftMargin=72,
        rightMargin=72,
        topMargin=72,
        bottomMargin=72
    )
    doc1.build(story_pass1, canvasmaker=NumberedCanvas)

    print("Pass 1 recorded pages:", registry)
    if os.path.exists("temp_pass1.pdf"):
        os.remove("temp_pass1.pdf")

    print("\n--- PASS 2: Building Final Document with Exact TOC ---")
    final_registry = {}
    story_pass2 = build_story(styles, registry, final_registry)

    doc2 = SimpleDocTemplate(
        output_path,
        pagesize=letter,
        leftMargin=72,
        rightMargin=72,
        topMargin=72,
        bottomMargin=72
    )
    doc2.build(story_pass2, canvasmaker=NumberedCanvas)

    file_size_mb = os.path.getsize(output_path) / (1024 * 1024)
    print(f"\nFinal PDF Generated successfully: {output_path}")
    print(f"File Size: {file_size_mb:.2f} MB (Limit: <= 100 MB)")
    print("Final Recorded Section Pages:")
    for k in sorted(final_registry.keys(), key=lambda x: int(x.replace('sec', ''))):
        print(f"  {k}: Page {final_registry[k]}")

if __name__ == "__main__":
    generate_pdf()
