import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.middleware.gzip import GZipMiddleware  # noqa: E402
from fastapi.responses import FileResponse  # noqa: E402

from .routers import entrevista, expedientes, health  # noqa: E402

app = FastAPI(title="SI for Visa", description="Prepara el DS-160 con Super Intelligence")

origenes = {os.getenv("FRONTEND_ORIGIN", "http://localhost:4200"), "http://localhost:4200", "http://127.0.0.1:4200"}
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(origenes),
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

# Comprime las respuestas (el JS de Angular baja de ~350 KB a ~90 KB): importante detrás de un túnel lento
app.add_middleware(GZipMiddleware, minimum_size=1000)

app.include_router(health.router)
app.include_router(expedientes.router)
app.include_router(entrevista.router)

# Si existe el build del frontend, el backend lo sirve en el mismo origen (para publicar con un solo enlace)
FRONT = Path(__file__).resolve().parents[2] / "frontend" / "dist" / "frontend" / "browser"
if FRONT.is_dir():
    @app.get("/{ruta:path}", include_in_schema=False)
    def spa(ruta: str):
        archivo = (FRONT / ruta).resolve()
        if ruta and archivo.is_file() and FRONT.resolve() in archivo.parents:
            return FileResponse(archivo)
        return FileResponse(FRONT / "index.html")
