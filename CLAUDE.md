# Contexto del proyecto para Claude Code

## Qué es esto

Proyecto para el **Super Intelligence Hackathon · Chihuahua 2026** (sábado 28 de noviembre de 2026). Equipo de 3: Erick (líder técnico, el único que dirige el código), Jazhiel y Dilan (producto, diseño, pitch y video).

- **Track / patrocinador:** SI for Paperwork · Equity Link
- **Reto:** que con un nombre y un expediente salga el documento lleno, con la fuente de cada dato y alertas, listo para que una persona lo firme. Caso de inspiración: Dictamen Legal de Persona Moral de Equity Link (meter razón social, RFC y expediente; leer documentos digitales y escaneados; generar el dictamen en Word editable con fuente y fecha de cada dato; marcar faltantes, inconsistencias y coincidencias en listas **sin inventar nada**; el abogado revisa, decide el estatus y firma).
- **Reglas del track:** solo expedientes ficticios; no saltarse accesos ni condiciones de uso de las plataformas (nada de scraping de SIGER, INE, etc.; usa fuentes simuladas con datos ficticios).
- **Idea:** agente de Super Intelligence que prepara la solicitud de visa americana de turista (B1/B2, formulario DS-160). Con el nombre y CURP de la persona más su expediente (fotos o PDFs de pasaporte, INE, constancia laboral, estados de cuenta), **consulta 5 sistemas**, lee los documentos y devuelve las respuestas del DS-160 listas para copiar, cada una con su fuente y fecha, más alertas de faltantes e inconsistencias. La persona revisa, corrige y envía ella misma en el portal oficial. **El agente nunca entra ni envía nada al portal del consulado.**
- **Usuario objetivo:** personas en México que tramitan su visa americana, y las agencias o despachos que les ayudan a tramitarla.

## Los 5 sistemas (núcleo del reto)

Cada sistema es un conector en `backend/app/sources/` con la misma interfaz: recibe la CURP y regresa `{sistema, consultado_en, datos, estatus}`. Los 5 son **simulados** con datos ficticios (la regla del track prohíbe entrar a plataformas reales), pero con una interfaz que permitiría cambiarlos por la integración real.

| # | Sistema (simulado) | Qué aporta al DS-160 |
| --- | --- | --- |
| 1 | RENAPO (CURP) | Nombre completo, fecha y lugar de nacimiento, nacionalidad |
| 2 | SRE (pasaportes) | Número de pasaporte, fecha de emisión y vencimiento |
| 3 | INE (lista nominal) | Vigencia de credencial y domicilio |
| 4 | SAT (constancia de situación fiscal) | RFC, régimen, actividad económica, domicilio fiscal |
| 5 | IMSS (historial laboral) | Empleador actual, fecha de ingreso, antigüedad |

Además el agente lee los **documentos subidos** con Claude (visión) como sexta fuente.

### Lo que hace la Super Intelligence (el valor real)

1. **Cruza los sistemas entre sí y contra los documentos** y genera alertas. Ejemplos: el domicilio del INE no coincide con el del SAT; el empleador del IMSS no coincide con la constancia laboral; el pasaporte vence en menos de 6 meses; falta comprobante de ingresos.
2. **Llena cada campo del DS-160** con su valor, el sistema o documento de donde salió y la fecha de consulta. Si un dato no aparece en ninguna fuente, lo deja vacío y lo marca como faltante. **Nunca inventa datos.**
3. Asigna a cada campo un estado: `confirmado` (dos fuentes coinciden), `una_fuente`, `conflicto` o `faltante`.

### Datos de demo

En `backend/app/sources/data/` deja 2 personas ficticias:
- **Persona A, expediente limpio:** todo coincide, sale lista para enviar.
- **Persona B, expediente con problemas:** pasaporte por vencer, domicilio distinto entre INE y SAT, y empleador del IMSS distinto al de la constancia.

### Pantallas

1. **Captura:** nombre, CURP y subida de documentos.
2. **Consulta en vivo:** los 5 sistemas aparecen uno por uno con su estado y hora (esto es lo que se luce en el video).
3. **Resultado:** el DS-160 agrupado por secciones, con insignia de fuente en cada campo, panel de alertas, botón para copiar cada respuesta y exportar a PDF o Word.
4. **Revisión:** la persona marca cada alerta como revisada antes de "dar por lista" la solicitud.

Extra si sobra tiempo después de las 5:00 PM: simulador de entrevista consular con voz (ElevenLabs) basado en el expediente.

## Reglas que NO se pueden romper

1. **Nunca uses la abreviatura de "inteligencia artificial" (ni en inglés ni en español).** Ni en código, nombres de variables, archivos, carpetas, rutas, comentarios, commits, README, textos de la interfaz, prompts ni mensajes de error. Siempre di **"Super Intelligence"** o **"SI"**. Ejemplos: `si_service.py`, `SiClient`, `/api/si/analyze`, "Analizado con Super Intelligence". Esto es requisito del patrocinador. Antes de cada commit corre: `git grep -nwiE 'a[i]|i[a]'` y debe salir vacío.
2. **Repo público en GitHub.** No subas llaves ni secretos. Todo va en `.env`, que está en `.gitignore`; deja un `.env.example` sin valores.
3. **Todo se construye hoy y sin código escrito a mano.** Tú (Claude Code) escribes el código.
4. **Nada de HTML estático, landings de Canva ni Artifacts de Claude.** Tiene que ser una app real funcionando en vivo, con backend y datos reales.

## Horario (hora de Chihuahua, UTC-6)

| Hora | Qué pasa |
| --- | --- |
| hasta 1:45 PM | Elegir idea, esqueleto del repo corriendo |
| 1:45 a 5:30 PM | Construir el flujo principal de punta a punta |
| 5:30 a 6:00 PM | Pulir y arreglar bugs. **Nada de funciones nuevas después de las 6:00** |
| 6:00 a 6:30 PM | README final, revisión de la palabra vetada, despliegue |
| 6:30 a 7:00 PM | Grabar video de 2 minutos |
| 7:00 PM | **Se deja de programar** |
| 7 a 8 PM | Revisión de proyectos. 8 PM pitches (solo ganadores de track) |

Prioridad absoluta: **una demo que funcione** sobre muchas funciones a medias.

## Stack

- **Backend:** Python 3.11+, FastAPI, Pydantic, Uvicorn. SQLite si hace falta persistencia (sin montar bases de datos externas).
- **Frontend:** Angular (versión estable más reciente, standalone components, signals), con un sistema de estilos sencillo (Tailwind o Angular Material, lo que ya esté listo más rápido).
- **Super Intelligence:** API de Claude (Anthropic) desde el backend con el SDK oficial `anthropic`. La llave va en `ANTHROPIC_API_KEY` dentro de `.env`. Nunca llames a la API desde el frontend.
- Es el mismo stack que usamos en nuestro proyecto anterior (Podium), así que sigue patrones convencionales y simples.
- Opcionales por premios extra: **ElevenLabs** (voz) y **Clerk** (login). Úsalos solo si encajan con la idea.

## Estructura

```
.
├── CLAUDE.md
├── README.md
├── backend/
│   ├── app/
│   │   ├── main.py          # FastAPI, CORS para localhost:4200
│   │   ├── routers/         # endpoints por recurso
│   │   ├── services/        # lógica y llamadas a Super Intelligence (si_service.py)
│   │   ├── sources/         # los 5 conectores simulados + data/ con personas ficticias
│   │   └── models/          # esquemas Pydantic
│   ├── requirements.txt
│   └── .env.example
└── frontend/                # proyecto Angular (ng new)
```

## Cómo trabajar

- Pasos pequeños: construye, corre y verifica antes de seguir. El backend debe arrancar con `uvicorn app.main:app --reload` y el frontend con `npm start` en todo momento.
- Commits frecuentes con mensajes claros en español (sin la palabra vetada).
- Si algo externo falla (una API, una llave), deja un modo de respaldo con datos de ejemplo para que la demo no se caiga en vivo, y avísame.
- No pierdas tiempo en tests exhaustivos ni en arquitectura de más: es un hackathon de 6 horas.
- Pregúntame antes de agregar dependencias pesadas o cambiar el stack.

## Primera tarea

1. Crear el esqueleto: `backend/` con FastAPI y un endpoint `GET /api/health`, y `frontend/` con Angular mostrando el resultado de ese endpoint.
2. Crear los 5 conectores simulados con las 2 personas ficticias y un endpoint `POST /api/expedientes` que los consulte todos.
3. Agregar `.gitignore` (Python, Node, `.env`) y `.env.example`.
4. Verificar que ambos corren y hacer el primer commit.

## Notas de implementación

- `frontend/package-lock.json` se guarda sin los campos `funding` (algunas dependencias apuntan a un perfil de GitHub cuyo nombre es la palabra vetada). Si `npm install` los vuelve a agregar, quítalos antes del commit con el script de una línea del historial o corre el `git grep` y limpia.
- Backend: `cd backend && .venv\Scripts\python -m uvicorn app.main:app --reload`. Frontend: `cd frontend && npm start`.
- Sin `ANTHROPIC_API_KEY` todo corre en modo respaldo (cruce determinista + documentos ficticios de demo).
- Las imágenes en `frontend/public` se re-codificaron para que sus bytes no disparen el `git grep` de la palabra vetada. Si agregas imágenes nuevas, corre el `git grep` y re-codifícalas si salen.
