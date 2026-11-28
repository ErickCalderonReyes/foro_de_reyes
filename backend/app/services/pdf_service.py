"""PDF del DS-160 prellenado, listo para enviar al agente de visas o a quien la persona elija.

Cada respuesta va con su etiqueta del portal oficial, su fuente con fecha y su estado.
"""
from fpdf import FPDF
from fpdf.fonts import FontFace

VERDE = (23, 99, 92)
TINTA = (23, 59, 59)
GRIS = (110, 122, 120)
COLOR_ESTADO = {
    "confirmado": (21, 127, 79),
    "una_fuente": (23, 99, 92),
    "conflicto": (180, 35, 24),
    "faltante": (163, 92, 0),
}
TEXTO_ESTADO = {"confirmado": "Confirmado", "una_fuente": "Una fuente", "conflicto": "CONFLICTO", "faltante": "FALTANTE"}
COLOR_SEVERIDAD = {"alta": (180, 35, 24), "media": (163, 92, 0), "info": (110, 122, 120)}

REEMPLAZOS = {"—": "-", "–": "-", "…": "...", "“": '"', "”": '"', "’": "'", "‘": "'", "≠": "!=", "•": "·",
              "→": "->", "↗": "", "⬆": "", "✓": ""}


def _t(texto) -> str:
    """Las fuentes base del PDF solo cubren latin-1 (incluye acentos y ñ); se reemplaza lo demás."""
    s = str(texto or "")
    for a, b in REEMPLAZOS.items():
        s = s.replace(a, b)
    return s.encode("latin-1", "replace").decode("latin-1")


class _Pdf(FPDF):
    def __init__(self, exp: dict):
        super().__init__(format="Letter")
        self.exp = exp
        self.set_auto_page_break(True, margin=16)
        self.set_margins(14, 14, 14)

    def header(self):
        self.set_fill_color(*VERDE)
        self.rect(0, 0, self.w, 4, "F")
        if self.page_no() > 1:
            self.set_y(8)
            self.set_font("helvetica", "", 8)
            self.set_text_color(*GRIS)
            self.cell(0, 5, _t(f'DS-160 prellenado · {self.exp["nombre"]} · {self.exp["curp"]}'), align="R")
            self.ln(8)

    def footer(self):
        self.set_y(-12)
        self.set_font("helvetica", "", 7.5)
        self.set_text_color(*GRIS)
        self.cell(0, 5, _t("SI for Visa · Borrador para revisión: la persona solicitante captura y envía el DS-160 "
                           "en el portal oficial (ceac.state.gov). Datos de demostración ficticios."), align="L")
        self.cell(0, 5, f"{self.page_no()}/{{nb}}", align="R")


def a_pdf(exp: dict) -> bytes:
    a = exp["analisis"]
    pdf = _Pdf(exp)
    pdf.alias_nb_pages()
    pdf.add_page()

    # Encabezado
    pdf.set_y(12)
    pdf.set_font("helvetica", "B", 8)
    pdf.set_text_color(*VERDE)
    pdf.cell(0, 5, _t("DS-160 PRELLENADO · VISA B1/B2 · SI FOR VISA"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("helvetica", "B", 20)
    pdf.set_text_color(*TINTA)
    pdf.cell(0, 10, _t(exp["nombre"]), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("helvetica", "", 9)
    pdf.set_text_color(*GRIS)
    estado_sol = "Solicitud lista (alertas revisadas)" if exp.get("lista") else "En revisión"
    pdf.cell(0, 5, _t(f'CURP {exp["curp"]}   ·   Generado {a["generado_en"][:16].replace("T", " ")}   ·   {estado_sol}'),
             new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    # Conteo de estados
    conteo = a["resumen_estados"]
    ancho = (pdf.w - pdf.l_margin - pdf.r_margin - 9) / 4
    y = pdf.get_y()
    for i, clave in enumerate(["confirmado", "una_fuente", "conflicto", "faltante"]):
        x = pdf.l_margin + i * (ancho + 3)
        pdf.set_draw_color(220, 226, 222)
        pdf.rect(x, y, ancho, 15)
        pdf.set_xy(x + 3, y + 2)
        pdf.set_font("helvetica", "B", 14)
        pdf.set_text_color(*COLOR_ESTADO[clave])
        pdf.cell(ancho - 6, 6, str(conteo[clave]))
        pdf.set_xy(x + 3, y + 8.5)
        pdf.set_font("helvetica", "", 8)
        pdf.set_text_color(*GRIS)
        pdf.cell(ancho - 6, 4, _t(TEXTO_ESTADO[clave].capitalize()))
    pdf.set_y(y + 19)

    # Resumen
    pdf.set_font("helvetica", "B", 11)
    pdf.set_text_color(*TINTA)
    pdf.cell(0, 6, "Resumen", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("helvetica", "", 9)
    pdf.multi_cell(0, 4.6, _t(a["resumen"]["resumen"]), new_x="LMARGIN", new_y="NEXT")
    for r in a["resumen"]["recomendaciones"]:
        pdf.multi_cell(0, 4.6, _t(f"·  {r}"), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(2)

    # Alertas
    pdf.set_font("helvetica", "B", 11)
    pdf.cell(0, 6, "Alertas", new_x="LMARGIN", new_y="NEXT")
    if not a["alertas"]:
        pdf.set_font("helvetica", "", 9)
        pdf.cell(0, 5, "Sin alertas.", new_x="LMARGIN", new_y="NEXT")
    for al in a["alertas"]:
        pdf.set_font("helvetica", "B", 9)
        pdf.set_text_color(*COLOR_SEVERIDAD[al["severidad"]])
        revisada = "  (revisada)" if al.get("revisada") else ""
        pdf.multi_cell(0, 4.6, _t(f'[{al["severidad"].upper()}] {al["titulo"]}{revisada}'),
                       new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("helvetica", "", 8.5)
        pdf.set_text_color(*TINTA)
        detalle = al["detalle"]
        if al.get("enlace"):
            detalle += f' Enlace oficial: {al["enlace"]["url"]}'
        pdf.multi_cell(0, 4.3, _t(detalle), new_x="LMARGIN", new_y="NEXT")
        pdf.ln(1)

    # Campos por sección, en el orden del portal
    secciones: dict[str, list[dict]] = {}
    for c in a["campos"]:
        secciones.setdefault(c["seccion"], []).append(c)

    encabezado = FontFace(emphasis="BOLD", color=(255, 255, 255), fill_color=VERDE, size_pt=8.5)
    for nombre, campos in secciones.items():
        if pdf.get_y() > pdf.h - 50:  # que el título de sección no quede solo al final de la página
            pdf.add_page()
        pdf.ln(3)
        pdf.set_font("helvetica", "B", 11)
        pdf.set_text_color(*TINTA)
        pdf.cell(0, 7, _t(nombre), new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("helvetica", "", 8.5)
        with pdf.table(col_widths=(32, 34, 22, 12), headings_style=encabezado, line_height=4.4,
                       borders_layout="HORIZONTAL_LINES", padding=1.2, text_align="LEFT") as tabla:
            fila = tabla.row()
            for h in ("Campo del portal", "Respuesta", "Fuente y fecha", "Estado"):
                fila.cell(h)
            for c in campos:
                fila = tabla.row()
                fila.cell(_t(f'{c["etiqueta_ds160"]}\n{c["etiqueta"]}'))
                fila.cell(_t(c["valor"] or "(vacío)"))
                fuentes = "\n".join(f'{f["fuente_nombre"]} {(f["fecha"] or "")[:10]}'.strip() for f in c["fuentes"])
                fila.cell(_t(fuentes or "-"))
                fila.cell(_t(TEXTO_ESTADO[c["estado"]]),
                          style=FontFace(emphasis="BOLD", color=COLOR_ESTADO[c["estado"]]))

    return bytes(pdf.output())
