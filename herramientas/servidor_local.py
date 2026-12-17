"""Abre la prueba en esta computadora, para revisarla antes de publicarla.

    py herramientas/servidor_local.py

Después abra http://localhost:8080 en Chrome o Edge.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent


class Manejador(SimpleHTTPRequestHandler):
    # Windows a veces asigna mal estos tipos, y el navegador los exige correctos.
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".wasm": "application/wasm",
        ".json": "application/json",
        ".webmanifest": "application/manifest+json",
        ".onnx": "application/octet-stream",
    }

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    servidor = ThreadingHTTPServer(("127.0.0.1", 8080), partial(Manejador, directory=str(RAIZ)))
    print("Abra http://localhost:8080  (Ctrl+C para cerrar)")
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        pass
