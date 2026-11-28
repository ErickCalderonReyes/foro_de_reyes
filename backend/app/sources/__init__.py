from .imss import Imss
from .ine import Ine
from .renapo import Renapo
from .sat import Sat
from .sre import Sre

CONECTORES = {c.clave: c for c in (Renapo(), Sre(), Ine(), Sat(), Imss())}
ORDEN = list(CONECTORES.keys())
