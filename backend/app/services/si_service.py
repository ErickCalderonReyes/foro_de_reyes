"""Llamadas a Super Intelligence (API de Claude) desde el backend.

Dos usos:
1. Leer documentos subidos (fotos o PDF) y extraer sus datos sin inventar nada.
2. Redactar el resumen del expediente para quien revisa, usando solo los campos y alertas ya calculados.

Si no hay llave o la llamada falla, todo cae a un modo de respaldo para que la demo nunca se rompa.
"""
import base64
import json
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
    tipo: Literal["constancia_laboral", "historial_imss", "estado_cuenta", "comprobante_domicilio", "constancia_fiscal", "acta_nacimiento",
                  "pasaporte", "curp", "ine", "otro"]
    fecha_documento: str = Field("", description="Fecha de emisión del documento, AAAA-MM-DD")
    titular: str = Field("", description="Nombre completo del titular tal como aparece")
    nombres: str = ""
    apellidos: str = Field("", description="Primer y segundo apellido juntos")
    sexo: Literal["HOMBRE", "MUJER", ""] = ""
    fecha_nacimiento: str = Field("", description="AAAA-MM-DD")
    ciudad_nacimiento: str = Field("", description="Municipio o ciudad, sin abreviar")
    estado_nacimiento: str = Field("", description="Nombre completo del estado, sin abreviar")
    nacionalidad: str = ""
    curp: str = ""
    rfc: str = ""
    domicilio: str = Field("", description="Domicilio particular completo: calle y número, colonia, "
                                                    "ciudad, estado y C.P.")
    empleador: str = Field("", description="Empleador o patrón actual (vigente)")
    puesto: str = ""
    fecha_ingreso: str = Field("", description="Fecha de ingreso o alta con el empleador actual, AAAA-MM-DD")
    salario_mensual: str = ""
    telefono_empleador: str = ""
    ingreso_mensual: str = Field("", description="Ingreso mensual comprobable (p. ej. suma de depósitos "
                                                          "de nómina del mes), con moneda")
    saldo_promedio: str = ""
    numero_pasaporte: str = ""
    fecha_emision: str = Field("", description="Fecha de expedición del pasaporte, AAAA-MM-DD")
    fecha_vencimiento: str = Field("", description="Fecha de vencimiento del pasaporte, AAAA-MM-DD")


PROMPT_DOCUMENTO = (
    "Eres el lector de documentos de un asistente que prepara el formulario DS-160 de visa B1/B2. "
    "Lee el documento adjunto y clasifícalo: constancia_laboral (carta del empleador), historial_imss "
    "(constancia de semanas cotizadas), estado_cuenta (bancario), comprobante_domicilio (luz, agua, teléfono), "
    "constancia_fiscal (Constancia de Situación Fiscal del SAT), acta_nacimiento, pasaporte, curp (constancia de CURP), ine u otro. "
    "Extrae solo los datos que aparecen escritos en el documento. Si un dato no aparece o no se lee con claridad, "
    "déjalo como cadena vacía. Nunca adivines ni completes datos. Escribe las fechas como AAAA-MM-DD, las cantidades "
    "con su moneda (por ejemplo '23,400 MXN') y los estados con su nombre completo, sin abreviar."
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
        # JSON simple validado con Pydantic: el esquema es grande para salida estructurada
        campos = ", ".join(DatosDocumento.model_fields)
        instruccion = (PROMPT_DOCUMENTO + f" Responde solo con un objeto JSON con estas llaves: {campos}. "
                       "Usa cadena vacía para lo que no aparezca.")
        resp = _cliente().messages.create(
            model=MODELO,
            max_tokens=6000,
            output_config={"effort": "low"},
            messages=[{"role": "user", "content": [bloque, {"type": "text", "text": instruccion}]}],
        )
        texto = "".join(b.text for b in resp.content if b.type == "text")
        inicio, fin = texto.find("{"), texto.rfind("}")
        if inicio < 0 or fin <= inicio:
            return None
        crudo = json.loads(texto[inicio:fin + 1])
        crudo = {k: ("" if v is None else str(v)) for k, v in crudo.items() if k in DatosDocumento.model_fields}
        if crudo.get("tipo") not in DatosDocumento.model_fields["tipo"].annotation.__args__:
            crudo["tipo"] = "otro"
        if crudo.get("sexo") not in ("HOMBRE", "MUJER"):
            crudo["sexo"] = ""
        d = DatosDocumento.model_validate(crudo)
        datos = {k: v for k, v in d.model_dump().items() if v and k not in {"tipo", "fecha_documento"}}
        return {
            # "ine" choca con la clave del sistema INE simulado
            "tipo": "credencial_ine" if d.tipo == "ine" else d.tipo,
            "titulo": nombre_archivo,
            "fecha_documento": d.fecha_documento or None,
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
