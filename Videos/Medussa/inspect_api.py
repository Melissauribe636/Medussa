import requests
import json
import urllib3

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

BASE_URL = "https://104a-mx.teleows.com/adc-intg/api/rest/v1/Third-Party_OM_Integration/Mobile_API/mobile_api_NOC"
AUTH = ('104a|18itHcDMQ8NiLGiOxfOL', 'YS/R`Z8skEU@&6p-%/&[lS2;nwgsEnW@Y+mqTj?c')
PROJECT_ID = '563471D'

def check_site(sid_to_find):
    payload = {
        "start": 0,
        "limit": 100,
        "projectid": PROJECT_ID
    }
    response = requests.post(f"{BASE_URL}/cmdb_site", auth=AUTH, json=payload, verify=False)
    data = response.json()
    print("Keys in CMDB record:", data['results'][0].keys() if data['results'] else "No results")
    
    # Search for PUT7034 in ALL fields of ALL results in this page
    for item in data.get('results', []):
        for k, v in item.items():
            if str(v) == sid_to_find:
                print(f"FOUND {sid_to_find} in field {k}!")
                print(json.dumps(item, indent=2))
                return

    print(f"{sid_to_find} not found in first 100 results.")

check_site("PUT7034")
