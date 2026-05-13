import requests
import urllib3
import json
urllib3.disable_warnings()

auth = ('104a|18itHcDMQ8NiLGiOxfOL', 'YS/R`Z8skEU@&6p-%/&[lS2;nwgsEnW@Y+mqTj?c')
url = 'https://104a-mx.teleows.com/adc-intg/api/rest/v1/Third-Party_OM_Integration/Mobile_API/mobile_api_NOC/tt_troubleticket'

body = {
    'start': 0, 
    'limit': 100, 
    'projectid': '563471D', 
    'network': 'Movil'
}
r = requests.post(url, auth=auth, json=body, verify=False)
data = r.json()
print(f"Total with network='Movil': {data.get('total')}")
found_with_id = 0
for res in data.get('results', []):
    if res.get('siteid'):
        found_with_id += 1

print(f"Found {found_with_id}/100 records with siteid using network='Movil'")
