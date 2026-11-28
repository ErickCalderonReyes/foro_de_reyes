"""Exporta el DS-160 prellenado a Word editable, con fuente y fecha de cada dato."""
import io

from docx import Document
from docx.shared import Pt, RGBColor

ESTADO_TXT = {
    "confirmado": "Confirmado",
    "una_fuente": "Una fuente",
    "conflicto": "CONFLICTO",
    "faltante": "FALTANTE",
}


def a_docx(exp: dict) -> bytes:
    a = exp["analisis"]
    doc = Document()
    doc.styles["Normal"].font.size = Pt(10)
    doc.add_heading("DS-160 prellenado · Visa B1/B2", level=0)
    doc.add_paragraph(f'Solicitante: {exp["nombre"]}   ·   CURP: {exp["curp"]}')
    doc.add_paragraph(f'Generado: {a["generado_en"]}   ·   Analizado con Super Intelligence')
    p = doc.add_paragraph(
        "Borrador para revisión. La persona solicitante verifica cada dato y lo captura ella misma "
        "en el portal oficial del consulado. Ningún dato fue inventado: los campos vacíos no aparecen en ninguna fuente.")
    p.runs[0].italic = True

    doc.add_heading("Resumen", level=1)
    doc.add_paragraph(a["resumen"]["resumen"])
    for r in a["resumen"]["recomendaciones"]:
        doc.add_paragraph(r, style="List Bullet")

    doc.add_heading("Alertas", level=1)
    if not a["alertas"]:
        doc.add_paragraph("Sin alertas.")
    for al in a["alertas"]:
        estado = "revisada" if al["revisada"] else "pendiente"
        doc.add_paragraph(f'[{al["severidad"].upper()}] {al["titulo"]} ({estado}). {al["detalle"]}',
                          style="List Bullet")

    seccion = None
    tabla = None
    for c in a["campos"]:
        if c["seccion"] != seccion:
            seccion = c["seccion"]
            doc.add_heading(seccion, level=1)
            tabla = doc.add_table(rows=1, cols=4)
            tabla.style = "Light Grid Accent 1"
            for i, h in enumerate(["Campo (DS-160)", "Respuesta", "Fuente y fecha", "Estado"]):
                tabla.rows[0].cells[i].text = h
        fila = tabla.add_row().cells
        fila[0].text = f'{c["etiqueta"]}\n{c["etiqueta_ds160"]}'
        fila[1].text = c["valor"] or "—"
        fila[2].text = "\n".join(
            f'{f["fuente_nombre"]} · {(f["fecha"] or "")[:10]}' for f in c["fuentes"]) or "—"
        fila[3].text = ESTADO_TXT[c["estado"]]
        if c["estado"] in ("conflicto", "faltante"):
            for run in fila[3].paragraphs[0].runs:
                run.bold = True
                run.font.color.rgb = RGBColor(0xB4, 0x23, 0x18)

    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()
