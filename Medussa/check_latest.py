import requests
import urllib3
import json
urllib3.disable_warnings()

auth = ('104a|18itHcDMQ8NiLGiOxfOL', 'YS/R`Z8skEU@&6p-%/&[lS2;nwgsEnW@Y+mqTj?c')
url = 'https://104a-mx.teleows.com/adc-intg/api/rest/v1/Third-Party_OM_Integration/Mobile_API/mobile_api_NOC/cmdb_site'

# Check the LAST 100 records
body = {'start': 32000, 'limit': 100, 'projectid': '563471D'}
r = requests.post(url, auth=auth, json=body, verify=False)
data = r.json()
found = False
for res in data.get('results', []):
    if any(res.get(f) for f in ['site_id', 'siteid', 'id', 'keycode', 'name']):
        print(f"FOUND ONE! Keys: {res.keys()}")
        found = True
        break

if not found:
    print("Even the latest records don't have IDs.")
