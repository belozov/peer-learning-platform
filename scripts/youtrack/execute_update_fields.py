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

    # 1. Parse deadlines from docs/youtrack-tasks.md
    with open('docs/youtrack-tasks.md', 'r', encoding='utf-8') as f:
        tasks_md = f.read()

    md_deadlines = {}
    pattern = r'\|\s*(?:\[)?\*\*(PLP-\d+)\*\*(?:\]\([^)]+\))?\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|'
    for match in re.finditer(pattern, tasks_md):
        t_id = match.group(1)
        deadline = match.group(4).strip()
        md_deadlines[t_id] = deadline

    # 2. Get user info
    r_user = requests.get(f'{BASE_URL}/api/users/{TARGET_USER_ID}?fields=id,login,name,email', headers=headers)
    user_data = r_user.json()
    print(f"Target Assignee: {user_data.get('name')} (login: {user_data.get('login')}, id: {user_data.get('id')})")

    # 3. Process each task PLP-1 to PLP-22
    results = []
    discrepancies = []

    for i in range(1, 23):
        key = f"PLP-{i}"
        planned_deadline = md_deadlines.get(key)

        if not planned_deadline:
            print(f"ERROR: No planned deadline found in docs/youtrack-tasks.md for {key}")
            continue

        # Fetch current issue to inspect description and existing customFields
        get_res = requests.get(
            f'{BASE_URL}/api/issues/{key}?fields=id,idReadable,summary,description,customFields(id,name,$type,value(id,name,login))',
            headers=headers
        )
        if get_res.status_code != 200:
            print(f"ERROR: Failed to fetch {key} (HTTP {get_res.status_code})")
            results.append({
                'issue_id': key,
                'assignee': 'N/A',
                'due_date': 'N/A',
                'verified': False,
                'error': f"Fetch failed: HTTP {get_res.status_code}"
            })
            continue

        issue_data = get_res.json()
        desc = issue_data.get('description', '')

        # Check deadline in description
        m_desc = re.search(r'\*\*Milestone Deadline\*\*:\s*([^\n\r]+)', desc)
        desc_deadline = m_desc.group(1).strip() if m_desc else "None"

        if desc_deadline != planned_deadline:
            discrepancies.append({
                'issue_id': key,
                'planned_in_md': planned_deadline,
                'in_description': desc_deadline,
                'note': 'Planned deadline in docs/youtrack-tasks.md takes precedence for Due Date field'
            })
            print(f"Notice: Discrepancy for {key}: MD planned={planned_deadline} vs Description={desc_deadline}")

        # Compute epoch ms for Due Date (UTC 00:00:00)
        dt = datetime.datetime.strptime(planned_deadline, "%Y-%m-%d").replace(tzinfo=datetime.timezone.utc)
        epoch_ms = int(dt.timestamp() * 1000)

        # Build update payload
        update_payload = {
            "customFields": [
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

        post_res = requests.post(
            f'{BASE_URL}/api/issues/{key}?fields=id,idReadable,summary,description,customFields(id,name,$type,value(id,name,login))',
            headers=headers,
            json=update_payload
        )

        if post_res.status_code != 200:
            print(f"ERROR: Failed to update {key} (HTTP {post_res.status_code}): {post_res.text[:100]}")
            results.append({
                'issue_id': key,
                'assignee': 'N/A',
                'due_date': 'N/A',
                'verified': False,
                'error': f"Update failed: HTTP {post_res.status_code}"
            })
            continue

        # 4. Verification: Read back through API
        verify_res = requests.get(
            f'{BASE_URL}/api/issues/{key}?fields=id,idReadable,summary,customFields(id,name,$type,value(id,name,login))',
            headers=headers
        )
        if verify_res.status_code != 200:
            results.append({
                'issue_id': key,
                'assignee': 'N/A',
                'due_date': 'N/A',
                'verified': False,
                'error': f"Re-read verification failed: HTTP {verify_res.status_code}"
            })
            continue

        verified_data = verify_res.json()
        cf_map = {cf['name']: cf.get('value') for cf in verified_data.get('customFields', [])}

        # Check Assignee
        assignee_val = cf_map.get('Assignee')
        assignee_name = assignee_val.get('name') if isinstance(assignee_val, dict) else str(assignee_val)
        assignee_id = assignee_val.get('id') if isinstance(assignee_val, dict) else None
        assignee_ok = (assignee_id == TARGET_USER_ID or assignee_name == user_data.get('name'))

        # Check Due Date
        due_date_ms = cf_map.get('Due Date')
        if due_date_ms:
            # Convert ms back to YYYY-MM-DD UTC
            saved_date_str = datetime.datetime.fromtimestamp(due_date_ms / 1000, tz=datetime.timezone.utc).strftime("%Y-%m-%d")
        else:
            saved_date_str = "None"

        date_ok = (saved_date_str == planned_deadline)

        verified_ok = assignee_ok and date_ok
        status_label = "Verified" if verified_ok else "Verification Failed"

        results.append({
            'issue_id': key,
            'assignee': assignee_name,
            'due_date': saved_date_str,
            'expected_date': planned_deadline,
            'verified': verified_ok,
            'status_label': status_label
        })

        print(f"[{status_label}] {key} | Assignee: {assignee_name} | Due Date: {saved_date_str} (Expected: {planned_deadline})")

    # Summary
    print("\n" + "="*80)
    print(f"TOTAL TASKS PROCESSED: {len(results)}")
    print(f"SUCCESSFULLY VERIFIED: {sum(1 for r in results if r['verified'])} / {len(results)}")
    print("="*80)

    # Save results JSON
    os.makedirs('_archive/youtrack', exist_ok=True)
    with open('_archive/youtrack/youtrack_field_update_results.json', 'w', encoding='utf-8') as out_f:
        json.dump({
            'user': user_data,
            'results': results,
            'discrepancies': discrepancies
        }, out_f, indent=2)

    print("Results written to _archive/youtrack/youtrack_field_update_results.json")


if __name__ == "__main__":
    main()
