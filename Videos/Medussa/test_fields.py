import requests
import urllib3
import json
urllib3.disable_warnings()

auth = ('104a|18itHcDMQ8NiLGiOxfOL', 'YS/R`Z8skEU@&6p-%/&[lS2;nwgsEnW@Y+mqTj?c')
url = 'https://104a-mx.teleows.com/adc-intg/api/rest/v1/Third-Party_OM_Integration/Mobile_API/mobile_api_NOC/cmdb_site'

body = {
    'start': 0, 
    'limit': 1, 
    'site_id': 'UU634',
    'fields': 'site_id,latitude,longitude,projectid'
}
r = requests.post(url, auth=auth, json=body, verify=False)
data = r.json()
if data.get('results'):
    print(json.dumps(data['results'][0], indent=2))
else:
    print("No results or error:", data)
