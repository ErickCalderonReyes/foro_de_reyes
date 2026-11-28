import asyncio

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from ..services import entrevista_service, si_service, store, voz_service

router = APIRouter(prefix="/api", tags=["entrevista"])
_TAREAS: set[asyncio.Task] = set()


class RespuestaIn(BaseModel):
    pregunta_id: str
    respuesta: str = Field(max_length=2000)


class VozIn(BaseModel):
    texto: str = Field(min_length=1, max_length=1500)


def _exp_con_analisis(eid: str) -> dict:
    exp = store.obtener(eid)
    if not exp:
        raise HTTPException(404, "Expediente no encontrado")
    if not exp.get("analisis"):
        raise HTTPException(409, "Primero hay que analizar el expediente")
    return exp


@router.post("/expedientes/{eid}/entrevista")
def iniciar_entrevista(eid: str):
    exp = _exp_con_analisis(eid)
    preguntas = entrevista_service.generar_preguntas(exp)
    exp["entrevista"] = {"preguntas": preguntas, "respuestas": {}}
    return {"preguntas": preguntas, "voz": "elevenlabs" if voz_service.disponible() else "navegador"}


@router.post("/expedientes/{eid}/entrevista/responder")
async def responder(eid: str, body: RespuestaIn):
    exp = _exp_con_analisis(eid)
    ent = exp.get("entrevista") or {"preguntas": entrevista_service.generar_preguntas(exp), "respuestas": {}}
    exp["entrevista"] = ent
    pregunta = next((p for p in ent["preguntas"] if p["id"] == body.pregunta_id), None)
    if not pregunta:
        raise HTTPException(404, "Pregunta no encontrada")
    # Retro inmediata; si hay Super Intelligence, la mejora en segundo plano y el frontend la consulta
    retro = entrevista_service.evaluar_rapido(pregunta, body.respuesta)
    retro["pendiente"] = si_service.disponible()
    registro = {"respuesta": body.respuesta, "retro": retro}
    ent["respuestas"][pregunta["id"]] = registro
    if retro["pendiente"]:
        tarea = asyncio.create_task(_evaluar_en_segundo_plano(exp, pregunta, registro))
        _TAREAS.add(tarea)
        tarea.add_done_callback(_TAREAS.discard)
    return retro


async def _evaluar_en_segundo_plano(exp: dict, pregunta: dict, registro: dict):
    try:
        nueva = await asyncio.to_thread(entrevista_service.evaluar, exp, pregunta, registro["respuesta"])
        registro["retro"] = {**nueva, "pendiente": False}
    except Exception:  # noqa: BLE001
        registro["retro"]["pendiente"] = False


@router.get("/expedientes/{eid}/entrevista/respuestas/{pregunta_id}")
def ver_retro(eid: str, pregunta_id: str):
    exp = _exp_con_analisis(eid)
    registro = (exp.get("entrevista") or {}).get("respuestas", {}).get(pregunta_id)
    if not registro:
        raise HTTPException(404, "Respuesta no encontrada")
    return registro["retro"]


@router.post("/voz")
async def voz(body: VozIn):
    audio = await asyncio.to_thread(voz_service.sintetizar, body.texto)
    if not audio:
        raise HTTPException(503, "Voz de ElevenLabs no disponible")
    return Response(content=audio, media_type="audio/mpeg")
