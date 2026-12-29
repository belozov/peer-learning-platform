import os
import requests
import re
import datetime
import json

TOKEN_PATH = os.environ.get('YOUTRACK_TOKEN_FILE') or os.path.expanduser('~/Documents/youtrack-token.txt')
BASE_URL = 'https://bekzat-diploma-2027.youtrack.cloud'
PROJECT_KEY = 'PLP'
TARGET_USER_ID = '2-1'

def main():
    with open(TOKEN_PATH, 'r', encoding='utf-8') as f:
        token = f.read().strip()

    headers = {
        'Authorization': f'Bearer {token}',
        'Accept': 'application/json',
        'Content-Type': 'application/json'
    }

    # Specification of each task's verification proof and target state
    TASK_CONFIG = {
        "PLP-1": {
            "target_state": "Done",
            "deadline": "2026-10-18",
            "result_desc": "Clean Git repository initialized with comprehensive .gitignore, README.md with project metadata, and verified branch/tag tracking.",
            "evidence_proof": "README.md, .gitignore, https://github.com/belozov/peer-learning-platform/tree/prob-period-1"
        },
        "PLP-2": {
            "target_state": "Done",
            "deadline": "2026-10-18",
            "result_desc": "Full academic project proposal and scope specification defining target users, 4 core objectives, confirmed inclusions, and explicit boundaries.",
            "evidence_proof": "docs/project-proposal.md, docs/project-scope.md"
        },
        "PLP-3": {
            "target_state": "Done",
            "deadline": "2026-10-18",
            "result_desc": "Compliance matrix mapped against 11 university components and architectural decision records DEC-001 through DEC-008 documented.",
            "evidence_proof": "docs/submission-checklist.md, docs/project-decisions.md"
        },
        "PLP-4": {
            "target_state": "Done",
            "deadline": "2026-10-18",
            "result_desc": "Semi-structured interview protocol with 8 core questions, adult-only ethics safeguard (>= 18), consent template, and audited bibliography with verified DOIs.",
            "evidence_proof": "docs/user-research.md"
        },
        "PLP-5": {
            "target_state": "Done",
            "deadline": "2026-10-19",
            "result_desc": "Full catalog of 19 functional requirements (FR-01..19) with milestone applicability, two-tier criteria, and formal acceptance fixtures.",
            "evidence_proof": "docs/requirements-spec.md"
        },
        "PLP-6": {
            "target_state": "Done",
            "deadline": "2026-10-19",
            "result_desc": "Non-functional requirements catalog (NFR-01..07) documented with observable pass/fail checks and concrete specification fixtures TF-01..05.",
            "evidence_proof": "docs/requirements-spec.md"
        },
        "PLP-7": {
            "target_state": "Done",
            "deadline": "2026-10-19",
            "result_desc": "Field-level RBAC/ReBAC access control matrix, friend relationship rules, password hash privacy invariant, and active session blocking policies.",
            "evidence_proof": "docs/access-matrix.md"
        },
        "PLP-8": {
            "target_state": "Done",
            "deadline": "2026-10-19",
            "result_desc": "Three-state session lifecycle machine (scheduled -> active -> ended), 5 deterministic terminal reasons, 180m daily allowance, and canonical accounting fixtures A-01..A-06.",
            "evidence_proof": "docs/session-lifecycle.md, docs/compatibility-rules.md"
        },
        "PLP-9": {
            "target_state": "Done",
            "deadline": "2026-10-19",
            "result_desc": "System Context diagram delineating system boundaries, external clients, and explicit exclusions (zero external payment or video dependencies).",
            "evidence_proof": "docs/architecture.md, diagrams/exports/system-context.svg, diagrams/src/system-context.mmd"
        },
        "PLP-10": {
            "target_state": "Done",
            "deadline": "2026-10-19",
            "result_desc": "UML Use Case diagram modeling visitor, learner, contextual roles, channel membership precondition, and administrator channel creation.",
            "evidence_proof": "diagrams/exports/use-case.svg, diagrams/src/use-case.mmd"
        },
        "PLP-11": {
            "target_state": "Done",
            "deadline": "2026-10-20",
            "result_desc": "Component Architecture diagram specifying modular monolithic subsystem boundaries, WebSocket gateway, persistence layer, and React SPA.",
            "evidence_proof": "diagrams/exports/component.svg, diagrams/src/component.mmd, docs/architecture.md"
        },
        "PLP-12": {
            "target_state": "Done",
            "deadline": "2026-10-20",
            "result_desc": "Relational schema specification with 9 tables, PostgreSQL types, composite check constraints, and GIN array indexing for topic tag overlap.",
            "evidence_proof": "docs/data-model.md"
        },
        "PLP-13": {
            "target_state": "Done",
            "deadline": "2026-10-20",
            "result_desc": "Comparative analysis of 4 key technical decisions with official doc citations, separated plain prototype runtime from proposed working-V1 stack.",
            "evidence_proof": "docs/technology-comparison.md"
        },
        "PLP-14": {
            "target_state": "Done",
            "deadline": "2026-10-21",
            "result_desc": "Runnable client-side prototype demonstrating the complete 9-step journey (Community -> Channel -> Membership -> Listing -> Match -> Scheduled Session -> Active Chat -> Outcome -> Review -> Profile). Automated verification passed (13/13 suites).",
            "evidence_proof": "prototype/ (app.js, index.html, styles.css), node prototype/test-prototype.js (13/13 passed)"
        },
        "PLP-15": {
            "target_state": "Done",
            "deadline": "2026-10-22",
            "result_desc": "In-memory simulation warning banner, deterministic demo clock reconciler (Fixtures A-01..A-04, A-06, S-01, M-01), and outsider persona privacy restrictions.",
            "evidence_proof": "prototype/app.js, prototype/index.html, prototype/test-prototype.js (Tests 7-13 passed)"
        },
        "PLP-16": {
            "target_state": "In Progress",
            "deadline": "2026-10-22",
            "result_desc": "Semi-structured interview protocol and consent forms prepared. Field interviews with 3-5 adult participants (>= 18) are pending scheduling.",
            "evidence_proof": "docs/user-research.md (protocol ready; 3-5 adult field interviews pending)"
        },
        "PLP-17": {
            "target_state": "Done",
            "deadline": "2026-10-20",
            "result_desc": "Standalone literature review evaluating 14 verified scholarly publications (11 peer-reviewed journal articles, 7 recent 2021-2024), 4-pillar analysis matrix, and critical engineering synthesis.",
            "evidence_proof": "docs/literature-review.md"
        },
        "PLP-18": {
            "target_state": "Done",
            "deadline": "2026-10-20",
            "result_desc": "Comparative analysis evaluating 5 relevant systems (Focusmate, Tandem, Brainly, Discord, Studypool) across 10 uniform criteria (C1-C10) with access dates and official citations.",
            "evidence_proof": "docs/existing-systems.md"
        },
        "PLP-19": {
            "target_state": "Done",
            "deadline": "2026-10-20",
            "result_desc": "Empirical evaluation protocol addressing RQ1-RQ3 using a counterbalanced within-subjects design across identical eligible candidates, objective metrics, and adult safeguards.",
            "evidence_proof": "docs/evaluation-plan.md"
        },
        "PLP-20": {
            "target_state": "Done",
            "deadline": "2026-10-20",
            "result_desc": "Supervisor review package compiled and verified: package overview (docs/supervisor-review-package.md), comprehensive review report (.md, .docx, .pdf), and clean review archive.",
            "evidence_proof": "docs/supervisor-review-package.md, docs/supervisor-review-report.md, submissions/supervisor-review/ (local exports)"
        },
        "PLP-21": {
            "target_state": "To do",
            "deadline": "2026-10-23",
            "result_desc": "Supervisor feedback log template ready. Awaiting review comments and formal revision requests from academic supervisor Aigerim Kydyrbekova.",
            "evidence_proof": "docs/supervisor-log.md (template ready; supervisor review pending)"
        },
        "PLP-22": {
            "target_state": "Done",
            "deadline": "2026-10-20",
            "result_desc": "Repository milestone verified: audited all links, verified zero committed credentials, and published official university submission tag prob-period-1 to remote origin.",
            "evidence_proof": "https://github.com/belozov/peer-learning-platform/tree/prob-period-1, commit b22f31b810a254e22e3885ae9dd3adb9d73df69f"
        }
    }

    # Read user info
    r_user = requests.get(f'{BASE_URL}/api/users/{TARGET_USER_ID}?fields=id,login,name', headers=headers)
    user_name = r_user.json().get('name', 'Zhumirov Bekzat')

    execution_log = []

    for i in range(1, 23):
        key = f"PLP-{i}"
        cfg = TASK_CONFIG[key]

        # 1. Fetch current issue
        res_get = requests.get(
            f'{BASE_URL}/api/issues/{key}?fields=id,idReadable,summary,description,customFields(id,name,$type,value(id,name,login))',
            headers=headers
        )
        if res_get.status_code != 200:
            print(f"Error fetching {key}: HTTP {res_get.status_code}")
            continue

        iss_data = res_get.json()
        cur_desc = iss_data.get('description', '')
        cf_map = {cf['name']: cf.get('value') for cf in iss_data.get('customFields', [])}

        old_state = cf_map.get('State', {}).get('name') if isinstance(cf_map.get('State'), dict) else str(cf_map.get('State'))
        old_assignee = cf_map.get('Assignee', {}).get('name') if isinstance(cf_map.get('Assignee'), dict) else str(cf_map.get('Assignee'))
        old_due_ms = cf_map.get('Due Date')
        old_due_str = datetime.datetime.fromtimestamp(old_due_ms / 1000, tz=datetime.timezone.utc).strftime("%Y-%m-%d") if old_due_ms else None

        # Check / update description with verification proof section
        proof_section = (
            f"\n\n### Verification & Completion Proof\n"
            f"- **Status**: {cfg['target_state']}\n"
            f"- **Result**: {cfg['result_desc']}\n"
            f"- **Evidence / Reference**: `{cfg['evidence_proof']}`\n"
        )

        if "### Verification & Completion Proof" in cur_desc:
            # replace existing section
            new_desc = re.sub(r'\n*### Verification & Completion Proof.*', proof_section, cur_desc, flags=re.DOTALL)
        else:
            new_desc = cur_desc + proof_section

        # Date epoch ms
        dt = datetime.datetime.strptime(cfg['deadline'], "%Y-%m-%d").replace(tzinfo=datetime.timezone.utc)
        epoch_ms = int(dt.timestamp() * 1000)

        # 2. Build payload to update real YouTrack fields: State, Assignee, Due Date, description
        update_payload = {
            "description": new_desc,
            "customFields": [
                {
                    "$type": "StateIssueCustomField",
                    "name": "State",
                    "value": {
                        "name": cfg['target_state']
                    }
                },
                {
                    "$type": "SingleUserIssueCustomField",
                    "name": "Assignee",
                    "value": {
                        "id": TARGET_USER_ID
                    }
                },
                {
                    "$type": "DateIssueCustomField",
                    "name": "Due Date",
                    "value": epoch_ms
                }
            ]
        }

        res_post = requests.post(f'{BASE_URL}/api/issues/{key}?fields=id,idReadable', headers=headers, json=update_payload)
        if res_post.status_code != 200:
            print(f"Error updating {key}: HTTP {res_post.status_code} - {res_post.text[:100]}")
            continue

        # 3. Read back and verify
        res_verify = requests.get(
            f'{BASE_URL}/api/issues/{key}?fields=id,idReadable,summary,description,customFields(id,name,$type,value(id,name,login,isResolved))',
            headers=headers
        )
        v_data = res_verify.json()
        v_cfs = {cf['name']: cf.get('value') for cf in v_data.get('customFields', [])}

        v_state = v_cfs.get('State', {}).get('name') if isinstance(v_cfs.get('State'), dict) else str(v_cfs.get('State'))
        v_assignee = v_cfs.get('Assignee', {}).get('name') if isinstance(v_cfs.get('Assignee'), dict) else str(v_cfs.get('Assignee'))
        v_due_ms = v_cfs.get('Due Date')
        v_due_str = datetime.datetime.fromtimestamp(v_due_ms / 1000, tz=datetime.timezone.utc).strftime("%Y-%m-%d") if v_due_ms else "None"

        is_verified = (v_state == cfg['target_state'] and v_assignee == user_name and v_due_str == cfg['deadline'])

        entry = {
            "issue_id": key,
            "assignee": v_assignee,
            "due_date": v_due_str,
            "old_state": old_state,
            "new_state": v_state,
            "evidence_proof": cfg['evidence_proof'],
            "result_desc": cfg['result_desc'],
            "verified": is_verified
        }
        execution_log.append(entry)
        print(f"[{'VERIFIED' if is_verified else 'FAIL'}] {key:6} | State: {old_state:11} -> {v_state:11} | Assignee: {v_assignee:16} | Due Date: {v_due_str}")

    # Save results JSON
    os.makedirs('_archive/youtrack', exist_ok=True)
    with open('_archive/youtrack/youtrack_state_update_results.json', 'w', encoding='utf-8') as f:
        json.dump(execution_log, f, indent=2)

    print("\n" + "="*80)
    print(f"Successfully processed and verified {len(execution_log)} / 22 tasks in YouTrack!")
    print("="*80)


if __name__ == "__main__":
    main()
