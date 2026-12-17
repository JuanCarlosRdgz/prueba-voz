"""Crea archivos.json: la lista de lo que el teléfono descarga para usarse sin conexión.

Ejecútelo cada vez que cambie algún archivo de la aplicación:

    py herramientas/actualizar_lista.py
"""
import hashlib
import json
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
CARPETAS = ["css", "js", "motor", "modelo", "iconos"]
SUELTOS = ["index.html", "manifest.webmanifest"]

rutas = [RAIZ / nombre for nombre in SUELTOS]
for carpeta in CARPETAS:
    rutas += sorted(p for p in (RAIZ / carpeta).rglob("*") if p.is_file())

huella = hashlib.sha256()
archivos = []
for ruta in rutas:
    datos = ruta.read_bytes()
    relativa = ruta.relative_to(RAIZ).as_posix()
    huella.update(relativa.encode() + hashlib.sha256(datos).digest())
    archivos.append({"ruta": relativa, "bytes": len(datos)})

lista = {"version": "voz-" + huella.hexdigest()[:10], "archivos": archivos}
(RAIZ / "archivos.json").write_text(json.dumps(lista, indent=1, ensure_ascii=False), encoding="utf-8", newline="\n")
print(lista["version"], f"{sum(a['bytes'] for a in archivos) / 1e6:.1f} MB en {len(archivos)} archivos")
