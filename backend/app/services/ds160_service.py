"""Motor de cruce: arma los campos del DS-160 a partir de los sistemas y documentos.

Reglas:
- Nunca inventa datos. Si ninguna fuente tiene el dato, el campo queda vacio y `faltante`.
- `confirmado`: dos o mas fuentes coinciden.
- `una_fuente`: solo una fuente lo tiene.
- `conflicto`: las fuentes no coinciden (se muestra el valor de la fuente prioritaria y las demas).
"""
import re
import unicodedata
from datetime import date, datetime

from . import enlaces

FUENTE_NOMBRE = {
    "renapo": "RENAPO",
    "sre": "SRE",
    "ine": "INE",
    "sat": "SAT",
    "imss": "IMSS",
    "constancia_laboral": "Constancia laboral",
    "estado_cuenta": "Estado de cuenta",
    "pasaporte": "Pasaporte (documento)",
    "curp": "Constancia CURP",
    "historial_imss": "Historial IMSS (documento)",
    "comprobante_domicilio": "Comprobante de domicilio",
    "constancia_fiscal": "Constancia fiscal (documento)",
    "credencial_ine": "Credencial INE (documento)",
    "acta_nacimiento": "Acta de nacimiento",
    "captura": "Captura",
    "captura_persona": "Respuesta de la persona",
    "regla": "Regla del DS-160",
}

STOP_EMPRESA = {"SA", "DE", "CV", "S", "A", "C", "V", "SAPI", "RL", "SC"}
ABREV_DOMICILIO = {
    "C": "CALLE", "AV": "AVENIDA", "COL": "COLONIA", "FRACC": "FRACCIONAMIENTO",
    "BLVD": "BULEVAR", "INT": "INTERIOR", "NO": "", "NUM": "",
}


def _plano(texto: str) -> str:
    t = unicodedata.normalize("NFKD", str(texto)).encode("ascii", "ignore").decode()
    t = re.sub(r"[^A-Za-z0-9 ]+", " ", t.upper())
    return re.sub(r"\s+", " ", t).strip()


def norm_general(v: str) -> str:
    return _plano(v)


def norm_empresa(v: str) -> str:
    return " ".join(w for w in _plano(v).split() if w not in STOP_EMPRESA)


def norm_domicilio(v: str) -> str:
    """Dos domicilios coinciden si tienen los mismos numeros (calle, interior y C.P.)."""
    numeros = sorted(w for w in _plano(v).split() if w.isdigit())
    return " ".join(numeros) or _plano(v)


def norm_sexo(v: str) -> str:
    return _plano(v)[:1]


def norm_dinero(v: str) -> str:
    return re.sub(r"[^0-9]", "", str(v).split(".")[0])


def domicilio_texto(d: dict | None) -> str | None:
    if not d:
        return None
    partes = [d.get("calle"), d.get("colonia"), d.get("municipio"), d.get("estado")]
    texto = ", ".join(p for p in partes if p)
    if d.get("cp"):
        texto += f", C.P. {d['cp']}"
    return texto


def _fecha(v: str | None) -> date | None:
    try:
        return datetime.strptime(v, "%Y-%m-%d").date() if v else None
    except ValueError:
        return None


class Campo:
    def __init__(self, cid, seccion, etiqueta, etiqueta_ds160, norm=norm_general, nota_faltante=None):
        self.cid, self.seccion, self.etiqueta, self.etiqueta_ds160 = cid, seccion, etiqueta, etiqueta_ds160
        self.norm = norm
        self.nota_faltante = nota_faltante
        self.fuentes: list[dict] = []

    def agregar(self, fuente: str, valor, fecha: str | None):
        if valor in (None, "", []):
            return
        self.fuentes.append({
            "fuente": fuente,
            "fuente_nombre": FUENTE_NOMBRE.get(fuente, fuente),
            "valor": str(valor),
            "fecha": fecha,
        })

    def resolver(self) -> dict:
        if not self.fuentes:
            estado, valor, nota = "faltante", "", self.nota_faltante or "Ninguna fuente tiene este dato. Debe capturarlo la persona."
        else:
            valor = self.fuentes[0]["valor"]
            distintos = {self.norm(f["valor"]) for f in self.fuentes}
            if len(distintos) > 1:
                estado = "conflicto"
                nota = "Las fuentes no coinciden: " + "; ".join(
                    f'{f["fuente_nombre"]}: {f["valor"]}' for f in self.fuentes)
            elif len(self.fuentes) >= 2:
                estado, nota = "confirmado", "Coinciden " + ", ".join(f["fuente_nombre"] for f in self.fuentes)
            else:
                estado, nota = "una_fuente", f'Solo aparece en {self.fuentes[0]["fuente_nombre"]}'
        return {
            "id": self.cid,
            "seccion": self.seccion,
            "etiqueta": self.etiqueta,
            "etiqueta_ds160": self.etiqueta_ds160,
            "valor": valor,
            "estado": estado,
            "fuentes": self.fuentes,
            "nota": nota,
        }


def construir_ds160(nombre_capturado: str, curp: str, consultas: dict[str, dict], documentos: list[dict],
                    hoy: date | None = None, capturas: dict | None = None, capturas_fecha: dict | None = None) -> dict:
    hoy = hoy or date.today()
    datos = {k: (v.get("datos") or {}) for k, v in consultas.items()}
    fecha_de = {k: v.get("consultado_en") for k, v in consultas.items()}
    docs = {d["tipo"]: d for d in documentos}

    def doc(tipo, clave):
        d = docs.get(tipo)
        return (d["datos"].get(clave), d.get("fecha_documento")) if d else (None, None)

    ren, sre, ine, sat, imss = (datos.get(k, {}) for k in ("renapo", "sre", "ine", "sat", "imss"))
    campos: list[Campo] = []

    def campo(*args, **kw):
        c = Campo(*args, **kw)
        campos.append(c)
        return c

    def de_docs(c: Campo, clave: str, *tipos: str):
        for t in tipos:
            c.agregar(t, *doc(t, clave))

    # Las secciones siguen el mismo orden y nombres que el menú del portal oficial del DS-160
    CAPTURA = "Lo responde la persona en el portal."

    # --- Personal 1
    S = "Personal 1 · Datos personales"
    apellidos_ren = " ".join(x for x in [ren.get("primer_apellido"), ren.get("segundo_apellido")] if x)
    c = campo("apellidos", S, "Apellidos", "Surnames")
    c.agregar("renapo", apellidos_ren, fecha_de.get("renapo"))
    c.agregar("sre", sre.get("apellidos"), fecha_de.get("sre"))
    c.agregar("ine", ine.get("apellidos"), fecha_de.get("ine"))
    de_docs(c, "apellidos", "curp", "pasaporte", "acta_nacimiento", "credencial_ine")

    c = campo("nombres", S, "Nombre(s)", "Given Names")
    c.agregar("renapo", ren.get("nombres"), fecha_de.get("renapo"))
    c.agregar("sre", sre.get("nombres"), fecha_de.get("sre"))
    c.agregar("ine", ine.get("nombres"), fecha_de.get("ine"))
    de_docs(c, "nombres", "curp", "pasaporte", "acta_nacimiento", "credencial_ine")

    c = campo("alfabeto_nativo", S, "Nombre en alfabeto nativo", "Full Name in Native Alphabet")
    c.agregar("regla", "DOES NOT APPLY (marcar la casilla)", None)

    campo("otros_nombres", S, "¿Ha usado otros nombres?", "Have you ever used other names?", nota_faltante=CAPTURA)

    c = campo("sexo", S, "Sexo", "Sex", norm=norm_sexo)
    c.agregar("renapo", ren.get("sexo"), fecha_de.get("renapo"))
    c.agregar("ine", ine.get("sexo"), fecha_de.get("ine"))
    de_docs(c, "sexo", "curp", "pasaporte", "acta_nacimiento", "credencial_ine")

    campo("estado_civil", S, "Estado civil", "Marital Status", nota_faltante=CAPTURA)

    c = campo("fecha_nacimiento", S, "Fecha de nacimiento", "Date of Birth")
    c.agregar("renapo", ren.get("fecha_nacimiento"), fecha_de.get("renapo"))
    c.agregar("ine", ine.get("fecha_nacimiento"), fecha_de.get("ine"))
    de_docs(c, "fecha_nacimiento", "curp", "pasaporte", "acta_nacimiento", "credencial_ine")

    c = campo("ciudad_nacimiento", S, "Ciudad de nacimiento", "City")
    c.agregar("renapo", ren.get("municipio_nacimiento"), fecha_de.get("renapo"))
    de_docs(c, "ciudad_nacimiento", "curp", "pasaporte", "acta_nacimiento")
    c = campo("estado_nacimiento", S, "Estado de nacimiento", "State/Province")
    c.agregar("renapo", ren.get("entidad_nacimiento"), fecha_de.get("renapo"))
    de_docs(c, "estado_nacimiento", "curp", "pasaporte", "acta_nacimiento")
    c = campo("pais_nacimiento", S, "País de nacimiento", "Country/Region")
    c.agregar("renapo", ren.get("pais_nacimiento"), fecha_de.get("renapo"))

    # --- Personal 2
    S = "Personal 2 · Nacionalidad e identificación"
    c = campo("nacionalidad", S, "Nacionalidad", "Country/Region of Origin (Nationality)")
    c.agregar("renapo", ren.get("nacionalidad"), fecha_de.get("renapo"))
    c.agregar("sre", sre.get("nacionalidad"), fecha_de.get("sre"))
    de_docs(c, "nacionalidad", "curp", "pasaporte")

    c = campo("id_nacional", S, "Número de identificación nacional (CURP)", "National Identification Number")
    c.agregar("renapo", ren.get("curp"), fecha_de.get("renapo"))
    de_docs(c, "curp", "curp", "pasaporte", "acta_nacimiento", "credencial_ine")

    c = campo("ssn", S, "Número de Seguro Social de EUA", "U.S. Social Security Number")
    c.agregar("regla", "DOES NOT APPLY (si nunca has tenido uno)", None)
    c = campo("taxpayer_id", S, "Número de contribuyente de EUA", "U.S. Taxpayer ID Number")
    c.agregar("regla", "DOES NOT APPLY (si nunca has tenido uno)", None)

    # --- Travel
    S = "Travel · Información del viaje"
    c = campo("proposito", S, "Propósito del viaje", "Purpose of Trip to the U.S.")
    c.agregar("captura", "TEMP. BUSINESS OR PLEASURE VISITOR (B) · B1/B2", None)
    campo("fecha_llegada", S, "Fecha estimada de llegada", "Intended Date of Arrival",
          nota_faltante="Dato del viaje: lo decide y captura la persona.")
    campo("duracion", S, "Duración de la estancia", "Intended Length of Stay in U.S.",
          nota_faltante="Dato del viaje: lo decide y captura la persona.")
    campo("domicilio_eua", S, "Domicilio donde se hospedará en EUA", "Address Where You Will Stay in the U.S.",
          nota_faltante="Dato del viaje: lo decide y captura la persona.")

    # --- Address and Phone
    S = "Address and Phone · Domicilio y teléfono"
    c = campo("domicilio", S, "Domicilio particular", "Home Address", norm=norm_domicilio)
    c.agregar("ine", domicilio_texto(ine.get("domicilio")), fecha_de.get("ine"))
    c.agregar("sat", domicilio_texto(sat.get("domicilio_fiscal")), fecha_de.get("sat"))
    de_docs(c, "domicilio", "comprobante_domicilio", "estado_cuenta", "constancia_fiscal", "credencial_ine")
    campo("telefono", S, "Teléfono principal", "Primary Phone Number",
          nota_faltante="Ningún sistema oficial guarda el teléfono. Lo captura la persona.")
    campo("correo", S, "Correo electrónico", "Email Address",
          nota_faltante="Ningún sistema oficial guarda el correo. Lo captura la persona.")

    # --- Passport
    S = "Passport · Pasaporte"
    c = campo("pasaporte_tipo", S, "Tipo de documento", "Passport/Travel Document Type")
    c.agregar("sre", sre.get("tipo"), fecha_de.get("sre"))
    c = campo("pasaporte_numero", S, "Número de pasaporte", "Passport/Travel Document Number")
    c.agregar("sre", sre.get("numero_pasaporte"), fecha_de.get("sre"))
    c.agregar("pasaporte", *doc("pasaporte", "numero_pasaporte"))
    c = campo("pasaporte_pais", S, "País que lo expidió", "Country/Authority that Issued Passport")
    if sre.get("numero_pasaporte"):
        c.agregar("sre", "MEXICO", fecha_de.get("sre"))
    c = campo("pasaporte_lugar", S, "Lugar de expedición", "Where was the Passport Issued? (City, State)")
    c.agregar("sre", sre.get("lugar_emision"), fecha_de.get("sre"))
    c = campo("pasaporte_emision", S, "Fecha de expedición", "Issuance Date")
    c.agregar("sre", sre.get("fecha_emision"), fecha_de.get("sre"))
    c.agregar("pasaporte", *doc("pasaporte", "fecha_emision"))
    c = campo("pasaporte_vencimiento", S, "Fecha de vencimiento", "Expiration Date")
    c.agregar("sre", sre.get("fecha_vencimiento"), fecha_de.get("sre"))
    c.agregar("pasaporte", *doc("pasaporte", "fecha_vencimiento"))

    # --- U.S. Contact
    S = "U.S. Contact · Contacto en EUA"
    campo("contacto_eua", S, "Persona u organización de contacto en EUA", "Contact Person or Organization in the U.S.",
          nota_faltante="Puede ser el hotel donde te hospedas. Lo captura la persona.")

    # --- Work / Education / Training
    S = "Work / Education / Training · Trabajo"
    c = campo("ocupacion", S, "Ocupación principal", "Primary Occupation")
    c.agregar("sat", sat.get("actividad_economica"), fecha_de.get("sat"))
    c = campo("empleador", S, "Empleador actual", "Present Employer or School Name", norm=norm_empresa)
    c.agregar("imss", imss.get("empleador_actual"), fecha_de.get("imss"))
    c.agregar("constancia_laboral", *doc("constancia_laboral", "empleador"))
    c.agregar("historial_imss", *doc("historial_imss", "empleador"))
    c = campo("empleador_domicilio", S, "Domicilio del empleador", "Address", norm=norm_domicilio)
    c.agregar("imss", imss.get("domicilio_empleador"), fecha_de.get("imss"))
    c = campo("empleador_telefono", S, "Teléfono del empleador", "Phone Number")
    c.agregar("constancia_laboral", *doc("constancia_laboral", "telefono_empleador"))
    c = campo("fecha_ingreso", S, "Fecha de ingreso", "Start Date")
    c.agregar("imss", imss.get("fecha_ingreso"), fecha_de.get("imss"))
    c.agregar("constancia_laboral", *doc("constancia_laboral", "fecha_ingreso"))
    c.agregar("historial_imss", *doc("historial_imss", "fecha_ingreso"))
    c = campo("ingreso_mensual", S, "Ingreso mensual", "Monthly Income in Local Currency (if employed)",
              norm=norm_dinero)
    c.agregar("constancia_laboral", *doc("constancia_laboral", "salario_mensual"))
    c.agregar("estado_cuenta", *doc("estado_cuenta", "ingreso_mensual"))
    c = campo("puesto", S, "Puesto y funciones", "Briefly describe your duties")
    c.agregar("constancia_laboral", *doc("constancia_laboral", "puesto"))

    # Lo que la persona respondió en la app para los datos que ninguna fuente tiene
    for c in campos:
        valor = (capturas or {}).get(c.cid, "").strip()
        if valor:
            c.agregar("captura_persona", valor, (capturas_fecha or {}).get(c.cid))

    resueltos = [c.resolver() for c in campos]
    alertas = _alertas(nombre_capturado, consultas, docs, resueltos, ren, sre, ine, hoy)
    for d in documentos:
        curp_doc = norm_general((d.get("datos") or {}).get("curp", "")).replace(" ", "")
        if curp_doc and curp_doc != curp.strip().upper():
            alertas.insert(0, {
                "id": f"documento_ajeno_{d['tipo']}", "severidad": "alta",
                "titulo": f'"{d.get("titulo", d["tipo"])}" es de otra CURP',
                "detalle": f"El documento trae la CURP {curp_doc} y el expediente es de {curp.strip().upper()}. "
                           "Revisa que sea el documento correcto.",
                "fuentes": [d["tipo"]], "campo_id": None, "revisada": False, "enlace": None,
                "documento_sugerido": None})
    return {"campos": resueltos, "alertas": alertas, "resumen_estados": _conteo(resueltos)}


def _conteo(campos):
    out = {"confirmado": 0, "una_fuente": 0, "conflicto": 0, "faltante": 0}
    for c in campos:
        out[c["estado"]] += 1
    return out


# Documento que cubre a cada sistema cuando este no tiene registro
COBERTURA = {"renapo": "curp", "sre": "pasaporte", "ine": "credencial_ine", "sat": "constancia_fiscal", "imss": "historial_imss"}
CONFLICTO_ENLACE = {"domicilio": "comprobante_domicilio", "empleador": "imss", "fecha_ingreso": "imss"}


def _alertas(nombre_capturado, consultas, docs, campos, ren, sre, ine, hoy):
    alertas = []

    def add(aid, severidad, titulo, detalle, fuentes, campo_id=None, enlace_de=None, documento_de=None):
        alertas.append({"id": aid, "severidad": severidad, "titulo": titulo, "detalle": detalle,
                        "fuentes": fuentes, "campo_id": campo_id, "revisada": False,
                        "enlace": enlaces.enlace(enlace_de) if enlace_de else None,
                        "documento_sugerido": enlaces.DOCUMENTO_SUGERIDO.get(documento_de) if documento_de else None})

    for clave, c in consultas.items():
        if c.get("estatus") != "encontrado" and COBERTURA.get(clave) not in docs:
            add(f"sin_registro_{clave}", "alta", f'{c.get("nombre", clave)} no tiene registro con esta CURP',
                "Verifica que la CURP esté bien escrita. Si no aparece, descarga el documento en el sitio oficial "
                "y súbelo aquí para completar los datos.", [clave], enlace_de=clave, documento_de=clave)

    if ren:
        nombre_ren = f'{ren.get("nombres", "")} {ren.get("primer_apellido", "")} {ren.get("segundo_apellido", "")}'
        if nombre_capturado and norm_general(nombre_capturado) != norm_general(nombre_ren):
            add("nombre_captura", "media", "El nombre capturado no coincide con RENAPO",
                f'Capturado: "{nombre_capturado}". RENAPO: "{nombre_ren.strip()}". El DS-160 debe ir igual que el pasaporte.',
                ["captura", "renapo"])

    venc = _fecha(sre.get("fecha_vencimiento"))
    if venc:
        dias = (venc - hoy).days
        if dias < 0:
            add("pasaporte_vencido", "alta", "El pasaporte está vencido",
                f"Venció el {venc.isoformat()}. Hay que renovarlo antes de llenar el DS-160.", ["sre"],
                "pasaporte_vencimiento", enlace_de="sre")
        elif dias < 183:
            add("pasaporte_por_vencer", "alta", "El pasaporte vence en menos de 6 meses",
                f"Vence el {venc.isoformat()} (en {dias} días). Se recomienda renovarlo antes de la cita consular.",
                ["sre"], "pasaporte_vencimiento", enlace_de="sre")

    vig = ine.get("vigencia")
    if vig and str(vig).isdigit() and int(vig) < hoy.year:
        add("ine_vencida", "media", "La credencial del INE no está vigente", f"Vigencia: {vig}.", ["ine"], enlace_de="ine", documento_de="ine")

    for c in campos:
        if c["estado"] == "conflicto":
            add(f"conflicto_{c['id']}", "alta" if c["id"] in {"empleador", "pasaporte_numero"} else "media",
                f"{c['etiqueta']}: las fuentes no coinciden", c["nota"],
                [f["fuente"] for f in c["fuentes"]], c["id"],
                enlace_de=CONFLICTO_ENLACE.get(c["id"]), documento_de=CONFLICTO_ENLACE.get(c["id"]))

    if "estado_cuenta" not in docs:
        add("falta_comprobante_ingresos", "media", "Falta comprobante de ingresos",
            "No hay estado de cuenta en el expediente. El consulado suele pedir prueba de solvencia económica.",
            ["expediente"], "ingreso_mensual", documento_de="estado_cuenta")
    if "constancia_laboral" not in docs and "historial_imss" not in docs:
        add("falta_constancia", "media", "Falta constancia laboral",
            "No hay constancia laboral en el expediente para confirmar el empleo.", ["expediente"], "empleador",
            enlace_de="imss", documento_de="constancia_laboral")

    faltan_viaje = [c["etiqueta"] for c in campos if c["estado"] == "faltante"]
    if faltan_viaje:
        add("faltantes_captura", "info", f"{len(faltan_viaje)} datos los debe capturar la persona",
            "No están en ningún sistema ni documento: " + ", ".join(faltan_viaje) + ". Los capturas tú en el portal oficial.",
            ["expediente"], enlace_de="ds160")

    orden = {"alta": 0, "media": 1, "info": 2}
    alertas.sort(key=lambda a: orden[a["severidad"]])
    return alertas
