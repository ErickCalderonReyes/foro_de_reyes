# SI for Visa

**Super Intelligence Hackathon · Chihuahua 2026 · Track SI for Paperwork (Equity Link)**

Con el nombre y la CURP de una persona, SI for Visa consulta 5 sistemas (RENAPO, SRE, INE, SAT e IMSS), lee su
expediente (fotos o PDF) con Super Intelligence y devuelve las respuestas del formulario **DS-160** de la visa
americana B1/B2 listas para copiar. Cada respuesta trae su **fuente**, su **fecha de consulta** y un **estado**,
más un panel de **alertas** de faltantes e inconsistencias. La persona revisa, marca las alertas y envía ella misma
en el portal oficial. **El agente nunca entra ni envía nada al portal del consulado y nunca inventa datos.**

## Flujo

1. **Captura:** nombre, CURP y subida opcional de documentos.
2. **Consulta en vivo:** los 5 sistemas se consultan uno por uno con su estado y hora; luego se leen los documentos y se cruzan las fuentes.
3. **Resultado:** el DS-160 por secciones, con insignia de fuente en cada campo, estado (`confirmado`, `una_fuente`, `conflicto`, `faltante`), botón para copiar, panel de alertas y exportación a Word o PDF.
4. **Revisión:** la persona marca cada alerta como revisada antes de dar por lista la solicitud.
5. **Ensayo de entrevista:** un cónsul con voz (ElevenLabs) hace preguntas basadas en el propio expediente; la persona responde con el micrófono o escribiendo y Super Intelligence evalúa si su respuesta es clara y coincide con sus documentos.

## Qué hace la Super Intelligence

- **Cruza** los sistemas entre sí y contra los documentos: domicilio INE vs SAT, empleador IMSS vs constancia laboral, pasaporte por vencer, comprobante de ingresos faltante, nombre capturado vs RENAPO.
- **Llena** cada campo con su valor y su fuente. Si un dato no está en ninguna fuente, lo deja vacío y lo marca como faltante.
- **Lee** fotos y PDF del expediente con la API de Claude (visión) y extrae solo lo que aparece escrito.
- **Resume** el expediente y recomienda acciones usando solo los campos y alertas calculados.

Sin `ANTHROPIC_API_KEY` la app funciona en **modo respaldo**: el cruce de fuentes es determinista, el resumen se arma
con reglas y se usan los documentos ficticios del expediente de demo. La demo no se cae.

## Datos de demo (100% ficticios)

| Persona | CURP | Qué muestra |
| --- | --- | --- |
| A · expediente limpio | `MERL900315MCHNSR08` | Todo coincide; sale sin alertas graves |
| B · expediente con problemas | `RUTC850722HCHZRR04` | Pasaporte vence en menos de 6 meses, domicilio INE ≠ SAT, empleador IMSS ≠ constancia, falta comprobante de ingresos |
| C · expediente con documentos | `MOCA920514HCHNRR04` | Alejandro Montoya: sube sus 7 documentos (acta, CURP, INE, pasaporte, IMSS, CFE, estado de cuenta) y todo se confirma |
| D · expediente incompleto | `TOVM950822MCHRGR03` | Sin registro en SAT ni IMSS, INE vencida y sin documentos: cada faltante trae su enlace oficial y botón para subir el documento |

Cualquier otra CURP regresa "sin registro" en los 5 sistemas. Los conectores viven en `backend/app/sources/`, todos con
la misma interfaz (`consultar(curp) -> {sistema, consultado_en, datos, estatus}`), listos para cambiarse por la
integración oficial. No se hace scraping de ninguna plataforma.

## Cómo correrlo

Requisitos: Python 3.11+ y Node 20+.

```bash
# Backend
cd backend
python -m venv .venv
.venv\Scripts\activate        # Windows  (en macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt
copy .env.example .env        # y pon tu ANTHROPIC_API_KEY (opcional)
uvicorn app.main:app --reload # http://localhost:8000/docs
```

```bash
# Frontend
cd frontend
npm install
npm start                     # http://localhost:4200
```

## API

| Método | Ruta | Qué hace |
| --- | --- | --- |
| GET | `/api/health` | Estado del backend y de la conexión con Super Intelligence |
| GET | `/api/demo/personas` | Personas ficticias de demo |
| POST | `/api/expedientes` | Crea un expediente `{nombre, curp, consultar?}`; con `consultar: true` consulta los 5 sistemas de una vez |
| POST | `/api/expedientes/{id}/consultas/{sistema}` | Consulta un sistema (`renapo`, `sre`, `ine`, `sat`, `imss`) |
| POST | `/api/expedientes/{id}/documentos` | Sube fotos o PDF (multipart `archivos`) y los lee con Super Intelligence |
| POST | `/api/expedientes/{id}/analisis` | Cruza fuentes, llena el DS-160, genera alertas y resumen |
| POST | `/api/expedientes/{id}/alertas/{alerta}/revisar` | Marca una alerta como revisada |
| POST | `/api/expedientes/{id}/lista` | Da por lista la solicitud (requiere todas las alertas revisadas) |
| POST | `/api/expedientes/{id}/entrevista` | Genera las preguntas del ensayo de entrevista según el expediente |
| POST | `/api/expedientes/{id}/entrevista/responder` | Evalúa una respuesta (retro inmediata y luego la de Super Intelligence) |
| POST | `/api/voz` | Convierte texto en la voz del cónsul con ElevenLabs |
| GET | `/api/expedientes/{id}/export.docx` | DS-160 prellenado en Word editable, con fuente y fecha de cada dato |

## Stack

- **Backend:** Python, FastAPI, Pydantic, SDK oficial `anthropic`, python-docx.
- **Frontend:** Angular (standalone components y signals).
- **Super Intelligence:** API de Claude, llamada solo desde el backend; la llave vive en `backend/.env`.
- **Voz:** ElevenLabs (texto a voz) para el cónsul; sin llave se usa la voz del navegador. El micrófono usa el reconocimiento de voz del navegador (Chrome o Edge).

## Equipo

Erick (técnico), Jazhiel y Dilan (producto, diseño, pitch y video). Construido con Claude y Claude Code.
