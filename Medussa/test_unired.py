import requests
import urllib3
urllib3.disable_warnings()

auth = ('104a|18itHcDMQ8NiLGiOxfOL', 'YS/R`Z8skEU@&6p-%/&[lS2;nwgsEnW@Y+mqTj?c')
url = 'https://104a-mx.teleows.com/adc-intg/api/rest/v1/Third-Party_OM_Integration/Mobile_API/mobile_api_NOC/cmdb_site'

pids = ['unired', 'UNIRED', 'unired_project', 'UNIRED_project', 'UNI', 'UNI_project', 'Unired_Project', 'Unired', 'UNIRED_Project']
for pid in pids:
    r = requests.post(url, auth=auth, json={'start': 0, 'limit': 1, 'projectid': pid}, verify=False)
    data = r.json()
    if 'total' in data and int(data.get('total', 0)) > 0:
        print(f'Found {pid}: {data["total"]} records')
    else:
        print(f'Not found {pid}')
