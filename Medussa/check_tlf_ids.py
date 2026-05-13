import requests
import urllib3
import json
urllib3.disable_warnings()

auth = ('104a|18itHcDMQ8NiLGiOxfOL', 'YS/R`Z8skEU@&6p-%/&[lS2;nwgsEnW@Y+mqTj?c')
url = 'https://104a-mx.teleows.com/adc-intg/api/rest/v1/Third-Party_OM_Integration/Mobile_API/mobile_api_NOC/cmdb_site'

body = {'start': 0, 'limit': 100, 'projectid': 'TLF_project'}
r = requests.post(url, auth=auth, json=body, verify=False)
data = r.json()
found = False
for res in data.get('results', []):
    id_fields = ['site_id', 'siteid', 'id', 'keycode', 'name', 'site_name', 'sitename', 'code']
    for f in id_fields:
        if res.get(f):
            print(f"FOUND ONE in TLF! Field: {f}, Value: {res.get(f)}")
            found = True
            break
    if found: break

if not found:
    print("Even TLF project doesn't return IDs in this API.")
