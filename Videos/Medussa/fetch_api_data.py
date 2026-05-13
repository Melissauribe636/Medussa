import requests
import json
import urllib3
import os
import time

# Desactivar advertencias de SSL
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

# Configuración API
BASE_URL = "https://104a-mx.teleows.com/adc-intg/api/rest/v1/Third-Party_OM_Integration/Mobile_API/mobile_api_NOC"
AUTH = ('104a|18itHcDMQ8NiLGiOxfOL', 'YS/R`Z8skEU@&6p-%/&[lS2;nwgsEnW@Y+mqTj?c')
PROJECT_ID = '563471D'  # UNIRED

MAX_RECORDS = 100000
MAX_RETRIES = 5
TIMEOUT = 60

def fetch_api(endpoint, projectid=PROJECT_ID, extra_params=None):
    """Obtiene datos de la API de OWS con paginación y reintentos."""
    all_results = []
    start = 0
    limit = 1000
    total = 1

    print(f"Consultando API: {endpoint} (Project: {projectid})...", flush=True)
    
    while start < total:
        payload = {
            "start": start,
            "limit": limit,
            "projectid": projectid
        }
        if extra_params:
            payload.update(extra_params)
        
        success = False
        for attempt in range(1, MAX_RETRIES + 1):
            try:
                response = requests.post(
                    f"{BASE_URL}/{endpoint}",
                    auth=AUTH,
                    json=payload,
                    verify=False,
                    timeout=TIMEOUT
                )
                response.raise_for_status()
                data = response.json()
                
                total = data.get('total', 0)
                results = data.get('results', [])
                all_results.extend(results)
                
                print(f"  -> {len(all_results)}/{total} registros obtenidos...", flush=True)
                success = True
                break
                
            except Exception as e:
                print(f"  [WARN] Intento {attempt}/{MAX_RETRIES} falló para {endpoint}: {e}", flush=True)
                if attempt < MAX_RETRIES:
                    wait = 10 * attempt # Espera incremental: 10s, 20s, 30s...
                    print(f"  [WAIT] Error de red. Reintentando en {wait}s...", flush=True)
                    time.sleep(wait)
                else:
                    print(f"  [ERROR] Todos los intentos fallaron para {endpoint}.", flush=True)
        
        if not success:
            break
            
        if not data.get('results') or len(all_results) >= total:
            break
            
        if len(all_results) >= MAX_RECORDS:
            print(f"  [WARN] Límite de seguridad alcanzado ({MAX_RECORDS} registros).", flush=True)
            break
            
        start += limit
        
    return all_results

def process_data(site_api_data, tt_api_data):
    """Procesa los datos para generar archivos JS."""
    topology = []
    backlog = []
    
    # ═══════════════════════════════════════════════════════════════
    # PASO 1: Construir mapa de sitios CMDB: site_id -> {lat, lon, city, site_name}
    # ═══════════════════════════════════════════════════════════════
    cmdb_by_id = {}      # site_id -> {lat, lon, city_name, site_name}
    cmdb_by_coord = {}   # (lat, lon) -> {site_id, site_name, city_name}
    
    for item in site_api_data:
        lat = item.get('latitude')
        lon = item.get('longitude')
        sid = item.get('site_id') or item.get('siteid')
        sname = item.get('site_name') or item.get('sitename')
        city = item.get('city_name')
        
        if sid:
            is_das = (item.get('morphology') == 'DAS' or 
                      item.get('site_type') == 'DAS' or 
                      'DAS' in (item.get('site_name') or '') or
                      'INDOOR' in (item.get('site_name') or '').upper())
            cmdb_by_id[sid] = {
                'lat': float(lat) if lat else None,
                'lon': float(lon) if lon else None,
                'city_name': city,
                'site_name': sname,
                'is_das': is_das,
                'proveedor': item.get('porveedor') or item.get('proveedor') or item.get('customer_supplier') or 'N/A'
            }
        
        if lat and lon:
            key = (round(float(lat), 5), round(float(lon), 5))
            cmdb_by_coord[key] = {
                'site_id': sid,
                'site_name': sname,
                'city_name': city
            }
    
    # ═══════════════════════════════════════════════════════════════
    # PASO 2: Construir mapa de identidad desde tickets
    #         (lat, lon) -> (site_id, site_name)
    # ═══════════════════════════════════════════════════════════════
    ticket_identity_by_coord = {}
    
    for tt in tt_api_data:
        lat = tt.get('latitude')
        lon = tt.get('longitude')
        sid = tt.get('siteid')
        sname = tt.get('sitename')
        
        # Extraer ID de deviceid si falta (ej: "PUT7034:4G" -> "PUT7034")
        if not sid:
            devid = tt.get('deviceid')
            if devid and ':' in devid:
                sid = devid.split(':')[0]

        if lat and lon and sid:
            key = (round(float(lat), 5), round(float(lon), 5))
            if key not in ticket_identity_by_coord:
                ticket_identity_by_coord[key] = (sid, sname)

    # ═══════════════════════════════════════════════════════════════
    # PASO 3: Procesar Tickets (Backlog)
    #         Enriquecer con coordenadas del CMDB cuando falten
    # ═══════════════════════════════════════════════════════════════
    for tt in tt_api_data:
        lat = tt.get('latitude')
        lon = tt.get('longitude')
        sid = tt.get('siteid')
        sname = tt.get('sitename')
        
        # Extraer ID de deviceid si falta
        if not sid:
            devid = tt.get('deviceid')
            if devid and ':' in devid:
                sid = devid.split(':')[0]
        
        # Si sigue faltando, buscar por coordenadas
        if not sid and lat and lon:
            key = (round(float(lat), 5), round(float(lon), 5))
            found = ticket_identity_by_coord.get(key)
            if found:
                sid, sname = found
            
        if not sid:
            continue
        
        # *** ENRIQUECIMIENTO: Si el ticket no tiene coordenadas, buscar en CMDB ***
        if (not lat or not lon or float(lat) == 0 or float(lon) == 0) and sid in cmdb_by_id:
            cmdb_info = cmdb_by_id[sid]
            if cmdb_info['lat'] and cmdb_info['lon']:
                lat = cmdb_info['lat']
                lon = cmdb_info['lon']
        
        # Municipio: primero del CMDB por ID, luego por coordenadas
        city = "Desconocido"
        if sid in cmdb_by_id and cmdb_by_id[sid].get('city_name'):
            city = cmdb_by_id[sid]['city_name']
        elif lat and lon:
            key = (round(float(lat), 5), round(float(lon), 5))
            cmdb_info = cmdb_by_coord.get(key)
            if cmdb_info and cmdb_info.get('city_name'):
                city = cmdb_info['city_name']
        
        # Site Name: usar el de la API de tickets, o buscar en CMDB
        if not sname or sname == sid:
            if sid in cmdb_by_id and cmdb_by_id[sid].get('site_name'):
                sname = cmdb_by_id[sid]['site_name']
            else:
                sname = sid
        
        # Listas de alarmas según la tabla del usuario
        alarms_total = [
            "(Comtor)S1ap Link Down", "S1ap Link Down", "All Cell Unavailable",
            "All UMTS Cell Unavailable", "UtranCell_ServiceUnavailable", "NodeB Unavailable",
            "5G Downlink Traffic Volume DU operator DU operator GB Zero", "gNodeB Out of Service", "5G Out of Service"
        ]
        alarms_parcial = [
            "Cell Unavailable", "NR Cell Unavailable", "UMTS Cell Unavailable",
            "Board Hardware Fault", "Corte AC", "Mains Input Out of Range",
            "BBU Board Maintenance Link Failure", "UtranCell_NbapMessageFailure"
        ]
        
        # Determinar impacto/color según la tabla
        alarm_name = tt.get('alarmname') or tt.get('alarm_name') or "Falla de Red"
        is_das = sid in cmdb_by_id and cmdb_by_id[sid].get('is_das', False) # O chequear si el ticket dice DAS
        
        if is_das:
            alarm_color = "Rojo"
            status_label = "Indoor - Falla"
        elif any(a in alarm_name for a in alarms_total):
            alarm_color = "Naranja"
            status_label = f"{tt.get('network', 'RAN')}-{tt.get('deviceid', '').split(':')[-1] if tt.get('deviceid') else '?'} - Total"
        elif any(a in alarm_name for a in alarms_parcial):
            alarm_color = "Amarillo"
            status_label = f"{tt.get('network', 'RAN')}-{tt.get('deviceid', '').split(':')[-1] if tt.get('deviceid') else '?'} - Parcial"
        elif "NE Is Disconnected" in alarm_name:
            alarm_color = "Gris"
            status_label = "Desconectado"
        else:
            # Fallback
            impact = tt.get('impact', '')
            if impact in ('Crítica', 'Alto'):
                alarm_color = "Naranja"
                status_label = "Total"
            else:
                alarm_color = "Amarillo"
                status_label = "Parcial"
        
        ticket = {
            "Site ID": sid,
            "Site Name": sname,
            "Status": status_label,
            "AlarmColor": alarm_color,
            "AlarmName": alarm_name,
            "Type": tt.get('network') or "Movil",
            "TicketType": tt.get('type') or "",
            "Ticket ID": tt.get('ticketid') or tt.get('orderid') or "N/A",
            "cm": tt.get('cm') or "",
            "Latitude": float(lat) if lat else 0,
            "Longitude": float(lon) if lon else 0,
            "Ciudad": city,
            "Proveedor": tt.get('porveedor') or tt.get('proveedor') or tt.get('supplier') or (cmdb_by_id.get(sid, {}).get('proveedor') if sid in cmdb_by_id else "N/A"),
            "IsDAS": is_das
        }
        backlog.append(ticket)

    # ═══════════════════════════════════════════════════════════════
    # PASO 4: Procesar Sitios (Topología)
    #         Usar site_id y site_name directos del CMDB,
    #         enriquecer con ticket identity si no existen
    # ═══════════════════════════════════════════════════════════════
    for item in site_api_data:
        lat = item.get('latitude')
        lon = item.get('longitude')
        if lat is None or lon is None:
            continue
        
        key = (round(float(lat), 5), round(float(lon), 5))
        
        # Usar directamente los campos del CMDB
        sid = item.get('site_id') or item.get('siteid')
        sname = item.get('site_name') or item.get('sitename')
        
        # Si el CMDB no tiene site_id, intentar resolverlo por coordenadas desde tickets
        if not sid:
            ticket_info = ticket_identity_by_coord.get(key)
            if ticket_info:
                sid = ticket_info[0]
                if not sname:
                    sname = ticket_info[1]
        
        # Fallback final
        if not sid:
            sid = f"SITIO_{lat}_{lon}"
        if not sname:
            sname = sid
        
        site = {
            "Site ID": sid,
            "Site Name": sname,
            "Longitude": float(lon),
            "Latitude": float(lat),
            "Parent Site": item.get('parent_site') or None,
            "Transport Type": item.get('transport_type') or "TEM",
            "Carrier Name": "UNIRED",
            "Is Parent": not bool(item.get('parent_site')),
            "IsDAS": item.get('is_das', False) or "DAS" in str(sname).upper() or "DAS" in str(sid).upper() or "INDOOR" in str(sname).upper() or "INDOOR" in str(sid).upper(),
            "Municipio": item.get('city_name') or "Desconocido",
            "Proveedor": item.get('porveedor') or item.get('proveedor') or item.get('customer_supplier') or "N/A",
            "cm": item.get('cm') or ""
        }
        topology.append(site)
        
    return topology, backlog

def main():
    print("=== NOC DASHBOARD - API UNIRED (v3 - Robusta) ===", flush=True)
    
    # 1. Obtener tickets activos
    tt_data = fetch_api("tt_troubleticket", extra_params={"ticketstatus": "running"})
    
    # 2. Obtener todos los sitios
    site_data = fetch_api("cmdb_site")
    
    # ══ PROTECCIÓN: No sobrescribir si la API falló ══
    if not tt_data and not site_data:
        print("\n[ERROR] Ambas APIs fallaron. No se actualizan los archivos.", flush=True)
        return
    
    if not site_data:
        print("\n[WARN] cmdb_site falló. Solo se actualiza status_data.js.", flush=True)
    
    if not tt_data:
        print("\n[WARN] tt_troubleticket falló. Solo se actualiza data.js.", flush=True)
    
    # 3. Procesar
    topology, backlog = process_data(site_data, tt_data)
    
    print(f"\nResultados finales:")
    print(f"- Topología: {len(topology)} sitios")
    print(f"- Backlog: {len(backlog)} tickets")
    
    # 4. Guardar data.js (Topología) — solo si hay datos
    if topology:
        with open('data.js', 'w', encoding='utf-8') as f:
            f.write(f"var siteData = {json.dumps(topology)};\n")
        print("[OK] data.js actualizado.", flush=True)
    else:
        print("[SKIP] data.js NO actualizado (0 sitios).", flush=True)
    
    # 5. Guardar status_data.js (Backlog) — solo si hay datos
    if backlog:
        with open('status_data.js', 'w', encoding='utf-8') as f:
            f.write(f"var statusData = {json.dumps(backlog)};\n")
        print("[OK] status_data.js actualizado.", flush=True)
    else:
        print("[SKIP] status_data.js NO actualizado (0 tickets).", flush=True)
    
    print("\n[DONE] Proceso completado.")

if __name__ == "__main__":
    main()
