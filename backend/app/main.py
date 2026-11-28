import os

from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402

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

app.include_router(health.router)
app.include_router(expedientes.router)
app.include_router(entrevista.router)
