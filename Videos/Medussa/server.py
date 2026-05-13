import http.server
import socketserver
import subprocess
import os
import json
import sys
from datetime import datetime
from socketserver import ThreadingMixIn

PORT = 5173

# Clase para permitir que el servidor maneje múltiples solicitudes simultáneamente (con hilos)
# Esto es CRUCIAL para que el mapa pueda cargar archivos mientras la API se está actualizando.
class ThreadedHTTPServer(ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True

class CustomHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # Desactivar caché de manera agresiva
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

    def do_GET(self):
        # Limpiar la ruta para ignorar parámetros de consulta (ej: /sync?t=123)
        clean_path = self.path.split('?')[0]
        
        if clean_path == '/sync':
            self.handle_sync()
        elif clean_path == '/last-sync':
            self.get_last_sync()
        else:
            # Imprimir actividad en consola (solo para archivos principales)
            if not self.path.endswith(('.js', '.css', '.png', '.jpg', '.ico', '.woff2')):
                print(f"[{datetime.now().strftime('%H:%M:%S')}] Solicitud: {self.path}")
            super().do_GET()

    def handle_sync(self):
        try:
            print(f"\n[{datetime.now().strftime('%H:%M:%S')}] >>> INICIANDO ACTUALIZACIÓN API (Esto puede tardar 2-3 min) <<<")
            
            # Ejecutar fetch_api_data.py
            # Usamos sys.executable para asegurar que usamos el mismo python
            process = subprocess.run([sys.executable, 'fetch_api_data.py'], 
                                   capture_output=True, text=True, encoding='utf-8', errors='replace')
            
            if process.returncode == 0:
                now_str = datetime.now().strftime("%I:%M %p")
                print(f"[{datetime.now().strftime('%H:%M:%S')}] >>> ACTUALIZACIÓN COMPLETADA EXITOSAMENTE <<<")
                
                # Guardar la última sincronización en un archivo
                sync_info = {"time": now_str, "timestamp": datetime.now().timestamp()}
                with open('last_sync.json', 'w') as f:
                    json.dump(sync_info, f)

                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                response = {
                    "status": "success",
                    "time": now_str,
                    "summary": "Datos actualizados correctamente."
                }
                self.wfile.write(json.dumps(response).encode())
            else:
                print(f"[{datetime.now().strftime('%H:%M:%S')}] ERROR en fetch_api_data.py (Code: {process.returncode})")
                print(f"STDOUT: {process.stdout[-500:]}")
                print(f"STDERR: {process.stderr[-500:]}")
                
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                response = {
                    "status": "error",
                    "message": "Error al ejecutar fetch_api_data.py. Revise la consola del servidor."
                }
                self.wfile.write(json.dumps(response).encode())
        except Exception as e:
            print(f"Error crítico en /sync: {str(e)}")
            self.send_response(500)
            self.end_headers()
            self.wfile.write(json.dumps({"status": "error", "message": str(e)}).encode())

    def get_last_sync(self):
        try:
            if os.path.exists('last_sync.json'):
                with open('last_sync.json', 'r') as f:
                    data = json.load(f)
            else:
                data = {"time": "Desconocida", "timestamp": 0}
            
            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps(data).encode())
        except:
            self.send_response(500)
            self.end_headers()

# Iniciar servidor con soporte multihilo
print(f"\n" + "="*50)
print(f"   MEDUSSA DASHBOARD - SERVIDOR MULTIHILO")
print(f"="*50)
print(f"URL: http://localhost:{PORT}")
print(f"Directorio: {os.getcwd()}")
print(f"Caché: DESACTIVADA (no-store)")
print(f"Hilos: ACTIVADOS (soporta /sync en segundo plano)")
print(f"="*50 + "\n")

try:
    with ThreadedHTTPServer(("", PORT), CustomHandler) as httpd:
        httpd.serve_forever()
except KeyboardInterrupt:
    print("\nServidor detenido por el usuario.")
except Exception as e:
    print(f"\nError al iniciar el servidor: {e}")
