"""Optional Plivo account check and wire formats. No live dispatch or public routes."""

import base64, hashlib, hmac, os, re
from urllib.parse import urlsplit
from xml.etree.ElementTree import Element, SubElement, tostring
from typing import Literal
import httpx
from pydantic import BaseModel, ConfigDict, Field


class Settings(BaseModel):
    model_config = ConfigDict(extra="forbid")
    provider: Literal["Simulator", "Plivo", "Exotel"] = "Simulator"
    number: str = Field(default="", pattern=r"^(?:|\+91[0-9]{10})$")
    incoming: Literal["Disabled", "AI assistant", "Operator"] = "Disabled"
    outgoing: Literal["Disabled", "Internal preview"] = "Disabled"
    codec: Literal["PCM 16000", "PCM 8000", "G711 mu-law"] = "PCM 16000"
    test_mode: Literal[True] = True


def credentials(org):
    prefix = f"RREX_PLIVO_{org}_"
    key = os.getenv(prefix + "AUTH_ID", "")
    token = os.getenv(prefix + "AUTH_TOKEN", "")
    if re.fullmatch("[a-zA-Z0-9]{8,64}", key) and token:
        return key, token
    return None


def verify_v3(url, params, nonce, signature, token):
    """Single-value form POST. Caller supplies a trusted canonical URL and enforces replay protection."""
    if not nonce or not signature or not token or not url.startswith("https://"):
        return False
    payload = url + "".join(k + params[k] for k in sorted(params)) + "." + nonce
    expected = base64.b64encode(
        hmac.digest(token.encode(), payload.encode(), hashlib.sha256)
    )
    return any(
        hmac.compare_digest(expected, part.strip().encode())
        for part in signature.split(",")
    )


def stream_xml(uri, codec):
    parsed = urlsplit(uri)
    if (
        parsed.scheme != "wss"
        or not parsed.hostname
        or parsed.username
        or parsed.fragment
    ):
        raise ValueError("Require a trusted secure media URL")
    content = {
        "PCM 16000": "audio/x-l16;rate=16000",
        "PCM 8000": "audio/x-l16;rate=8000",
        "G711 mu-law": "audio/x-mulaw;rate=8000",
    }[codec]
    root = Element("Response")
    SubElement(
        root, "Stream", bidirectional="true", keepCallAlive="true", contentType=content
    ).text = uri
    return tostring(root, encoding="unicode")


def playback(raw, codec):
    return {
        "event": "playAudio",
        "media": {
            "contentType": "audio/x-mulaw" if codec == "G711 mu-law" else "audio/x-l16",
            "sampleRate": "16000" if codec == "PCM 16000" else "8000",
            "payload": base64.b64encode(raw).decode(),
        },
    }


def dial_preview(org, settings, target, stopped):
    allowed = os.getenv(f"RREX_PLIVO_{org}_INTERNAL", "").split(",")
    if (
        stopped
        or settings.provider != "Plivo"
        or not settings.number
        or settings.outgoing != "Internal preview"
        or not re.fullmatch(r"\+91\d{10}", target)
        or target not in allowed
    ):
        raise PermissionError("Internal preview is not authorized")
    return {"from": settings.number, "to": target, "answer_method": "POST"}


async def check(org, provider, transport=None):
    if provider == "Simulator":
        return "Simulator ready. No carrier connection."
    if provider != "Plivo":
        return "Exotel is research only."
    auth = credentials(org)
    if not auth:
        return "Configure the workspace credentials on the API server."
    try:
        async with httpx.AsyncClient(
            auth=auth, timeout=6, trust_env=False, transport=transport
        ) as client:
            r = await client.get(f"https://api.plivo.com/v1/Account/{auth[0]}/")
            if r.status_code == 200 and r.json().get("auth_id") == auth[0]:
                return "Plivo account authenticated. Number and media unverified."
    except (httpx.HTTPError, ValueError, AttributeError):
        pass
    return "Account verification failed. Check credentials and connectivity."
