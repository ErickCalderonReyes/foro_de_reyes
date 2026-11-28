"""Almacen en memoria de expedientes (suficiente para la demo)."""
import uuid

_EXPEDIENTES: dict[str, dict] = {}


def crear(nombre: str, curp: str) -> dict:
    eid = uuid.uuid4().hex[:10]
    exp = {
        "id": eid,
        "nombre": nombre.strip(),
        "curp": curp.strip().upper(),
        "consultas": {},
        "documentos": [],
        "analisis": None,
        "lista": False,
    }
    _EXPEDIENTES[eid] = exp
    return exp


def obtener(eid: str) -> dict | None:
    return _EXPEDIENTES.get(eid)
