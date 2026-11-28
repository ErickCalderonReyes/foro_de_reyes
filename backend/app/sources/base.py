"""Interfaz comun de los conectores a sistemas de gobierno (simulados).

Cada conector recibe una CURP y regresa {sistema, nombre, consultado_en, datos, estatus}.
Para conectar el sistema real solo hay que reemplazar `_buscar` por la integracion oficial.
"""
import json
from datetime import datetime
from functools import lru_cache
from pathlib import Path

DATA_FILE = Path(__file__).parent / "data" / "personas.json"


@lru_cache
def _personas() -> dict[str, dict]:
    raw = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    return {p["curp"].upper(): p for p in raw["personas"]}


def persona_demo(curp: str) -> dict | None:
    return _personas().get(curp.strip().upper())


def personas_demo() -> list[dict]:
    out = []
    for p in _personas().values():
        r = p["renapo"]
        out.append({
            "curp": p["curp"],
            "etiqueta": p["etiqueta"],
            "nombre": f'{r["nombres"]} {r["primer_apellido"]} {r["segundo_apellido"]}',
        })
    return out


def ahora() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


class Conector:
    clave: str = ""
    nombre: str = ""
    descripcion: str = ""

    def _buscar(self, curp: str) -> dict | None:
        persona = persona_demo(curp)
        return persona.get(self.clave) if persona else None

    def consultar(self, curp: str) -> dict:
        datos = self._buscar(curp)
        return {
            "sistema": self.clave,
            "nombre": self.nombre,
            "descripcion": self.descripcion,
            "consultado_en": ahora(),
            "estatus": "encontrado" if datos else "sin_registro",
            "datos": datos or {},
            "simulado": True,
        }
