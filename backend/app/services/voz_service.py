"""Voz del consul con ElevenLabs (texto a voz). Sin llave, el frontend usa la voz del navegador."""
import json
import logging
import os
import urllib.error
import urllib.request

log = logging.getLogger("voz_service")

# Voz premade de ElevenLabs; se puede cambiar en .env
VOZ_DEFAULT = "pNInz6obpgDQGcFmaJgB"
MODELO_DEFAULT = "eleven_flash_v2_5"


def disponible() -> bool:
    return bool(os.getenv("ELEVENLABS_API_KEY"))


def sintetizar(texto: str) -> bytes | None:
    """Regresa audio MP3 o None si no hay llave o falla la llamada."""
    llave = os.getenv("ELEVENLABS_API_KEY")
    if not llave or not texto.strip():
        return None
    voz = os.getenv("ELEVENLABS_VOICE_ID") or VOZ_DEFAULT
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voz}?output_format=mp3_44100_128"
    cuerpo = json.dumps({
        "text": texto[:1500],
        "model_id": os.getenv("ELEVENLABS_MODEL") or MODELO_DEFAULT,
        "language_code": "es",
        "voice_settings": {"stability": 0.55, "similarity_boost": 0.75},
    }).encode("utf-8")
    req = urllib.request.Request(url, data=cuerpo, method="POST", headers={
        "xi-api-key": llave,
        "Content-Type": "application/json",
        "Accept": "audio/mpeg",
    })
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        log.warning("ElevenLabs respondio %s: %s", e.code, e.read()[:300])
    except Exception as e:  # noqa: BLE001 - la demo no se puede caer
        log.warning("ElevenLabs no disponible: %s", e)
    return None
