import json
import re

with open('status_data.js', 'r', encoding='utf-8') as f:
    content = f.read()
    # Extract the JSON part: const statusData = [...];
    match = re.search(r'const statusData = (\[.*\]);', content)
    if match:
        data = json.loads(match.group(1))
        found = [s for s in data if s.get('Site ID') == 'PUT7034']
        if found:
            print(json.dumps(found[0], indent=2))
        else:
            print("Not found")
    else:
        print("Regex failed")
