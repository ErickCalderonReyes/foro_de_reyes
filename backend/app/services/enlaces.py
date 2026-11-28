"""Enlaces oficiales donde la persona puede consultar o descargar lo que le falta.

Solo se enlaza: la app no entra ni extrae nada de estos sitios. La persona descarga el documento
y lo sube al expediente.
"""

ENLACES = {
    "renapo": {"texto": "Consulta e imprime tu CURP en gob.mx", "url": "https://www.gob.mx/curp/"},
    "sat": {"texto": "Genera tu Constancia de Situación Fiscal en el SAT",
            "url": "https://www.sat.gob.mx/portal/public/tramites/constancia-de-situacion-fiscal"},
    "imss": {"texto": "Descarga tu constancia de semanas cotizadas del IMSS",
             "url": "https://serviciosdigitales.imss.gob.mx/semanascotizadas-web/usuarios/IngresoAsegurado"},
    "ine": {"texto": "Verifica la vigencia de tu credencial en el INE", "url": "https://listanominal.ine.mx/"},
    "sre": {"texto": "Agenda tu cita de pasaporte con la SRE", "url": "https://citas.sre.gob.mx/"},
    "comprobante_domicilio": {"texto": "Descarga tu recibo de luz en CFE", "url": "https://www.cfe.gob.mx/"},
    "ds160": {"texto": "Portal oficial del DS-160 (Departamento de Estado de EUA)",
              "url": "https://ceac.state.gov/genniv/"},
}

# Qué documento puede subir la persona para resolver cada caso
DOCUMENTO_SUGERIDO = {
    "renapo": "Constancia de CURP (PDF)",
    "sat": "Constancia de Situación Fiscal (PDF)",
    "imss": "Constancia de semanas cotizadas (PDF)",
    "ine": "Foto de tu INE por ambos lados",
    "sre": "Foto o PDF de tu pasaporte",
    "comprobante_domicilio": "Recibo de luz, agua o teléfono reciente",
    "estado_cuenta": "Estado de cuenta bancario reciente (PDF de tu banca en línea)",
    "constancia_laboral": "Constancia laboral firmada por tu empleador, o tu historial del IMSS",
}


def enlace(clave: str) -> dict | None:
    return ENLACES.get(clave)
