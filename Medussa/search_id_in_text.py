import requests
import urllib3
import json
urllib3.disable_warnings()

auth = ('104a|18itHcDMQ8NiLGiOxfOL', 'YS/R`Z8skEU@&6p-%/&[lS2;nwgsEnW@Y+mqTj?c')
url = 'https://104a-mx.teleows.com/adc-intg/api/rest/v1/Third-Party_OM_Integration/Mobile_API/mobile_api_NOC/cmdb_site'

target_id = 'MLB_TBOY_510585'
body = {'start': 0, 'limit': 1, 'site_id': target_id}
r = requests.post(url, auth=auth, json=body, verify=False)
text = r.text
if target_id in text:
    print(f"Found {target_id} in response text!")
    # Find which field it belongs to
    data = r.json()
    res = data.get('results', [])[0]
    for k, v in res.items():
        if str(v) == target_id:
            print(f"  Field: {k}")
else:
    print(f"NOT found {target_id} in response body!")
    # Check if it's in a hidden field or header?
    print("Response keys:", r.json().keys())
