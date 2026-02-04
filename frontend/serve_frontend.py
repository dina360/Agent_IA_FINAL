#!/usr/bin/env python3
"""
Serveur HTTP simple pour servir le frontend AGID
Utilise ce script au lieu d'ouvrir index.html directement
"""
import http.server
import socketserver
import os

PORT = 8000
DIRECTORY = "."

class MyHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)
    
    def end_headers(self):
        # Ajouter headers CORS
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        super().end_headers()

if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    
    print("=" * 70)
    print("🌐 Serveur Frontend AGID")
    print("=" * 70)
    print(f"📍 URL: http://localhost:{PORT}")
    print(f"📂 Dossier: {os.getcwd()}")
    print("=" * 70)
    print("\n✅ Serveur démarré. Ouvre http://localhost:8000 dans ton navigateur")
    print("⚠️  Appuie sur Ctrl+C pour arrêter\n")
    
    with socketserver.TCPServer(("", PORT), MyHTTPRequestHandler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n\n⚠️  Serveur arrêté")