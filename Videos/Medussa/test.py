import requests, json
from requests.auth import HTTPBasicAuth
import urllib3
urllib3.disable_warnings()

auth = HTTPBasicAuth("104a|18itHcDMQ8NiLGiOxfOL", "YS/R`Z8skEU@&6p-%/&[lS2;nwgsEnW@Y+mqTj?c")
url = "https://104a-mx.teleows.com/adc-intg/api/rest/v1/Third-Party_OM_Integration/Mobile_API/mobile_api_NOC/tt_troubleticket"
body = {"start": 0, "limit": 1}
r = requests.post(url, auth=auth, json=body, verify=False)
data = r.json()
with open("test_api_tt.json", "w") as f:
    json.dump(data, f, indent=2)
print("Done")
