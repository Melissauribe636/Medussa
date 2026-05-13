import requests
import urllib3
import json
urllib3.disable_warnings()

auth = ('104a|18itHcDMQ8NiLGiOxfOL', 'YS/R`Z8skEU@&6p-%/&[lS2;nwgsEnW@Y+mqTj?c')
url = 'https://104a-mx.teleows.com/adc-intg/api/rest/v1/Third-Party_OM_Integration/Mobile_API/mobile_api_NOC/tt_troubleticket'

# Try filtering by ticketstate
body = {
    'start': 0, 
    'limit': 5, 
    'projectid': '563471D', 
    'ticketstate': 'running'
}
r = requests.post(url, auth=auth, json=body, verify=False)
print(f"Total with ticketstate='running': {r.json().get('total')}")

# Try filtering by ticketstatus
body = {
    'start': 0, 
    'limit': 5, 
    'projectid': '563471D', 
    'ticketstatus': 'running'
}
r = requests.post(url, auth=auth, json=body, verify=False)
print(f"Total with ticketstatus='running': {r.json().get('total')}")
