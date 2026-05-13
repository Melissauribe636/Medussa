import requests
import urllib3
import socket

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

host = "104a-mx.teleows.com"
url = f"https://{host}/adc-intg/api/rest/v1/Third-Party_OM_Integration/Mobile_API/mobile_api_NOC/tt_troubleticket"

print(f"--- Probando conectividad con {host} ---")

try:
    print(f"1. Resolviendo DNS para {host}...")
    ip = socket.gethostbyname(host)
    print(f"   [OK] IP encontrada: {ip}")
except Exception as e:
    print(f"   [ERROR] No se pudo resolver DNS: {e}")

try:
    print(f"2. Probando conexión HTTPS (POST)...")
    payload = {"start": 0, "limit": 1, "projectid": "563471D"}
    auth = ('104a|18itHcDMQ8NiLGiOxfOL', 'YS/R`Z8skEU@&6p-%/&[lS2;nwgsEnW@Y+mqTj?c')
    
    response = requests.post(url, auth=auth, json=payload, verify=False, timeout=10)
    print(f"   [OK] Código de respuesta: {response.status_code}")
    print(f"   [OK] Datos recibidos: {str(response.json())[:100]}...")
except Exception as e:
    print(f"   [ERROR] Error en la conexión HTTPS: {e}")
