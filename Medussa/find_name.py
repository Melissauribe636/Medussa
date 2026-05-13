import requests
import urllib3
import json
urllib3.disable_warnings()

auth = ('104a|18itHcDMQ8NiLGiOxfOL', 'YS/R`Z8skEU@&6p-%/&[lS2;nwgsEnW@Y+mqTj?c')
url = 'https://104a-mx.teleows.com/adc-intg/api/rest/v1/Third-Party_OM_Integration/Mobile_API/mobile_api_NOC/cmdb_site'

body = {'start': 0, 'limit': 100, 'projectid': '563471D'}
r = requests.post(url, auth=auth, json=body, verify=False)
data = r.json()
for i, res in enumerate(data.get('results', [])):
    name = res.get('site_name') or res.get('sitename') or res.get('name')
    if name:
        print(f"Record {i} name: {name}")
        print(json.dumps(res, indent=2))
        break
else:
    print("No record found with a name field")
