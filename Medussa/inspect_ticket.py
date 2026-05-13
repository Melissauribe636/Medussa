import requests
import json
import urllib3

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

BASE_URL = "https://104a-mx.teleows.com/adc-intg/api/rest/v1/Third-Party_OM_Integration/Mobile_API/mobile_api_NOC"
AUTH = ('104a|18itHcDMQ8NiLGiOxfOL', 'YS/R`Z8skEU@&6p-%/&[lS2;nwgsEnW@Y+mqTj?c')
PROJECT_ID = '563471D'

def check_ticket(sid_to_find):
    payload = {
        "start": 0,
        "limit": 100,
        "projectid": PROJECT_ID,
        "ticketstatus": "running"
    }
    response = requests.post(f"{BASE_URL}/tt_troubleticket", auth=AUTH, json=payload, verify=False)
    data = response.json()
    
    for item in data.get('results', []):
        if item.get('siteid') == sid_to_find or item.get('deviceid', '').startswith(sid_to_find):
            print(f"FOUND ticket for {sid_to_find}!")
            print(json.dumps(item, indent=2))
            return

    print(f"Ticket for {sid_to_find} not found in first 100.")

check_ticket("PUT7034")
