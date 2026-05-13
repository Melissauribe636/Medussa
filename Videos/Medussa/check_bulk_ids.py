import requests
import urllib3
import json
urllib3.disable_warnings()

auth = ('104a|18itHcDMQ8NiLGiOxfOL', 'YS/R`Z8skEU@&6p-%/&[lS2;nwgsEnW@Y+mqTj?c')
url = 'https://104a-mx.teleows.com/adc-intg/api/rest/v1/Third-Party_OM_Integration/Mobile_API/mobile_api_NOC/cmdb_site'

body = {'start': 0, 'limit': 1000, 'projectid': '563471D'}
r = requests.post(url, auth=auth, json=body, verify=False)
data = r.json()
count = 0
for res in data.get('results', []):
    if res.get('site_id') or res.get('siteid') or res.get('id'):
        count += 1
print(f"Found {count} records with ID out of {len(data.get('results', []))}")
