import json
import re

with open('status_data.js', 'r', encoding='utf-8') as f:
    content = f.read()
    match = re.search(r'const statusData = (\[.*\]);', content)
    if match:
        data = json.loads(match.group(1))
        found = [s for s in data if s.get('Site ID') == 'PUT7034' or s.get('Ticket ID') == 'CM-20260410-00001125']
        print(json.dumps(found, indent=2))
    else:
        print("Regex failed")
