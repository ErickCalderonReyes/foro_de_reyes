"""Llamadas a Super Intelligence (API de Claude) desde el backend.

Dos usos:
1. Leer documentos subidos (fotos o PDF) y extraer sus datos sin inventar nada.
2. Redactar el resumen del expediente para quien revisa, usando solo los campos y alertas ya calculados.

Si no hay llave o la llamada falla, todo cae a un modo de respaldo para que la demo nunca se rompa.
"""
import base64
import logging
import os
from typing import Literal

from pydantic import BaseModel, Field

log = logging.getLogger("si_service")

MODELO = os.getenv("SI_MODEL", "claude-opus-5-5")

TIPOS_IMAGEN = {"image/jpeg", "image/png", "image/gif", "image/webp"}


def disponible() -> bool:
    return bool(os.getenv("ANTHROPIC_API_KEY"))


def _cliente():
    from anthropic import Anthropic
    return Anthropic(timeout=60.0, max_retries=1)


class DatosDocumento(BaseModel):
    tipo: Literal["constancia_laboral", "estado_cuenta", "pasaporte", "ine", "otro"]
    fecha_documento: str | None = Field(None, description="Fecha del documento en formato AAAA-MM-DD, si aparece")
    titular: str | None = None
    empleador: str | None = None
    puesto: str | None = None
    fecha_ingreso: str | None = Field(None, description="AAAA-MM-DD")
    salario_mensual: str | None = None
    telefono_empleador: str | None = None
    ingreso_mensual: str | None = None
    saldo_promedio: str | None = None
    numero_pasaporte: str | None = None
    fecha_vencimiento: str | None = Field(None, description="AAAA-MM-DD")
    domicilio: str | None = None


PROMPT_DOCUMENTO = (
    "Eres el lector de documentos de un asistente que prepara el formulario DS-160 de visa B1/B2. "
    "Lee el documento adjunto y clasifícalo (constancia_laboral, estado_cuenta, pasaporte, ine u otro). "
    "Extrae solo los datos que aparecen escritos en el documento. Si un dato no aparece o no se lee con claridad, "
    "déjalo en null. Nunca adivines ni completes datos. Escribe las fechas como AAAA-MM-DD y las cantidades "
    "con su moneda, por ejemplo '23,400 MXN'."
)


def leer_documento(contenido: bytes, media_type: str, nombre_archivo: str) -> dict | None:
    """Regresa {tipo, titulo, fecha_documento, datos, leido_con} o None si no se pudo leer."""
    if not disponible():
        return None
    b64 = base64.standard_b64encode(contenido).decode("utf-8")
    if media_type == "application/pdf":
        bloque = {"type": "document", "source": {"type": "base64", "media_type": media_type, "data": b64}}
    elif media_type in TIPOS_IMAGEN:
        bloque = {"type": "image", "source": {"type": "base64", "media_type": media_type, "data": b64}}
    else:
        return None
    try:
        resp = _cliente().messages.parse(
            model=MODELO,
            max_tokens=4000,
            output_config={"effort": "low"},
            messages=[{"role": "user", "content": [bloque, {"type": "text", "text": PROMPT_DOCUMENTO}]}],
            output_format=DatosDocumento,
        )
        d: DatosDocumento | None = resp.parsed_output
        if d is None:
            return None
        datos = {k: v for k, v in d.model_dump().items() if v and k not in {"tipo", "fecha_documento"}}
        return {
            "tipo": d.tipo,
            "titulo": nombre_archivo,
            "fecha_documento": d.fecha_documento,
            "datos": datos,
            "leido_con": "Super Intelligence",
        }
    except Exception as e:  # noqa: BLE001 - la demo no se puede caer
        log.warning("No se pudo leer el documento con Super Intelligence: %s", e)
        return None


class Resumen(BaseModel):
    resumen: str = Field(description="2 a 4 oraciones en español sobre el estado del expediente")
    recomendaciones: list[str] = Field(description="Acciones concretas para la persona, máximo 5")
    listo_para_enviar: bool


PROMPT_RESUMEN = (
    "Eres Super Intelligence, asistente que prepara solicitudes de visa americana B1/B2 (DS-160) en México. "
    "Abajo están los campos ya cruzados entre RENAPO, SRE, INE, SAT, IMSS y los documentos, con su estado, "
    "y las alertas detectadas. Escribe para la persona solicitante un resumen breve y claro, en español de México, "
    "y una lista de recomendaciones concretas. Usa únicamente la información dada: no inventes datos, fechas ni "
    "requisitos. listo_para_enviar solo es true si no hay alertas de severidad alta ni campos en conflicto.\n\n"
)


def resumir(analisis: dict) -> dict:
    respaldo = resumen_respaldo(analisis)
    if not disponible():
        return respaldo
    lineas = [f'- [{c["estado"]}] {c["etiqueta"]}: {c["valor"] or "(vacío)"} | {c["nota"]}' for c in analisis["campos"]]
    alertas = [f'- ({a["severidad"]}) {a["titulo"]}: {a["detalle"]}' for a in analisis["alertas"]]
    texto = PROMPT_RESUMEN + "CAMPOS:\n" + "\n".join(lineas) + "\n\nALERTAS:\n" + ("\n".join(alertas) or "- ninguna")
    try:
        resp = _cliente().messages.parse(
            model=MODELO,
            max_tokens=4000,
            output_config={"effort": "low"},
            messages=[{"role": "user", "content": texto}],
            output_format=Resumen,
        )
        r: Resumen | None = resp.parsed_output
        if r is None:
            return respaldo
        out = r.model_dump()
        # La regla dura manda sobre el texto generado
        out["listo_para_enviar"] = respaldo["listo_para_enviar"]
        out["generado_por"] = "Super Intelligence"
        return out
    except Exception as e:  # noqa: BLE001
        log.warning("Resumen con Super Intelligence no disponible, uso respaldo: %s", e)
        return respaldo


def resumen_respaldo(analisis: dict) -> dict:
    conteo = analisis["resumen_estados"]
    altas = [a for a in analisis["alertas"] if a["severidad"] == "alta"]
    medias = [a for a in analisis["alertas"] if a["severidad"] == "media"]
    listo = not altas and conteo["conflicto"] == 0
    total = sum(conteo.values())
    resumen = (
        f'De {total} campos del DS-160, {conteo["confirmado"]} están confirmados por dos o más fuentes, '
        f'{conteo["una_fuente"]} vienen de una sola fuente, {conteo["conflicto"]} tienen conflicto y '
        f'{conteo["faltante"]} faltan. '
    )
    resumen += ("El expediente no tiene alertas graves." if listo else
                f"Hay {len(altas)} alerta(s) grave(s) que se deben resolver antes de enviar.")
    recomendaciones = [a["titulo"] + ". " + a["detalle"] for a in (altas + medias)[:5]]
    if not recomendaciones:
        recomendaciones = ["Captura los datos del viaje y revisa cada campo antes de copiarlo al portal oficial."]
    return {"resumen": resumen, "recomendaciones": recomendaciones, "listo_para_enviar": listo,
            "generado_por": "respaldo"}
