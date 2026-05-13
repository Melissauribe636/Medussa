import requests
import urllib3
import json
urllib3.disable_warnings()

auth = ('104a|18itHcDMQ8NiLGiOxfOL', 'YS/R`Z8skEU@&6p-%/&[lS2;nwgsEnW@Y+mqTj?c')
url = 'https://104a-mx.teleows.com/adc-intg/api/rest/v1/Third-Party_OM_Integration/Mobile_API/mobile_api_NOC/cmdb_site'

body = {
    'start': 0, 
    'limit': 10, 
    'projectid': '563471D',
    'fields': ['site_id', 'siteid', 'site_name', 'name', 'latitude', 'longitude', 'parent_site']
}
r = requests.post(url, auth=auth, json=body, verify=False)
print("Response with fields:", json.dumps(r.json(), indent=2))
