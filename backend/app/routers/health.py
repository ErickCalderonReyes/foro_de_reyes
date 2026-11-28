from fastapi import APIRouter

from ..services import si_service, voz_service
from ..sources import CONECTORES

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health")
def health():
    return {
        "status": "ok",
        "servicio": "SI for Visa",
        "super_intelligence": "conectada" if si_service.disponible() else "modo respaldo",
        "voz": "elevenlabs" if voz_service.disponible() else "navegador",
        "sistemas": [{"clave": c.clave, "nombre": c.nombre} for c in CONECTORES.values()],
    }
