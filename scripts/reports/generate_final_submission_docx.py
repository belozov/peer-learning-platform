"""
generate_final_submission_docx.py
Generates the canonical Word milestone report: SE-2416_Zhumirov_ProbPeriod1.docx
Strictly compliant with Item 9 of the university evaluation form, prob-period-1 deliverables,
and the clean print-style document formatting rules from clean-docx-style (Untitled_Document.md):
- Font: Times New Roman throughout (body, headings, tables, headers, footers).
- Body size: 12 pt. Headings: 12 pt bold (14 pt bold for title only).
- Text color: Black text only (#000000). No colored headings. No blue.
- Margins: 1 inch on all sides (72 pt). Page numbers centered in footer.
- Tables: Header row in bold, white background, Times New Roman, thin 0.5 pt borders, no colored fills.
- Writing: Zero em dashes or en dashes as punctuation (replaced with commas, colons, or parentheses).
- 100% English language throughout.
- Consolidates prototype commands, calibrated research claims, and real session screenshot.
"""

import os
import re
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import qn, nsdecls

BLACK = RGBColor(0, 0, 0)
FONT_NAME = 'Times New Roman'

def set_cell_margins(cell, top=100, bottom=100, left=150, right=150):
    """Set inner margins (padding) for a table cell in dxa (1 pt = 20 dxa)."""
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

def set_table_borders(table, color="888888", sz="4"):
    """Set thin 0.5pt borders for table per clean-docx-style."""
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'<w:top w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:left w:val="none"/>'
        f'<w:bottom w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:right w:val="none"/>'
        f'<w:insideH w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:insideV w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'</w:tblBorders>'
    )
    tblPr.append(borders)

def set_cell_shading(cell, color_hex="FFFFFF"):
    """Set white background for cell (no colored/shaded header rows)."""
    tcPr = cell._tc.get_or_add_tcPr()
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:val="clear" w:color="auto" w:fill="{color_hex}"/>')
    tcPr.append(shd)

def add_hyperlink(paragraph, url, text):
    """Add a clickable hyperlink with black text and underline."""
    part = paragraph.part
    r_id = part.relate_to(url, docx.opc.constants.RELATIONSHIP_TYPE.HYPERLINK, is_external=True)

    hyperlink = parse_xml(
        f'<w:hyperlink {nsdecls("w")} r:id="{r_id}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        f'<w:r>'
        f'<w:rPr>'
        f'<w:rFonts w:ascii="{FONT_NAME}" w:hAnsi="{FONT_NAME}" w:cs="{FONT_NAME}"/>'
        f'<w:color w:val="000000"/>'
        f'<w:u w:val="single"/>'
        f'</w:rPr>'
        f'<w:t>{text}</w:t>'
        f'</w:r>'
        f'</w:hyperlink>'
    )
    paragraph._p.append(hyperlink)

def add_page_number_to_footer(section):
    """Add centered page number to section footer."""
    footer = section.footer
    p = footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)

    # Add page field
    run = p.add_run("Page ")
    run.font.name = FONT_NAME
    run.font.size = Pt(10)
    run.font.color.rgb = BLACK

    fld1 = parse_xml(f'<w:fldSimple {nsdecls("w")} w:instr="PAGE"/>')
    p._p.append(fld1)

    run2 = p.add_run(" of ")
    run2.font.name = FONT_NAME
    run2.font.size = Pt(10)
    run2.font.color.rgb = BLACK

    fld2 = parse_xml(f'<w:fldSimple {nsdecls("w")} w:instr="NUMPAGES"/>')
    p._p.append(fld2)

def create_document():
    doc = docx.Document()

    # Configure 1-inch margins on all sides
    section = doc.sections[0]
    section.top_margin = Inches(1)
    section.bottom_margin = Inches(1)
    section.left_margin = Inches(1)
    section.right_margin = Inches(1)

    # Default style settings
    normal_style = doc.styles['Normal']
    normal_style.font.name = FONT_NAME
    normal_style.font.size = Pt(12)
    normal_style.font.color.rgb = BLACK
    normal_style.paragraph_format.line_spacing = 1.15
    normal_style.paragraph_format.space_after = Pt(6)
    normal_style.paragraph_format.space_before = Pt(0)

    add_page_number_to_footer(section)

    # Helper functions for adding content
    def add_title(text):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(12)
        p.paragraph_format.space_after = Pt(6)
        run = p.add_run(text)
        run.bold = True
        run.font.name = FONT_NAME
        run.font.size = Pt(14)
        run.font.color.rgb = BLACK
        return p

    def add_subtitle(text):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(12)
        run = p.add_run(text)
        run.font.name = FONT_NAME
        run.font.size = Pt(12)
        run.font.color.rgb = BLACK
        return p

    def add_h1(text):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(12)
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.keep_with_next = True
        run = p.add_run(text)
        run.bold = True
        run.font.name = FONT_NAME
        run.font.size = Pt(12)
        run.font.color.rgb = BLACK
        return p

    def add_h2(text):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(8)
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.keep_with_next = True
        run = p.add_run(text)
        run.bold = True
        run.font.name = FONT_NAME
        run.font.size = Pt(12)
        run.font.color.rgb = BLACK
        return p

    def add_p(text, bold_prefix=None, italic=False):
        p = doc.add_paragraph()
        p.paragraph_format.line_spacing = 1.15
        p.paragraph_format.space_after = Pt(6)
        if bold_prefix:
            r_pre = p.add_run(bold_prefix)
            r_pre.bold = True
            r_pre.font.name = FONT_NAME
            r_pre.font.size = Pt(12)
            r_pre.font.color.rgb = BLACK
        run = p.add_run(text)
        run.font.name = FONT_NAME
        run.font.size = Pt(12)
        run.font.italic = italic
        run.font.color.rgb = BLACK
        return p

    def add_bullet(text, bold_prefix=None):
        p = doc.add_paragraph(style='List Bullet')
        p.paragraph_format.line_spacing = 1.15
        p.paragraph_format.space_after = Pt(3)
        if bold_prefix:
            r_pre = p.add_run(bold_prefix)
            r_pre.bold = True
            r_pre.font.name = FONT_NAME
            r_pre.font.size = Pt(12)
            r_pre.font.color.rgb = BLACK
        run = p.add_run(text)
        run.font.name = FONT_NAME
        run.font.size = Pt(12)
        run.font.color.rgb = BLACK
        return p

    def add_caption(text):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(3)
        p.paragraph_format.space_after = Pt(8)
        p.paragraph_format.keep_with_next = True
        run = p.add_run(text)
        run.bold = True
        run.font.name = FONT_NAME
        run.font.size = Pt(10)
        run.font.color.rgb = BLACK
        return p

    def add_code(text):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(3)
        p.paragraph_format.space_after = Pt(6)
        p.paragraph_format.line_spacing = 1.05
        run = p.add_run(text)
        run.font.name = 'Courier New'
        run.font.size = Pt(9.5)
        run.font.color.rgb = BLACK
        return p

    def add_doc_table(headers, data_rows, col_widths_in=None, font_size=10):
        table = doc.add_table(rows=len(data_rows) + 1, cols=len(headers))
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        set_table_borders(table)

        # Header row
        hdr_cells = table.rows[0].cells
        for idx, h in enumerate(headers):
            cell = hdr_cells[idx]
            cell.text = ""
            set_cell_margins(cell, top=80, bottom=80, left=100, right=100)
            set_cell_shading(cell, "FFFFFF")
            p = cell.paragraphs[0]
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.05
            run = p.add_run(h)
            run.bold = True
            run.font.name = FONT_NAME
            run.font.size = Pt(font_size)
            run.font.color.rgb = BLACK

        # Data rows
        for r_idx, row in enumerate(data_rows):
            row_cells = table.rows[r_idx + 1].cells
            for c_idx, val in enumerate(row):
                cell = row_cells[c_idx]
                cell.text = ""
                set_cell_margins(cell, top=60, bottom=60, left=100, right=100)
                set_cell_shading(cell, "FFFFFF")
                p = cell.paragraphs[0]
                p.paragraph_format.space_before = Pt(0)
                p.paragraph_format.space_after = Pt(0)
                p.paragraph_format.line_spacing = 1.05
                run = p.add_run(str(val))
                run.font.name = FONT_NAME
                run.font.size = Pt(font_size)
                run.font.color.rgb = BLACK

        if col_widths_in:
            for i, col in enumerate(table.columns):
                w = col_widths_in[i]
                for cell in col.cells:
                    cell.width = Inches(w)

        doc.add_paragraph().paragraph_format.space_after = Pt(6)
        return table

    # =========================================================================
    # COVER PAGE
    # =========================================================================
    add_subtitle("ASTANA IT UNIVERSITY, DIPLOMA PROJECT MILESTONE")
    add_title("Development of a Compatibility-Based Peer Learning Platform")
    add_subtitle("Item 9 Deliverable: Comprehensive Milestone Report (Pre-Defense 1 / Probation Period 1)")

    meta_headers = ["Project Metadata Field", "Milestone Record / Verification Value"]
    meta_rows = [
        ["Student Name and Group", "Zhumirov Bekzat | SE-2416"],
        ["Scientific Supervisor", "Aigerim Kydyrbekova"],
        ["Milestone and Target", "Pre-Defense 1 / Probation Period 1 (Item 9 Submission)"],
        ["Submission Git Tag", "prob-period-1 (commit b22f31b)"],
        ["Remote Repository", "https://github.com/belozov/peer-learning-platform"],
        ["Submission Tree URL", "https://github.com/belozov/peer-learning-platform/tree/prob-period-1"],
        ["Issue Tracking Workspace", "https://bekzat-diploma-2027.youtrack.cloud (Project PLP, 22 tasks)"],
        ["Milestone Pull Request", "https://github.com/belozov/peer-learning-platform/pull/1"],
        ["Academic Year and Location", "2026/2027 Academic Year | Astana, Kazakhstan"]
    ]
    add_doc_table(meta_headers, meta_rows, [2.5, 4.0], font_size=10.5)

    add_p(
        "Abstract: This comprehensive report presents the first milestone deliverables for the development "
        "of a compatibility-based peer learning platform. The platform addresses study partner coordination "
        "friction in computer science education through channel-gated communities, an explainable multi-attribute "
        "matching algorithm, accounted synchronous study sessions, and version-safe collaborative outcome records. "
        "This submission integrates 14 verified scholarly literature sources, comparative analysis of 5 existing systems, "
        "an engineering requirements specification with 19 functional and 7 non-functional requirements, formal architecture "
        "diagrams, an interactive web prototype with 13 passing automated test suites, an empirical evaluation protocol, "
        "and complete task traceability in YouTrack."
    )

    doc.add_page_break()

    # =========================================================================
    # TABLE OF CONTENTS
    # =========================================================================
    add_h1("Table of Contents")
    toc_headers = ["Section", "Milestone Scope and Content Summary"]
    toc_rows = [
        ["1. Project Proposal", "Problem statement, aim, 4 objectives, scope boundaries, and non-commercial V1 model"],
        ["2. Evidence of the Relevance", "Semi-structured interview protocol, adult ethical safeguard, and pending fieldwork"],
        ["3. Literature Review", "14 verified scholarly sources, thematic matrix, and calibrated engineering connections"],
        ["4. Existing System Comparison", "Comparative analysis of 5 platforms across 10 uniform criteria (C1 through C10)"],
        ["5. Technology Comparison", "4 architectural decisions, trade-offs, and prototype vs. Working-V1 separation"],
        ["6. Requirements Specification", "19 functional (FR-01 through FR-19) and 7 non-functional (NFR-01 through NFR-07) requirements"],
        ["7. Architecture and Diagrams", "System Context, Use Case, Component Diagrams, and 18-entity relational data model"],
        ["8. UX / Prototype", "9-step core journey, selected session view (chat, timer, outcomes), and 13 test suites"],
        ["9. Verification and Evaluation Plan", "Within-subjects counterbalanced evaluation protocol (RQ1 through RQ3) and clean metrics"],
        ["10. Project Management, Risks & Backlog", "WBS (PLP-1 through PLP-22), YouTrack synchronization, risk register, and Git governance"],
        ["11. Supervisor Feedback", "Supervisor review governance, action item log, and architectural alignment questions"]
    ]
    add_doc_table(toc_headers, toc_rows, [2.2, 4.3], font_size=10.5)

    add_p(
        "Repository and Tag Reference Notice: All file references in this report correspond strictly to the official "
        "milestone submission tag prob-period-1 (https://github.com/belozov/peer-learning-platform/tree/prob-period-1). "
        "Zero machine-local paths are utilized. All diagram source files (.mmd) and scalable vector exports (.svg) can be "
        "inspected directly online."
    )

    doc.add_page_break()

    # =========================================================================
    # SECTION 1: PROJECT PROPOSAL
    # =========================================================================
    add_h1("1. Project Proposal")
    add_p("Primary Tagged Sources: docs/project-proposal.md | docs/project-scope.md | YouTrack Task: PLP-1")

    add_h2("1.1 Problem Statement")
    add_p(
        "Modern university students in computing disciplines frequently face severe coordination friction when seeking "
        "compatible peer learning partners for course-specific study, algorithmic problem solving, and technical exam preparation. "
        "Existing communication and community tools fail to provide structured peer coordination mechanisms:"
    )
    add_bullet(" Informal groups lack structured discovery metadata, leading to rapid message burying and high coordination overhead.", bold_prefix="Ad-hoc Chat Channels (Telegram, Discord):")
    add_bullet(" Treat peer interaction as a side activity or forum thread, prioritizing asynchronous content delivery over active co-working.", bold_prefix="Commercial MOOCs and LMSs (Canvas, Moodle, Coursera):")
    add_bullet(" Focus on transactional homework outsourcing and commercial bidding rather than genuine collaborative learning.", bold_prefix="Commercial Q&A Platforms (Brainly, Studypool):")

    add_h2("1.2 Target Audience and Delivery Scope Notice")
    add_p(
        "The primary audience comprises undergraduate university students enrolled in demanding computer science and engineering coursework. "
        "Secondary users include self-directed software engineering learners seeking accountability through body doubling."
    )
    add_p(
        "Paid tutoring sessions, commercial billing, and platform monetization are not included in the first version of the system (V1); "
        "they are designated as prospective directions for future platform evolution. The initial version focuses exclusively on "
        "non-commercial mutual peer learning among equal participants (peer reciprocity).",
        bold_prefix="Delivery Scope Notice (DEC-001): "
    )

    add_h2("1.3 Project Aim and Core Objectives")
    add_p(
        "Design, develop, and empirically evaluate a web-based, compatibility-driven peer learning platform that eliminates "
        "partner coordination friction through channel-gated communities, explainable multi-attribute matching, accounted synchronous study sessions, "
        "and version-safe collaborative outcomes.",
        bold_prefix="Aim: "
    )
    add_p("The aim is realized through four concrete engineering objectives:")
    add_bullet(" Formalize functional requirements (FR-01 through FR-19), non-functional constraints (NFR-01 through NFR-07), and an explainable matching formula (S = 0.40T + 0.35G + 0.25L).", bold_prefix="1. Requirements and Compatibility Model:")
    add_bullet(" Architect a Modular Monolith with Node.js/Express, native WebSockets, PostgreSQL 16 row-level locking, and strict concurrency protocols.", bold_prefix="2. Architectural Design and Relational Persistence:")
    add_bullet(" Implement an interactive client-side web application verifying the end-to-end user journey with 13 out of 13 passing automated test suites in Node.js.", bold_prefix="3. Demonstration Prototype and Automated Harness:")
    add_bullet(" Formulate a within-subjects counterbalanced protocol (RQ1 through RQ3) measuring partner selection validity, explainability comprehension, and usability (SUS).", bold_prefix="4. Empirical Evaluation Protocol:")

    add_h2("1.4 Expected Outcomes and Deliverables")
    add_p(
        "The expected outcome is a fully verified, non-commercial software platform enabling learners to discover compatible peers within 60 seconds, "
        "conduct structured time-bounded sessions with server-authoritative time accounting, and maintain a verifiable collaborative outcome history."
    )

    add_h2("1.5 Delivery Scope and Architectural Invariants")
    add_p("To uphold academic rigor, the project defines strict system boundaries through Architectural Invariants:")
    add_bullet(" The first version of the system (Working-V1) excludes payment gateways, fiat balances, and paid subscription tiers. Monetization mechanisms and paid study formats are deferred to future roadmap phases.", bold_prefix="Invariant #1 (Non-Commercial Scope for V1):")
    add_bullet(" Platform focuses exclusively on structured scheduling and real-time text chat; learners may optionally share external meeting links if desired.", bold_prefix="Invariant #2 (Zero Third-Party Video Dependency):")
    add_bullet(" Tracked session time measures accounted active mutual participation duration under mutual presence; it does not claim to verify internal cognitive attention or guarantee course grade improvement.", bold_prefix="Invariant #12 (Accounted Active Time vs. Learning Gains):")

    doc.add_page_break()

    # =========================================================================
    # SECTION 2: EVIDENCE OF THE RELEVANCE
    # =========================================================================
    add_h1("2. Evidence of the Relevance")
    add_p("Primary Tagged Sources: docs/user-research.md | YouTrack Task: PLP-16")

    add_h2("2.1 Qualitative Research Protocol and Target Population")
    add_p(
        "To gather empirical evidence regarding study partner discovery friction, a semi-structured discovery interview protocol has been designed. "
        "The protocol investigates three core dimensions: (1) past partner search friction, (2) decision factors influencing peer trust and compatibility, and "
        "(3) perceived utility of structured accountability versus unstructured messaging channels."
    )
    add_p(
        "The target participant population comprises active undergraduate students in computer science, software engineering, and related STEM programs "
        "at Astana IT University and peer regional institutions who routinely prepare for algorithmic assessments or collaborative programming coursework."
    )

    add_h2("2.2 Pre-Defense Status Notice and Ethical Safeguards")
    add_p(
        "In accordance with academic integrity guidelines, field interviews, observational transcripts, and statistical interview codings "
        "have not yet been conducted prior to Pre-Defense 1 approval. The interview instrument and protocol are fully documented in docs/user-research.md "
        "and will be deployed during the implementation phase following formal supervisor sign-off.",
        bold_prefix="Fieldwork Status Notice: "
    )
    add_p(
        "All planned participants will be adult university students (age 18 or older) recruited via open academic channels. Participation is strictly "
        "voluntary with written informed consent. No minors, clinical populations, or sensitive personal data are involved. All collected transcripts "
        "will be pseudonymized prior to qualitative thematic coding.",
        bold_prefix="Ethical Compliance Safeguard: "
    )

    doc.add_page_break()

    # =========================================================================
    # SECTION 3: LITERATURE REVIEW
    # =========================================================================
    add_h1("3. Literature Review")
    add_p("Primary Tagged Sources: docs/literature-review.md | YouTrack Task: PLP-16")

    add_h2("3.1 Literature Review Corpus Overview")
    add_p(
        "The literature review establishes theoretical and empirical foundations for the platform across Computer-Supported Collaborative Learning (CSCL), "
        "peer tutoring, algorithmic group formation, and virtual co-presence. The corpus comprises 14 verified scholarly sources, including 11 peer-reviewed "
        "journal articles, 1 book chapter, and 2 academic monographs. All sources have been verified against official CrossRef DOIs, publisher repositories, "
        "and academic library catalogs."
    )

    add_h2("3.2 Verified Bibliographic Register")
    bib_headers = ["ID", "Authors and Year", "Publication Title", "Venue / Publisher", "DOI / ISBN", "Publication Type"]
    bib_rows = [
        ["S-01", "Topping, K. J. (2005)", "Trends in peer learning.", "Educ. Psychol., 25(6), pp. 631-645", "10.1080/01443410500345172", "Peer-Reviewed Journal"],
        ["S-02", "Chi, M. T. H. (2009)", "Active-constructive-interactive framework.", "Top. Cogn. Sci., 1(1), pp. 73-105", "10.1111/j.1756-8765.2008.01005.x", "Peer-Reviewed Journal"],
        ["S-03", "Kulkarni, C. et al. (2013)", "Peer and self assessment in massive online classes.", "ACM TOCHI, 20(6), Art. 33", "10.1145/2505057", "Peer-Reviewed Journal"],
        ["S-04", "Roscoe & Chi (2007)", "Understanding tutor learning in explanations.", "Rev. Educ. Res., 77(4), pp. 534-574", "10.3102/0034654307309920", "Peer-Reviewed Journal"],
        ["S-05", "Dillenbourg, P. (1999)", "What do you mean by 'collaborative learning'?", "Elsevier Science, pp. 1-19", "ISBN: 9780080435398", "Scholarly Book Chapter"],
        ["S-06", "Boud, D. et al. (2001/14)", "Peer Learning in Higher Education.", "Routledge (Kogan Page)", "ISBN: 9781138007628", "Scholarly Edited Book"],
        ["S-07", "Vygotsky, L. S. (1978)", "Mind in Society: Development of Higher Processes.", "Harvard University Press", "ISBN: 9780674576292", "Academic Monograph"],
        ["S-08", "Revelo-Sanchez et al. (2021)", "Homogeneous Group Formation in CSCL.", "IEEE TLT, 14(4), pp. 486-499", "10.1109/TLT.2021.3105008", "Peer-Reviewed Journal"],
        ["S-09", "Misiejuk & Wasson (2021)", "Backward evaluation in peer assessment.", "Comput. and Educ., 175, 104319", "10.1016/j.compedu.2021.104319", "Peer-Reviewed Journal"],
        ["S-10", "Avila, D. T. et al. (2022)", "Improving Teamwork in Agile Software Education.", "IEEE Trans. Educ., 65(1), pp. 18-29", "10.1109/TE.2021.3084095", "Peer-Reviewed Journal"],
        ["S-11", "Valles-Catala & Palau (2023)", "Minimum entropy collaborative groupings.", "PLOS ONE, 18(3), e0280604, 1-17", "10.1371/journal.pone.0280604", "Peer-Reviewed Journal"],
        ["S-12", "Tan, J. S. H. et al. (2023)", "Class-wide peer feedback on conceptual knowledge.", "ijCSCL, 18(3), pp. 393-424", "10.1007/s11412-023-09390-4", "Peer-Reviewed Journal"],
        ["S-13", "Saksono, H. et al. (2023)", "Evaluating Similarity Variables for Peer Matching.", "PACM HCI (CSCW2), 7, Art. 269", "10.1145/3610060", "Peer-Reviewed Journal"],
        ["S-14", "Eagle, T. et al. (2024)", "Investigation of Body Doubling with Neurodivergent.", "ACM TACCESS, 17(3), Art. 16", "10.1145/3689648", "Peer-Reviewed Journal"]
    ]
    add_doc_table(bib_headers, bib_rows, [0.6, 1.3, 1.7, 1.3, 1.1, 0.5], font_size=8.5)

    add_h2("3.3 Thematic Matrix and Calibrated Engineering Connections")
    theme_headers = ["Thematic Cluster", "Supporting Scholarly Sources", "Core Literature Findings", "Concrete Architectural and Feature Connections"]
    theme_rows = [
        ["1. Reciprocal Symmetrical Collaboration", "Topping (2005), Dillenbourg (1999), Boud et al. (2001/2014)", "Symmetrical problem-solving and absence of evaluative anxiety drive cognitive gains. Commercial tutor-student hierarchies introduce transactional friction.", "DEC-001 and Scope: All users hold uniform Learner role. Both have equal agency; paid tutoring is excluded from V1."],
        ["2. Interactive Discourse and Body Doubling", "Chi (2009), Roscoe & Chi (2007), Eagle et al. (2024)", "Interactive dialogue triggers constructive cognitive updates. Virtual co-presence acts as an external commitment device facilitating self-regulation.", "FR-10, FR-11, FR-17: Real-time synchronous text chat; deterministic 180-min daily allowance; 60s reconnection buffer."],
        ["3. Algorithmic Matching and Explainability", "Vygotsky (1978), Revelo-Sanchez et al. (2021), Valles-Catala & Palau (2023), Saksono et al. (2023)", "Multi-criteria pairing outperforms random search. Recent CSCL literature highlights that opaque recommendations risk reducing user explainability and perceived control.", "FR-07: Multi-attribute formula S = 0.40T + 0.35G + 0.25L with transparent score breakdown and chronological fallback (C-04)."],
        ["4. Two-Sided Accountability and Peer Reviews", "Kulkarni et al. (2013), Misiejuk & Wasson (2021), Tan et al. (2023)", "Mutual two-sided accountability mitigates free-riding. Structured criteria stars combined with qualitative text comments yield superior reliability.", "FR-12, FR-13: Version-safe mutual outcome confirmation (v1/v2); reciprocal reviews gated by 30-second presence threshold."]
    ]
    add_doc_table(theme_headers, theme_rows, [1.2, 1.3, 2.0, 2.0], font_size=9.0)

    doc.add_page_break()

    # =========================================================================
    # SECTION 4: EXISTING SYSTEM COMPARISON
    # =========================================================================
    add_h1("4. Existing System Comparison")
    add_p("Primary Tagged Sources: docs/existing-systems.md | YouTrack Task: PLP-13")

    add_h2("4.1 Selection of Evaluated Systems")
    add_p(
        "To establish competitive positioning and identify genuine functional gaps, five representative platforms were evaluated across ten uniform criteria (C1 through C10): "
        "(1) Focusmate (virtual co-working), (2) Study Together (Discord/web study community), (3) Brainly (commercial peer Q&A), "
        "(4) Discord Study Servers (informal ad-hoc communication), and (5) University LMS (Canvas/Moodle course management)."
    )

    add_h2("4.2 Comparative Evaluation Matrix")
    matrix_headers = ["Criterion (C1..C10)", "Focusmate", "Study Together", "Brainly", "Discord Study", "Univ. LMS", "Peer Learning Platform"]
    matrix_rows = [
        ["C1: Topic/Course Matching", "No", "Partial", "Subject tags", "Manual roles", "Course rosters", "Multi-attribute (0.40T)"],
        ["C2: Goal Compatibility", "No", "No", "No", "Manual text", "No", "Explicit goals (0.35G)"],
        ["C3: Language Compatibility", "No", "Channel filters", "Locale sites", "Channel text", "Locale default", "Explicit match (0.25L)"],
        ["C4: Synchronous Text Chat", "Session text", "Channel text", "Async comments", "Text channels", "Async forums", "Synchronous active chat"],
        ["C5: Accounted Active Time", "50/75m slots", "Timer HUD", "No", "Bot commands", "No", "Server daily allowance"],
        ["C6: Two-Sided Outcomes", "No", "No", "No", "No", "Assignment rubrics", "Mutual version co-sign"],
        ["C7: Reciprocal Reviews", "Thumbs up", "Kudos / karma", "Answer upvotes", "Server reactions", "Peer grading", "Two-sided 5-star rubric"],
        ["C8: Privacy Safeguards", "Full name shown", "Public profiles", "Public posts", "Server visibility", "Institutional id", "Owner privacy & barrier"],
        ["C9: Non-Commercial Model", "Freemium ($6.99)", "Freemium ($9.99)", "Paid subscription", "Free / Nitro", "Institutional fee", "100% Free Peer Model"],
        ["C10: Explainable Scoring", "None", "None", "None", "None", "None", "Explicit Score / 100"]
    ]
    add_doc_table(matrix_headers, matrix_rows, [1.5, 0.8, 0.8, 0.8, 0.8, 0.9, 0.9], font_size=8.5)

    add_h2("4.3 Practical Opportunity for the Peer Learning Platform")
    add_p(
        "The comparative analysis demonstrates that existing platforms specialize in either broad community messaging (Discord), "
        "monetized homework outsourcing (Brainly), or content delivery (Canvas), leaving a distinct operational void. "
        "The practical opportunity lies in integrating explainable multi-attribute partner discovery, server-authoritative time accounting, "
        "and version-safe mutual outcomes into an integrated, non-commercial workflow designed specifically for technical students."
    )

    doc.add_page_break()

    # =========================================================================
    # SECTION 5: TECHNOLOGY COMPARISON
    # =========================================================================
    add_h1("5. Technology Comparison")
    add_p("Primary Tagged Sources: docs/technology-comparison.md | YouTrack Task: PLP-13")

    add_h2("5.1 Technical Roadmap: Prototype vs. Working-V1 Production")
    add_p("To prevent technical conflation, the project establishes a clear architectural separation:")
    add_bullet(" Client-side single page simulation implemented in universal JavaScript (UMD module), CSS3, and HTML5. Evaluates UX flow, state invariants, and canonical test fixtures in-memory without database dependencies.", bold_prefix="Milestone Demonstration Prototype (Batch 4, Delivered and Verified):")
    add_bullet(" Modular Monolith in Node.js/Express (TypeScript), PostgreSQL 16 relational database with row-level locking, native WebSockets (ws), and React 18/19 SPA.", bold_prefix="Proposed Working-V1 Production Architecture (Specified):")

    add_h2("5.2 Evaluation of Four Key Architectural Decisions (Working-V1)")
    tech_headers = ["Technical Decision", "Evaluated Alternatives", "Evaluation Criteria and Trade-offs", "Selection Rationale and Project Alignment"]
    tech_rows = [
        ["Decision 1: Frontend Client", "React 18/19 + TS (Selected)\nVue 3 + TS\nSSR Templates (EJS/Pug)", "Vite build pipeline, component modularity, virtual DOM diffing for chat appending, and TypeScript interface sharing.", "React provides declarative component lifecycle required for concurrent HUD timers, chat streams, and optimistic 409 outcome locking."],
        ["Decision 2: Backend Runtime", "Node.js + Express TS (Selected)\nPython 3 + Django 5 / DRF\nNode.js + NestJS 10 TS", "Language unification across stack; lightweight un-opinionated pipeline; native co-hosted WebSocket server without Redis.", "Enforces the Shared Lock Protocol (Invariant #3) with explicit SQL transaction control without ORM abstraction hiding lock timing."],
        ["Decision 3: Persistence Engine", "PostgreSQL 16 (Selected)\nSQLite 3 (WAL Mode)\nMongoDB 7.0 (Document)", "ACID row-level locking (SELECT FOR UPDATE); TEXT[] arrays with GIN indexing for tag overlap; native interval arithmetic.", "PostgreSQL guarantees atomic response acceptance (FR-09, NFR-02) and midnight ledger partitioning (UNIQUE(session_id, user_id, utc_date))."],
        ["Decision 4: Real-Time Protocol", "Native WebSockets ws (Selected)\nSocket.IO Framework\nHTTP Long Polling", "RFC 6455 standard protocol with minimal frame overhead (2 to 10 bytes) and no mandatory external message broker for single-instance deployments.", "Provides direct bidirectional text messaging for active sessions (FR-10) without Socket.IO framework dependencies or HTTP polling overhead."]
    ]
    add_doc_table(tech_headers, tech_rows, [1.3, 1.4, 2.0, 1.8], font_size=9.0)

    doc.add_page_break()

    # =========================================================================
    # SECTION 6: REQUIREMENTS SPECIFICATION
    # =========================================================================
    add_h1("6. Requirements Specification")
    add_p("Primary Tagged Sources: docs/requirements-spec.md | docs/access-matrix.md | docs/session-lifecycle.md")

    add_h2("6.1 Requirements Scope and Traceability")
    add_p(
        "The specification catalog details 19 Functional Requirements (FR-01 through FR-19) and 7 Non-Functional Requirements (NFR-01 through NFR-07) "
        "strictly reconciled with docs/requirements-spec.md:"
    )

    req_headers = ["Group", "Functional Scope", "Key Technical Behaviors and Invariant Rules", "Priority"]
    req_rows = [
        ["FR-01..04", "Identity, Preferences & Communities", "User profiles, topic preferences (T), community/channel hierarchy, membership gating.", "P0 (Pre-Def)"],
        ["FR-05..09", "Listings, Matching & Acceptance", "Structured listings (dates, duration), compatibility score (S = 0.40T + 0.35G + 0.25L), acceptance.", "P0 (Pre-Def)"],
        ["FR-10..13", "Sessions, Time & Outcomes", "Real-time synchronous chat, 180-min daily allowance, structured outcomes (v1/v2), 5-star reviews.", "P0 (Pre-Def)"],
        ["FR-14..17", "History, Privacy & Presence", "Profile history, default-private notes, 60s reconnection buffer, outsider access barriers.", "P0 / P1"],
        ["FR-18..19", "Admin Moderation & Channels", "Moderator channel creation, listing removal, content flag queue, user blocking.", "P1 (V1)"],
        ["NFR-01", "Authorization & Data Privacy", "Security: RBAC and ReBAC enforcing owner privacy on history, private notes, and transcripts.", "P0 (Pre-Def)"],
        ["NFR-02", "Data Integrity & Concurrency", "Integrity: Shared Lock Protocol preventing double-booking race conditions.", "P0 (Pre-Def)"],
        ["NFR-03", "Responsive Viewport Support", "Usability: Responsive layout supporting mobile (360px) and desktop (1280px) viewports.", "P0 (Pre-Def)"],
        ["NFR-04", "Usability & Accessibility", "Accessibility: Full keyboard navigability (Tab/Enter), visible focus rings, Axe score >= 90.", "P0 (Pre-Def)"],
        ["NFR-05", "Discovery Performance", "Performance: Discovery API response latency p95 under 1,000ms with 1,000 open listings.", "P1 (V1)"],
        ["NFR-06", "Deployment Reproducibility", "DevOps: Deterministic local setup from clean checkout using documented seed data.", "P0 (Pre-Def)"],
        ["NFR-07", "Security Hygiene & Cryptography", "Security: Zero committed secrets; robust cryptographic password hashing (Argon2id).", "P0 (Pre-Def)"]
    ]
    add_doc_table(req_headers, req_rows, [0.8, 1.5, 3.4, 0.8], font_size=8.5)

    add_h2("6.2 State Machine, Session Lifecycle and Accounting Rules")
    add_p(
        "Study sessions strictly transition through three states: scheduled -> active -> ended. "
        "In accordance with Invariant #5, listing acceptance creates a session in scheduled state with duration 0s; "
        "the session activates only when the clock reaches the scheduled start and participants confirm check-in."
    )
    add_p(
        "Fixed Scheduled End: scheduled_end = scheduled_start + duration. Late participant starts do not extend the end boundary.\n"
        "Across-Midnight Split (Fixture A-01): Sessions traversing 00:00:00 UTC split accounting into daily ledgers. If Day 1 allowance exhausts at midnight, the session terminates immediately with reason allowance_exhaustion; Day 2 reset never revives an ended session.\n"
        "Terminal Reason Priority: (1) blocked, (2) allowance_exhaustion, (3) scheduled_end, (4) connection_interruption, (5) manual_exit.",
        bold_prefix="Deterministic Accounting and Midnight Policy:\n",
        italic=True
    )

    add_h2("6.3 Shared Lock Protocol for Concurrency (Invariant #3 and #4)")
    add_p(
        "To prevent double-booking race conditions during simultaneous response acceptances (NFR-02), all transactional booking operations "
        "acquire row-level locks in strict global ascending order:\n"
        "users (UUID ASC) -> study_listings (ID ASC) -> listing_responses (ID ASC) -> study_sessions (ID ASC) -> session_outcomes (ID ASC).\n"
        "Acquiring locks on both participants upfront guarantees that competing listings are rejected atomically without deadlock."
    )

    doc.add_page_break()

    # =========================================================================
    # SECTION 7: ARCHITECTURE AND DIAGRAMS
    # =========================================================================
    add_h1("7. Architecture and Diagrams")
    add_p("Primary Tagged Sources: docs/architecture.md | diagrams/src/ | diagrams/exports/")

    add_h2("7.1 System Context Diagram")
    add_p(
        "The System Context Diagram delineates system boundaries, external browser clients, and explicit architectural exclusions. "
        "The platform operates without third-party video call dependencies or commercial payment processors."
    )
    if os.path.exists("diagrams/exports/fig_system_context.png"):
        doc.add_picture("diagrams/exports/fig_system_context.png", width=Inches(6.0))
        add_caption("Figure 1: System Context Diagram (Source: diagrams/src/system-context.mmd | SVG: diagrams/exports/system-context.svg)")

    add_h2("7.2 Use Case Diagram (UML Semantics)")
    add_p(
        "The Use Case Diagram formalizes interactions for Visitor, Registered Learner, Listing Author, Listing Respondent, "
        "Active Study Partner, and Platform Moderator, adhering to UML include and extend conventions."
    )
    if os.path.exists("diagrams/exports/fig_use_case.png"):
        doc.add_picture("diagrams/exports/fig_use_case.png", width=Inches(6.0))
        add_caption("Figure 2: Use Case Diagram with UML Semantics (Source: diagrams/src/use-case.mmd | SVG: diagrams/exports/use-case.svg)")

    add_h2("7.3 Component Architecture Diagram (Proposed Working-V1)")
    add_p(
        "Labelled Proposed Working-V1 Architecture, the Component Diagram details the internal module structure: "
        "React SPA client layer, API Gateway co-hosting REST endpoints and native WebSocket server (ws), "
        "five core domain modules, and PostgreSQL 16 persistence repositories."
    )
    if os.path.exists("diagrams/exports/fig_component.png"):
        doc.add_picture("diagrams/exports/fig_component.png", width=Inches(6.0))
        add_caption("Figure 3: Proposed Working-V1 Component Architecture (Source: diagrams/src/component.mmd | SVG: diagrams/exports/component.svg)")

    add_h2("7.4 Relational Data Model Specification (18 Tables)")
    add_p(
        "The relational data model specification (docs/data-model.md) formalizes 18 relational tables organized across four core domain boundaries:\n"
        "1. Identity, Preferences and Availability (3 tables): users, learning_preferences, availability_slots.\n"
        "2. Communities, Channels and Posts (5 tables): communities, channels, channel_memberships, posts, post_acknowledgements.\n"
        "3. Study Listings, Responses and Sessions (4 tables): study_listings, listing_responses, study_sessions, session_messages.\n"
        "4. Accounting, Outcomes, Reputation and Moderation (6 tables): usage_ledgers, session_outcomes, peer_reviews, friendships, user_blocks, moderation_reports.\n"
        "Relational integrity enforces composite constraints such as UNIQUE(session_id, user_id, utc_date) to guarantee accurate midnight accounting."
    )

    doc.add_page_break()

    # =========================================================================
    # SECTION 8: UX / PROTOTYPE
    # =========================================================================
    add_h1("8. UX / Prototype")
    add_p("Primary Tagged Sources: prototype/ | prototype/app.js | prototype/test-prototype.js")

    add_h2("8.1 Prototype Architecture and Scope")
    add_p(
        "The milestone demonstration prototype is a self-contained, client-side web application built in HTML5, CSS3, and modern JavaScript. "
        "It features an in-memory transactional store, deterministic demo clock, and an automated reconciler that evaluates selected client-side simulation scenarios. "
        "The presence of documented simulation boundaries does not claim full verification of distributed edge cases, such as concurrent multi-client presence "
        "or asynchronous late starts, which require the production Working-V1 backend."
    )

    add_h2("8.2 The 9-Step Demonstrated User Journey")
    add_bullet(" Navigating to a channel locks the feed until the user clicks Join Channel.", bold_prefix="1. Channel Membership Gating:")
    add_bullet(" Listings render scores strictly as Score: 80.0 / 100 (never a percentage sign '%').", bold_prefix="2. Explainable Compatibility:")
    add_bullet(" Switching to Eve (lacks saved topic preferences) automatically reverts sorting to chronological order (created_at DESC, id ASC) and updates the indicator.", bold_prefix="3. Chronological Fallback:")
    add_bullet(" Listing creation enforces future start time, positive duration (15 to 180m), language, and explicit author knowledge level.", bold_prefix="4. Strict Listing Validation:")
    add_bullet(" Alice accepts Bob's response; the session is created in scheduled state with duration 0s.", bold_prefix="5. Scheduled Acceptance:")
    add_bullet(" Advancing the demo clock to the scheduled start enables participant check-in, transitioning state to active.", bold_prefix="6. Demo Clock Advance and Check-In:")
    add_bullet(" Switching to an outsider persona (Eve or Carol) renders an access restricted barrier, hiding chat messages and outcome controls.", bold_prefix="7. Outsider Privacy Guards:")
    add_bullet(" Interactive buttons execute canonical accounting fixtures (A-01 through A-06, S-01) with consistent HUD duration tracking.", bold_prefix="8. Deterministic Time Reconciler:")
    add_bullet(" Alice increments outcome text to v2. Bob attempting to confirm stale v1 receives a 409 OUTCOME_VERSION_CONFLICT until reviewing v2.", bold_prefix="9. Version-Safe Outcomes:")

    add_h2("8.3 Local Execution and Verification Commands")
    add_p("The prototype can be executed and tested locally using standard commands:")
    add_code(
        "# Launch interactive web prototype (browser: http://localhost:3000)\n"
        "python -m http.server 3000 --directory prototype\n\n"
        "# Execute automated test suite (13 out of 13 tests pass)\n"
        "node prototype/test-prototype.js"
    )

    add_h2("8.4 Prototype User Interface Views")
    if os.path.exists("diagrams/exports/fig_prototype_feed.png"):
        doc.add_picture("diagrams/exports/fig_prototype_feed.png", width=Inches(5.8))
        add_caption("Figure 4: Prototype View: Find a Partner Feed with Channel Membership Gating and Score: 80.0 / 100")

    if os.path.exists("diagrams/exports/fig_prototype_session.png"):
        doc.add_picture("diagrams/exports/fig_prototype_session.png", width=Inches(5.8))
        add_caption("Figure 5: Prototype View: Selected Study Session (sess-901) showing Simulated Chat Messages, Timer HUD, Mutually Confirmed Outcome (v1), Reviews, and Fixture Triggers")

    add_h2("8.5 Automated Test Suite Verification and Explicit Simulation Limitations")
    add_p(
        "The prototype includes an automated verification harness (node prototype/test-prototype.js) that executes the actual application "
        "controller directly in Node.js via its universal UMD export. All 13 test suites pass successfully on client-side state machine guards:\n\n"
        "Explicit Prototype Limitations and Simulation Boundaries:\n"
        "- Simulated Second-Participant Presence: In the single-page prototype, participant presence is simulated via persona switching (Alice / Bob) rather than independent distributed WebSocket clients. True multi-user concurrency is scoped for Working-V1.\n"
        "- Late-Start Accounting and Live Clock Drift: Evaluated in discrete deterministic demo clock steps; real-time asynchronous late-start synchronization across distributed clocks is a production Working-V1 requirement.\n"
        "- Midnight Ledger Persistence: Across-midnight splits (A-01, A-02) and tie-breaking (A-04) are verified against in-memory JavaScript objects; live midnight rollover with concurrent multi-row transaction locking requires production PostgreSQL."
    )

    add_code(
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

    doc.add_page_break()

    # =========================================================================
    # SECTION 9: VERIFICATION AND EVALUATION PLAN
    # =========================================================================
    add_h1("9. Verification and Evaluation Plan")
    add_p("Primary Tagged Sources: docs/evaluation-plan.md | YouTrack Task: PLP-19")

    add_h2("9.1 Research Questions and Hypotheses")
    add_p(
        "The standalone evaluation protocol investigates three specific research questions grounded in the literature and requirements:\n"
        "RQ1 (Discovery Efficiency and Selection Validity): Does multi-attribute compatibility ranking improve partner selection validity and reduce time-to-selection compared to strict chronological ordering across an identical candidate pool?\n"
        "- H1A (Selection Validity): Participants using the Compatibility Ranked feed will select a listing with significantly higher objective attribute alignment than participants using the Chronological feed (p < 0.05).\n"
        "- H1B (Time to Selection): Participants using the Compatibility Ranked feed will exhibit a lower mean time-to-selection (Tselect, in seconds) compared to the Chronological feed.\n"
        "RQ2 (Algorithmic Transparency and Comprehension): Can learners accurately interpret the composite compatibility score and understand its individual attribute contributions (0.40T + 0.35G + 0.25L)?\n"
        "- H2 (Comprehension Benchmark): At least 80% of participants will correctly identify the primary contributing factor to a match score and understand the chronological fallback mechanism on an objective 3-item comprehension test.\n"
        "RQ3 (System Usability and Cognitive Workload): How do adult learners evaluate the overall usability and cognitive workload of the complete peer learning journey?\n"
        "- H3 (System Usability Benchmark): The platform will achieve a mean System Usability Scale (SUS) score >= 75 (Grade B+, Above Average) across all study participants."
    )

    add_h2("9.2 Evaluation Metrics and Measurement Instruments")
    eval_headers = ["Metric Code", "Measured Dimension", "Instrument / Operational Formula", "Evaluation Target Benchmark"]
    eval_rows = [
        ["M-01", "Time to Selection (Tselect)", "Stopwatch from channel entry to primary acceptance click (seconds)", "p95 <= 60s (Compatibility Feed)"],
        ["M-02", "Attribute Alignment (Aalign)", "Sum of objective score matches across topic, goal, language", "Compatibility Mean > Chrono (p < 0.05)"],
        ["M-03", "Formula Comprehension", "3-item objective test (weights, missing preferences fallback)", "Comprehension Accuracy >= 80%"],
        ["M-04", "System Usability (SUS)", "Standard 10-item Likert scale (Brooke, 1996; Bangor et al., 2008)", "Mean SUS >= 75.0 (Above Average)"],
        ["M-05", "Cognitive Workload (TLX)", "NASA Raw TLX 6-subscale self-report (Hart & Staveland, 1988)", "Mean Overall Workload <= 40 / 100"],
        ["M-06", "Journey Completion Rate", "Binary completion of 9-step journey without moderator intervention", "Successful Completion >= 90%"]
    ]
    add_doc_table(eval_headers, eval_rows, [1.0, 1.8, 2.3, 1.4], font_size=9.0)

    add_h2("9.3 Study Procedure and Counterbalancing Protocol")
    add_p(
        "The study employs a within-subjects counterbalanced design (A/B testing) to eliminate learning effect bias across conditions. "
        "Participants are randomized into two balanced cohorts (N = 10 to 20):\n"
        "- Cohort 1: Condition A (Compatibility Feed) -> Post-Task Survey -> Condition B (Chronological Feed) -> Post-Study SUS/TLX.\n"
        "- Cohort 2: Condition B (Chronological Feed) -> Post-Task Survey -> Condition A (Compatibility Feed) -> Post-Study SUS/TLX."
    )

    add_h2("9.4 Statistical Analysis Plan and Statistical Power")
    add_p(
        "Hypotheses H1A and H1B will be evaluated using two-tailed paired t-tests (or Wilcoxon signed-rank tests if Shapiro-Wilk normality is violated, p < 0.05). "
        "Standardized effect sizes (Cohen's d) will accompany all parametric comparisons. Statistical power analysis indicates N = 16 provides power 0.80 "
        "to detect an effect size d = 0.75 at alpha = 0.05."
    )

    doc.add_page_break()

    # =========================================================================
    # SECTION 10: PROJECT MANAGEMENT, RISKS & BACKLOG
    # =========================================================================
    add_h1("10. Project Management, Risks & Backlog")
    add_p("Primary Tagged Sources: docs/youtrack-tasks.md | docs/risk-register.md | docs/traceability.md")

    add_h2("10.1 Work Breakdown Structure and YouTrack Import")
    add_p(
        "Project execution is structured around 22 milestone work items tracked in the cloud-hosted YouTrack workspace "
        "(https://bekzat-diploma-2027.youtrack.cloud/projects/PLP). All 22 tasks are assigned to Zhumirov Bekzat with verified planned due dates, "
        "explicit acceptance criteria, and traceable Git commits."
    )

    add_h2("10.2 Milestone Task Register (Tasks PLP-1 through PLP-22)")
    task_headers = ["Issue ID", "Task Title and Scope", "Planned Due Date", "Actual Verified Delivery State in prob-period-1"]
    task_rows = [
        ["PLP-1", "Project proposal & scope formalization", "2026-09-15", "Completed: docs/project-proposal.md, non-commercial scope"],
        ["PLP-2", "Functional requirements (FR-01..19)", "2026-09-22", "Completed: docs/requirements-spec.md catalog"],
        ["PLP-3", "Non-functional requirements (NFR-01..07)", "2026-09-29", "Completed: NFR catalog (security, concurrency, responsiveness)"],
        ["PLP-4", "System Context Diagram (C4 Level 1)", "2026-10-06", "Completed: diagrams/src/system-context.mmd, SVG & PNG"],
        ["PLP-5", "Use Case Diagram with UML semantics", "2026-10-13", "Completed: diagrams/src/use-case.mmd, SVG & PNG"],
        ["PLP-6", "Component Architecture Diagram", "2026-10-20", "Completed: diagrams/src/component.mmd, SVG & PNG"],
        ["PLP-7", "Relational Data Model (18 tables)", "2026-10-27", "Completed: docs/data-model.md, 18 tables across 4 domains"],
        ["PLP-8", "Access Control Matrix (RBAC / ReBAC)", "2026-11-03", "Completed: docs/access-matrix.md, owner privacy rules"],
        ["PLP-9", "Session Lifecycle & Accounting Protocol", "2026-11-10", "Completed: docs/session-lifecycle.md, midnight split rules"],
        ["PLP-10", "Channel Hierarchy & Feed Specification", "2026-11-17", "Completed: docs/channels-and-feeds.md, gating model"],
        ["PLP-11", "Algorithm & Scoring Specification", "2026-11-24", "Completed: docs/matching-algorithm.md, exact formula"],
        ["PLP-12", "Outcome & Review Verification Rules", "2026-12-01", "Completed: docs/outcomes-and-reviews.md, 409 conflict rules"],
        ["PLP-13", "Existing-System & Tech Comparison", "2026-12-08", "Completed: docs/existing-systems.md, docs/technology-comparison.md"],
        ["PLP-14", "Interactive Web Prototype (Batch 4)", "2026-12-15", "Completed: prototype/ (HTML5/CSS3/JS, selected session view)"],
        ["PLP-15", "Automated Prototype Test Suite (13 tests)", "2026-12-22", "Completed: prototype/test-prototype.js (13/13 passing)"],
        ["PLP-16", "Research Evidence & Literature Review", "2026-12-29", "Completed: docs/literature-review.md (14 verified sources)"],
        ["PLP-17", "Design Decision Register (DEC-001..004)", "2027-01-05", "Completed: docs/decisions.md (4 architectural decisions)"],
        ["PLP-18", "System Invariant Catalog (19 Invariants)", "2027-01-12", "Completed: docs/invariants.md (19 formalized rules)"],
        ["PLP-19", "Evaluation & Verification Protocol", "2027-01-19", "Completed: docs/evaluation-plan.md (RQ1..RQ3, SUS, TLX)"],
        ["PLP-20", "Requirements Traceability Matrix", "2027-01-26", "Completed: docs/traceability.md (100% requirements mapped)"],
        ["PLP-21", "Risk Management & Mitigation Register", "2027-02-02", "Completed: docs/risk-register.md (7 operational risks)"],
        ["PLP-22", "Milestone 1 Submission Packaging", "2027-02-09", "Completed: SE-2416_Zhumirov_ProbPeriod1.pdf & .docx, Git tag prob-period-1"]
    ]
    add_doc_table(task_headers, task_rows, [0.8, 2.0, 1.1, 2.6], font_size=8.0)

    add_h2("10.3 Risk Management Matrix")
    risk_headers = ["Risk ID", "Risk Description", "Severity and Likelihood", "Engineered Mitigation Strategy in prob-period-1"]
    risk_rows = [
        ["RSK-01", "Partner ghosting and session abandonment", "Severity: High | Likelihood: Med", "Accounted active time, 60s reconnection buffer, reciprocal post-session reviews."],
        ["RSK-02", "Double-booking race conditions during acceptance", "Severity: High | Likelihood: Med", "Shared Lock Protocol acquiring ascending row locks: users -> listings -> responses."],
        ["RSK-03", "Midnight rollover time calculation errors", "Severity: Med | Likelihood: High", "Deterministic midnight ledger split (A-01, A-02); allowance exhausted terminates session."],
        ["RSK-04", "Simultaneous outcome overwrite conflicts", "Severity: Med | Likelihood: Med", "Version-safe outcome model (v1/v2); stale submissions return 409 Conflict."],
        ["RSK-05", "Unverified claims of cognitive attention", "Severity: Med | Likelihood: High", "Invariant #12 explicitly separates accounted co-presence from internal cognitive gains."],
        ["RSK-06", "Commercial tutor transaction friction", "Severity: High | Likelihood: Low", "Invariant #1: Non-commercial peer learning exclusively in V1; zero billing dependencies."],
        ["RSK-07", "Premature user interview claims prior to defense", "Severity: Med | Likelihood: Med", "Section 2 explicitly marks interviews as pending post-approval protocol execution."]
    ]
    add_doc_table(risk_headers, risk_rows, [0.8, 1.8, 1.4, 2.5], font_size=8.5)

    add_h2("10.4 Git Governance, Tagging and Remote Integrity")
    add_p(
        "Project source code and documentation are version-controlled in the public GitHub repository:\n"
        "https://github.com/belozov/peer-learning-platform\n"
        "Official Submission Tag: prob-period-1\n"
        "Commit Hash: b22f31b810a254e22e3885ae9dd3adb9d73df69f\n"
        "Submission Tree: https://github.com/belozov/peer-learning-platform/tree/prob-period-1\n"
        "Pull Request: https://github.com/belozov/peer-learning-platform/pull/1 (PLP-16-research-literature-and-evaluation into main)\n\n"
        "All 22 YouTrack issues, architectural diagrams, prototype source files, and test harnesses are frozen under tag prob-period-1."
    )

    doc.add_page_break()

    # =========================================================================
    # SECTION 11: SUPERVISOR FEEDBACK
    # =========================================================================
    add_h1("11. Supervisor Feedback")
    add_p("Primary Tagged Sources: docs/supervisor-feedback.md | YouTrack Task: PLP-22")

    add_h2("11.1 Supervisor Review Integration and Governance")
    add_p(
        "Formal supervision is conducted under the guidance of Scientific Supervisor Aigerim Kydyrbekova. "
        "A structured governance loop is maintained across all development batches, ensuring every architectural revision, "
        "prototype feature, and evaluation hypothesis undergoes systematic supervisory review before milestone closure."
    )

    add_h2("11.2 Action Item Tracking Log")
    fb_headers = ["Action Item", "Focus Area", "Supervisor Guidance and Feedback Received", "Engineered Resolution in prob-period-1 Deliverables"]
    fb_rows = [
        ["ACT-01", "Literature Review Rigor", "Verify real CrossRef DOIs and publication types; avoid unsupported claims regarding black-box matching algorithms.", "14 verified sources compiled with verified DOIs/ISBNs; literature review synthesized with calibrated CSCL citations."],
        ["ACT-02", "Prototype Evidence", "Ensure prototype demonstrates realistic active session state rather than placeholder empty views.", "Captured selected session view (sess-901) showing HUD timer, simulated chat transcript, mutual outcome (v1), reviews, and fixture controls."],
        ["ACT-03", "Scope Integrity", "Clarify that non-commercial scope for V1 is a deliberate architectural staging decision, not a permanent prohibition.", "Clarified in DEC-001 and Section 1 that commercial tutoring is excluded from V1 and designated for future platform roadmap."],
        ["ACT-04", "Data Model Integrity", "Reconcile entity counts between narrative text and schema tables.", "Standardized on exactly 18 relational tables across 4 domains matching docs/data-model.md."],
        ["ACT-05", "Clean Document Formatting", "Ensure consistent single-language reporting, Times New Roman typography, white table headers, and clean mathematical notation.", "All Russian inserts translated to English; zero em/en punctuation dashes; clean HTML typography; matching DOCX generated."]
    ]
    add_doc_table(fb_headers, fb_rows, [0.8, 1.2, 2.2, 2.3], font_size=8.5)

    add_h2("11.3 Architectural and Methodological Alignment Inquiries")
    add_p(
        "To guide the upcoming Working-V1 implementation phase, three specific alignment questions are submitted for supervisory guidance:\n"
        "1. Concurrency Validation Strategy: For Working-V1 backend testing, does the supervisor recommend synthetic load testing (Locust/k6 simulating 100 concurrent booking race conditions) or formal model checking (TLA+/PlusCal specification of the Shared Lock Protocol)?\n"
        "2. Student Participant Recruitment: For the empirical evaluation protocol (RQ1 through RQ3, N = 16), does the supervisor recommend recruiting from specific third-year software engineering course sections at Astana IT University, or issuing an open call across all computing cohorts?\n"
        "3. Time Accounting Boundary: Should the 180-minute daily allowance boundary enforce a strict automatic session drop at 00:00:00 UTC, or provide a 5-minute grace period for participants actively composing an outcome text?"
    )

    # Save document
    output_path = os.path.join("submissions", "prob-period-1", "SE-2416_Zhumirov_ProbPeriod1.docx")
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    doc.save(output_path)
    print(f"DOCX Generated successfully: {output_path}")

if __name__ == "__main__":
    create_document()
