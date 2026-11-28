import asyncio
import random
from datetime import datetime

from fastapi import APIRouter, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel

from ..models.schemas import ExpedienteIn
from ..services import ds160_service, export_service, pdf_service, si_service, store
from ..sources import CONECTORES, ORDEN
from ..sources.base import persona_demo, personas_demo

router = APIRouter(prefix="/api", tags=["expedientes"])

MAX_ARCHIVO = 15 * 1024 * 1024
_TAREAS: set[asyncio.Task] = set()


def _exp(eid: str) -> dict:
    exp = store.obtener(eid)
    if not exp:
        raise HTTPException(404, "Expediente no encontrado")
    return exp


def _publico(exp: dict) -> dict:
    return {**exp, "sistemas": [{"clave": c.clave, "nombre": c.nombre, "descripcion": c.descripcion}
                                for c in CONECTORES.values()]}


@router.get("/demo/personas")
def demo_personas():
    return personas_demo()


@router.post("/expedientes")
def crear_expediente(body: ExpedienteIn):
    exp = store.crear(body.nombre, body.curp)
    if body.consultar:
        for clave in ORDEN:
            exp["consultas"][clave] = CONECTORES[clave].consultar(exp["curp"])
    return _publico(exp)


@router.get("/expedientes/{eid}")
def ver_expediente(eid: str):
    return _publico(_exp(eid))


@router.post("/expedientes/{eid}/consultas/{sistema}")
async def consultar_sistema(eid: str, sistema: str):
    exp = _exp(eid)
    if sistema not in CONECTORES:
        raise HTTPException(404, "Sistema desconocido")
    # Latencia simulada para que la consulta en vivo se vea real
    await asyncio.sleep(random.uniform(0.6, 1.4))
    resultado = CONECTORES[sistema].consultar(exp["curp"])
    exp["consultas"][sistema] = resultado
    return resultado


@router.post("/expedientes/{eid}/documentos")
async def subir_documentos(eid: str, archivos: list[UploadFile]):
    exp = _exp(eid)
    leidos, no_leidos, pendientes = [], [], []
    for a in archivos:
        contenido = await a.read()
        if len(contenido) > MAX_ARCHIVO:
            no_leidos.append({"archivo": a.filename, "motivo": "Archivo mayor a 15 MB"})
            continue
        pendientes.append((a.filename or "documento", contenido, a.content_type or ""))

    # Todos los documentos se leen en paralelo con Super Intelligence
    resultados = await asyncio.gather(*[
        asyncio.to_thread(si_service.leer_documento, contenido, tipo, nombre)
        for nombre, contenido, tipo in pendientes
    ])
    for (nombre, _, _), doc in zip(pendientes, resultados):
        if doc:
            exp["documentos"].append(doc)
            leidos.append(doc)
        else:
            no_leidos.append({"archivo": nombre,
                              "motivo": "No se pudo leer (sin conexión a Super Intelligence o formato no soportado)"})
    return {"leidos": leidos, "no_leidos": no_leidos}


@router.post("/expedientes/{eid}/analisis")
async def analizar(eid: str):
    exp = _exp(eid)
    for clave in ORDEN:  # por si alguien llama directo sin la consulta en vivo
        if clave not in exp["consultas"]:
            exp["consultas"][clave] = CONECTORES[clave].consultar(exp["curp"])

    documentos = list(exp["documentos"])
    origen_docs = "subidos"
    tipos = {d["tipo"] for d in documentos}
    persona = persona_demo(exp["curp"])
    if persona:
        # Completa con los documentos ficticios del expediente de demo que no se hayan subido
        extra = [{**d, "leido_con": "expediente de demostración"} for d in persona.get("documentos_demo", [])
                 if d["tipo"] not in tipos]
        if extra:
            documentos += extra
            origen_docs = "demo" if not exp["documentos"] else "mixto"

    analisis = ds160_service.construir_ds160(exp["nombre"], exp["curp"], exp["consultas"], documentos,
                                             capturas=exp.get("capturas"), capturas_fecha=exp.get("capturas_fecha"))
    # Conserva las alertas que la persona ya marcó como revisadas
    previas = {a["id"]: a["revisada"] for a in (exp.get("analisis") or {}).get("alertas", [])}
    for al in analisis["alertas"]:
        al["revisada"] = previas.get(al["id"], False)
    analisis["documentos"] = documentos
    analisis["origen_documentos"] = origen_docs
    # Respuesta inmediata con el resumen de respaldo; Super Intelligence redacta el suyo en segundo plano
    analisis["resumen"] = si_service.resumen_respaldo(analisis)
    analisis["resumen_pendiente"] = si_service.disponible()
    analisis["generado_en"] = datetime.now().astimezone().isoformat(timespec="seconds")
    exp["analisis"] = analisis
    exp["lista"] = False
    if analisis["resumen_pendiente"]:
        tarea = asyncio.create_task(_resumen_en_segundo_plano(analisis))
        _TAREAS.add(tarea)
        tarea.add_done_callback(_TAREAS.discard)
    return _publico(exp)


async def _resumen_en_segundo_plano(analisis: dict):
    try:
        analisis["resumen"] = await asyncio.to_thread(si_service.resumir, analisis)
    finally:
        analisis["resumen_pendiente"] = False


class CapturasIn(BaseModel):
    valores: dict[str, str]


@router.post("/expedientes/{eid}/capturas")
async def guardar_capturas(eid: str, body: CapturasIn):
    """La persona responde aquí mismo los datos que ninguna fuente tiene; se recalcula el DS-160."""
    exp = _exp(eid)
    capturas = exp.setdefault("capturas", {})
    fechas = exp.setdefault("capturas_fecha", {})
    ahora = datetime.now().astimezone().isoformat(timespec="seconds")
    for campo_id, valor in body.valores.items():
        valor = valor.strip()[:300]
        if valor:
            capturas[campo_id] = valor
            fechas[campo_id] = ahora
        else:
            capturas.pop(campo_id, None)
            fechas.pop(campo_id, None)
    return await analizar(eid)


@router.post("/expedientes/{eid}/alertas/{alerta_id}/revisar")
def revisar_alerta(eid: str, alerta_id: str, revisada: bool = True):
    exp = _exp(eid)
    if not exp["analisis"]:
        raise HTTPException(409, "Primero hay que analizar el expediente")
    for a in exp["analisis"]["alertas"]:
        if a["id"] == alerta_id:
            a["revisada"] = revisada
            if not revisada:
                exp["lista"] = False
            return a
    raise HTTPException(404, "Alerta no encontrada")


@router.post("/expedientes/{eid}/lista")
def marcar_lista(eid: str):
    exp = _exp(eid)
    if not exp["analisis"]:
        raise HTTPException(409, "Primero hay que analizar el expediente")
    pendientes = [a["titulo"] for a in exp["analisis"]["alertas"] if not a["revisada"]]
    if pendientes:
        raise HTTPException(409, {"mensaje": "Faltan alertas por revisar", "pendientes": pendientes})
    exp["lista"] = True
    return _publico(exp)


@router.get("/expedientes/{eid}/export.pdf")
def exportar_pdf(eid: str):
    exp = _exp(eid)
    if not exp["analisis"]:
        raise HTTPException(409, "Primero hay que analizar el expediente")
    data = pdf_service.a_pdf(exp)
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="DS160_{exp["curp"]}.pdf"'},
    )


@router.get("/expedientes/{eid}/export.docx")
def exportar_docx(eid: str):
    exp = _exp(eid)
    if not exp["analisis"]:
        raise HTTPException(409, "Primero hay que analizar el expediente")
    data = export_service.a_docx(exp)
    nombre = f'DS160_{exp["curp"]}.docx'
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{nombre}"'},
    )
