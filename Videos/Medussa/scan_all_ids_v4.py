import requests
import urllib3
import json
import sys
urllib3.disable_warnings()

auth = ('104a|18itHcDMQ8NiLGiOxfOL', 'YS/R`Z8skEU@&6p-%/&[lS2;nwgsEnW@Y+mqTj?c')
url = 'https://104a-mx.teleows.com/adc-intg/api/rest/v1/Third-Party_OM_Integration/Mobile_API/mobile_api_NOC/cmdb_site'

start = 0
limit = 500
total = 1 
found = False

while start < total:
    body = {'start': start, 'limit': limit, 'projectid': '563471D'}
    print(f"Requesting start={start}...", flush=True)
    try:
        r = requests.post(url, auth=auth, json=body, verify=False, timeout=30)
        if r.status_code != 200:
            print(f"Error {r.status_code}: {r.text}", flush=True)
            break
        data = r.json()
        total = data.get('total', 0)
        results = data.get('results', [])
        print(f"Fetched {len(results)} records, total is {total}", flush=True)
        for res in results:
            id_fields = ['site_id', 'siteid', 'id', 'keycode', 'name', 'site_name', 'sitename', 'code']
            for f in id_fields:
                if res.get(f):
                    print(f"FOUND ONE! Field: {f}, Value: {res.get(f)}", flush=True)
                    found = True
                    break
            if found: break
        if found: break
    except Exception as e:
        print(f"Request failed: {e}", flush=True)
        break
    start += limit

if not found:
    print(f"Finished checking. Total processed: {start}", flush=True)
