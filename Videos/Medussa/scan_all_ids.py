import requests
import urllib3
import json
urllib3.disable_warnings()

auth = ('104a|18itHcDMQ8NiLGiOxfOL', 'YS/R`Z8skEU@&6p-%/&[lS2;nwgsEnW@Y+mqTj?c')
url = 'https://104a-mx.teleows.com/adc-intg/api/rest/v1/Third-Party_OM_Integration/Mobile_API/mobile_api_NOC/cmdb_site'

start = 0
limit = 2000
total = 1 # temporary
found = False

while start < total:
    body = {'start': start, 'limit': limit, 'projectid': '563471D'}
    r = requests.post(url, auth=auth, json=body, verify=False)
    data = r.json()
    total = data.get('total', 0)
    results = data.get('results', [])
    for res in results:
        if res.get('site_id') or res.get('siteid') or res.get('id') or res.get('keycode') or res.get('name'):
            print(f"FOUND ONE! Keys: {res.keys()}")
            print(json.dumps(res, indent=2))
            found = True
            break
    if found: break
    start += limit
    print(f"Checked {start}/{total}...")

if not found:
    print("Checked all 32k records and NONE had an ID field populated.")
