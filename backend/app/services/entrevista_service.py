"""Simulador de entrevista consular basado en el expediente de la persona.

Las preguntas salen del propio expediente (instantaneo y sin inventar). La retroalimentacion de cada
respuesta la da Super Intelligence comparando lo que dijo la persona contra lo que dicen sus fuentes;
si no esta disponible, se usa una comparacion simple como respaldo.
"""
import logging
import os
from typing import Literal

from pydantic import BaseModel, Field

from . import si_service
from .ds160_service import norm_dinero, norm_empresa, norm_general

log = logging.getLogger("entrevista_service")


def _campo(analisis: dict, cid: str) -> dict | None:
    return next((c for c in analisis["campos"] if c["id"] == cid), None)


def generar_preguntas(exp: dict) -> list[dict]:
    a = exp["analisis"]
    nombre = (_campo(a, "nombres") or {}).get("valor", "").split(" ")[0].title() or "señor(a)"
    preguntas = [{
        "id": "proposito",
        "pregunta": f"Buenos días, {nombre}. ¿Cuál es el propósito de su viaje a Estados Unidos?",
        "motivo": "Siempre es la primera pregunta. Debe ser clara y coincidir con la visa B1/B2.",
        "esperado": "Turismo o negocios por pocos días, con plan concreto",
        "campo_id": "proposito",
    }]
    emp = _campo(a, "empleador")
    if emp and emp["valor"]:
        preguntas.append({
            "id": "empleador",
            "pregunta": "¿A qué se dedica? ¿Para qué empresa trabaja actualmente?",
            "motivo": "El consul verifica el arraigo laboral en México.",
            "esperado": emp["valor"] if emp["estado"] != "conflicto" else
            " o ".join(f["valor"] for f in emp["fuentes"]),
            "campo_id": "empleador",
            "conflicto": emp["estado"] == "conflicto",
        })
    ing = _campo(a, "fecha_ingreso")
    if ing and ing["valor"]:
        preguntas.append({
            "id": "antiguedad",
            "pregunta": "¿Desde cuándo trabaja ahí?",
            "motivo": "La antigüedad demuestra estabilidad.",
            "esperado": ing["valor"] if ing["estado"] != "conflicto" else
            " o ".join(f'{f["valor"]} ({f["fuente_nombre"]})' for f in ing["fuentes"]),
            "campo_id": "fecha_ingreso",
            "conflicto": ing["estado"] == "conflicto",
        })
    sal = _campo(a, "ingreso_mensual")
    preguntas.append({
        "id": "ingreso",
        "pregunta": "¿Cuánto gana al mes, aproximadamente?",
        "motivo": "Demuestra solvencia para pagar el viaje.",
        "esperado": sal["valor"] if sal and sal["valor"] else "Dato no comprobado en el expediente",
        "campo_id": "ingreso_mensual",
    })
    dom = _campo(a, "domicilio")
    if dom and dom["valor"]:
        preguntas.append({
            "id": "domicilio",
            "pregunta": "¿En qué ciudad y colonia vive?",
            "motivo": "Confirma el arraigo y que el domicilio coincida con sus documentos.",
            "esperado": dom["valor"] if dom["estado"] != "conflicto" else
            " o ".join(f'{f["valor"]} ({f["fuente_nombre"]})' for f in dom["fuentes"]),
            "campo_id": "domicilio",
            "conflicto": dom["estado"] == "conflicto",
        })
    preguntas.append({
        "id": "duracion",
        "pregunta": "¿Cuánto tiempo piensa quedarse y dónde se va a hospedar?",
        "motivo": "Una estancia corta y definida da confianza.",
        "esperado": "Duración concreta y razonable, con hospedaje definido",
        "campo_id": "duracion",
    })
    preguntas.append({
        "id": "regreso",
        "pregunta": "¿Qué lo hace regresar a México al terminar su viaje?",
        "motivo": "Es la pregunta clave: vínculos con México (trabajo, familia, propiedades).",
        "esperado": "Vínculos concretos: trabajo actual, familia, casa, estudios",
        "campo_id": None,
    })
    return preguntas


class Retro(BaseModel):
    evaluacion: Literal["bien", "mejorable", "riesgo"]
    comentario: str = Field(description="1 o 2 oraciones en español, dirigidas a la persona")
    sugerencia: str = Field(description="Cómo responder mejor, en una oración")


PROMPT_RETRO = (
    "Eres Super Intelligence y ayudas a una persona en México a ensayar su entrevista para la visa B1/B2. "
    "El consul hizo una pregunta y la persona respondió. Compara la respuesta con lo que dice su expediente. "
    "Evalúa: 'bien' si es clara, breve y coincide con el expediente; 'mejorable' si es vaga o le falta algo; "
    "'riesgo' si contradice el expediente o puede levantar sospechas. No inventes datos del expediente que no "
    "estén abajo. Habla en español de México, en segunda persona, con tono amable y directo.\n\n"
)


def evaluar_rapido(pregunta: dict, respuesta: str) -> dict:
    return _evaluar_respaldo(pregunta, respuesta)


def evaluar(exp: dict, pregunta: dict, respuesta: str) -> dict:
    respaldo = _evaluar_respaldo(pregunta, respuesta)
    if not si_service.disponible() or not respuesta.strip():
        return respaldo
    a = exp["analisis"]
    alertas = "\n".join(f'- {x["titulo"]}' for x in a["alertas"] if x["severidad"] != "info") or "- ninguna"
    texto = (PROMPT_RETRO
             + f'PREGUNTA DEL CONSUL: {pregunta["pregunta"]}\n'
             + f'POR QUÉ LA HACE: {pregunta["motivo"]}\n'
             + f'LO QUE DICE EL EXPEDIENTE: {pregunta["esperado"]}\n'
             + ("NOTA: en el expediente hay un conflicto entre fuentes para este dato.\n" if pregunta.get("conflicto") else "")
             + f"ALERTAS DEL EXPEDIENTE:\n{alertas}\n\n"
             + f"RESPUESTA DE LA PERSONA: {respuesta.strip()[:1200]}")
    try:
        resp = si_service._cliente().messages.parse(
            model=os.getenv("SI_MODEL_ENTREVISTA") or si_service.MODELO,
            max_tokens=2000,
            output_config={"effort": "low"},
            messages=[{"role": "user", "content": texto}],
            output_format=Retro,
        )
        r: Retro | None = resp.parsed_output
        if r is None:
            return respaldo
        return {**r.model_dump(), "generado_por": "Super Intelligence"}
    except Exception as e:  # noqa: BLE001
        log.warning("Retro con Super Intelligence no disponible: %s", e)
        return respaldo


def _evaluar_respaldo(pregunta: dict, respuesta: str) -> dict:
    r = respuesta.strip()
    if len(r) < 4:
        return {"evaluacion": "mejorable", "comentario": "La respuesta quedó muy corta.",
                "sugerencia": "Responde con una oración completa y concreta.", "generado_por": "respaldo"}
    esperado = pregunta.get("esperado", "")
    pid = pregunta["id"]
    coincide = None
    if pid == "empleador":
        coincide = any(w in norm_empresa(r) for w in norm_empresa(esperado).split() if len(w) > 3)
    elif pid == "ingreso":
        coincide = bool(norm_dinero(esperado)) and norm_dinero(esperado)[:2] in norm_dinero(r)
    elif pid in {"domicilio", "antiguedad"}:
        coincide = any(w in norm_general(r) for w in norm_general(esperado).split() if len(w) > 3)
    if pregunta.get("conflicto"):
        return {"evaluacion": "riesgo",
                "comentario": f"Tu expediente tiene datos que no coinciden para esta pregunta ({esperado}).",
                "sugerencia": "Aclara el dato correcto y lleva un documento que lo respalde.", "generado_por": "respaldo"}
    if coincide is False:
        return {"evaluacion": "riesgo", "comentario": f"Tu respuesta no coincide con tu expediente: {esperado}.",
                "sugerencia": "Responde exactamente lo que dicen tus documentos.", "generado_por": "respaldo"}
    if len(r) > 280:
        return {"evaluacion": "mejorable", "comentario": "La respuesta es larga; el consul suele preferir respuestas breves.",
                "sugerencia": "Contesta en una o dos oraciones.", "generado_por": "respaldo"}
    return {"evaluacion": "bien", "comentario": "Respuesta clara y consistente con tu expediente.",
            "sugerencia": "Mantén el mismo tono seguro y breve.", "generado_por": "respaldo"}
