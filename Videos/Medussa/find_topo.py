import json
import re

with open('data.js', 'r', encoding='utf-8') as f:
    content = f.read()
    match = re.search(r'const siteData = (\[.*\]);', content)
    if match:
        data = json.loads(match.group(1))
        # Search for PUT7034 OR the coordinates 1.2009, -76.6258
        found_by_id = [s for s in data if s.get('Site ID') == 'PUT7034']
        found_by_coord = [s for s in data if abs(s.get('Latitude', 0) - 1.2009) < 0.001]
        
        print("By ID:", json.dumps(found_by_id, indent=2))
        print("By Coord:", json.dumps(found_by_coord, indent=2))
    else:
        print("Regex failed")
