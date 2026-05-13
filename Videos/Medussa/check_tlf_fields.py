import requests
import urllib3
import json
urllib3.disable_warnings()

auth = ('104a|18itHcDMQ8NiLGiOxfOL', 'YS/R`Z8skEU@&6p-%/&[lS2;nwgsEnW@Y+mqTj?c')
url = 'https://104a-mx.teleows.com/adc-intg/api/rest/v1/Third-Party_OM_Integration/Mobile_API/mobile_api_NOC/cmdb_site'

body = {'start': 0, 'limit': 5, 'projectid': 'TLF_project'}
r = requests.post(url, auth=auth, json=body, verify=False)
data = r.json()
for i, res in enumerate(data.get('results', [])):
    print(f"Record {i}:")
    for k, v in res.items():
        print(f"  {k}: {v}")
