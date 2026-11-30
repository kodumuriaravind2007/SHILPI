"""
Voice API: Speech-to-text, TTS, NLU extraction, language detection, combined readback.
"""
import base64
from fastapi import APIRouter, Depends, UploadFile, File, Form, HTTPException, Request
from pydantic import BaseModel, Field
from slowapi import Limiter
from slowapi.util import get_remote_address
from typing import Optional

from app.api.auth import get_current_user
from app.models.user import User
from app.services.voice_service import (
    transcribe_audio_deepgram, synthesize_speech_openai, synthesize_speech_female_neural,
    extract_change_fields, build_readback_text, build_speech_readback_text,
    build_ambiguous_option_payload, confirm_phrase_detected, change_phrase_detected,
    digit_by_digit, format_indian_currency, detect_language_from_text,
)
from app.config import settings

router = APIRouter(prefix="/voice", tags=["voice"])
limiter = Limiter(key_func=get_remote_address)

ALLOWED_AUDIO_MIME_PREFIXES = ("audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav", "video/webm")


class ExtractRequest(BaseModel):
    transcript: str = Field(..., max_length=2000)
    language: str = "en"


class ReadbackRequest(BaseModel):
    item: str = Field(..., min_length=1, max_length=200)
    quantity: int = Field(..., ge=1, le=10000)
    room: str = Field(..., min_length=1, max_length=100)
    finish: Optional[str] = Field(default=None, max_length=100)
    total_price: float = Field(..., gt=0, le=100_000_000)
    language: str = "en"
    ambiguity_resolved: bool = False


class SynthRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    language: str = "en"


@router.post("/extract")
async def extract_fields(payload: ExtractRequest, current_user: User = Depends(get_current_user)):
    """NLU: extract structured fields + auto-follow recognized language + standardized ambiguity contract."""
    fields = extract_change_fields(payload.transcript)
    detected_lang = detect_language_from_text(payload.transcript, payload.language)
    ambiguous_price = build_ambiguous_option_payload(fields.get("total_price"), "price", detected_lang)
    ambiguous_quantity = build_ambiguous_option_payload(fields.get("quantity"), "quantity", detected_lang)
    requires_clarification = bool(ambiguous_price or ambiguous_quantity)

    readback_preview = None
    if not requires_clarification and fields.get("item") and fields.get("room") and fields.get("total_price"):
        qty = fields.get("quantity") or 1
        readback_preview = {
            "readback_text": build_readback_text(
                fields["item"], qty, fields["room"], fields.get("finish"), fields["total_price"], detected_lang
            ),
            "speech_text": build_speech_readback_text(
                fields["item"], qty, fields["room"], fields.get("finish"), fields["total_price"], detected_lang
            ),
            "price_digits": digit_by_digit(fields["total_price"]),
            "qty_digits": digit_by_digit(qty),
            "formatted_price": format_indian_currency(fields["total_price"]),
        }

    return {
        "fields": fields,
        "transcript": payload.transcript,
        "detected_language": detected_lang,
        "ambiguous_price": ambiguous_price,
        "ambiguous_quantity": ambiguous_quantity,
        "requires_clarification": requires_clarification,
        "readback_preview": readback_preview,
    }


@router.post("/readback")
async def get_readback(payload: ReadbackRequest, current_user: User = Depends(get_current_user)):
    ambiguous_price = (
        None if payload.ambiguity_resolved
        else build_ambiguous_option_payload(payload.total_price, "price", payload.language)
    )
    ambiguous_quantity = (
        None if payload.ambiguity_resolved
        else build_ambiguous_option_payload(payload.quantity, "quantity", payload.language)
    )
    requires_clarification = bool(ambiguous_price or ambiguous_quantity)

    display_text = build_readback_text(
        payload.item, payload.quantity, payload.room,
        payload.finish, payload.total_price, payload.language
    )
    speech_text = build_speech_readback_text(
        payload.item, payload.quantity, payload.room,
        payload.finish, payload.total_price, payload.language
    )
    return {
        "readback_text": None if requires_clarification else display_text,
        "speech_text": None if requires_clarification else speech_text,
        "ambiguous_price": ambiguous_price,
        "ambiguous_quantity": ambiguous_quantity,
        "requires_clarification": requires_clarification,
        "ready_for_confirmation": not requires_clarification,
        "price_digits": digit_by_digit(payload.total_price),
        "qty_digits": digit_by_digit(payload.quantity),
        "formatted_price": format_indian_currency(payload.total_price),
    }


@router.post("/transcribe")
@limiter.limit("30/minute")
async def transcribe(
    request: Request,
    audio: UploadFile = File(...),
    language: str = Form(default="en"),
    current_user: User = Depends(get_current_user),
):
    if audio.content_type and not any(audio.content_type.lower().startswith(p) for p in ALLOWED_AUDIO_MIME_PREFIXES):
        raise HTTPException(status_code=400, detail="Unsupported audio MIME type")

    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio upload")
    if len(audio_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Audio file too large (max 10MB)")

    if not settings.DEEPGRAM_API_KEY:
        return {
            "transcript": "",
            "confidence": 0.0,
            "language": language,
            "error": "DEEPGRAM_KEY_NOT_SET",
            "message": "Deepgram API key not set. Using browser Web Speech API instead."
        }

    return await transcribe_audio_deepgram(audio_bytes, language)


@router.post("/synthesize")
async def synthesize(payload: SynthRequest, current_user: User = Depends(get_current_user)):
    """AI Reply Voice: OpenAI female voice if key set, else neural female voice (Neerja/Swara/Shruti/Pallavi)."""
    audio = None
    voice_label = None
    if settings.OPENAI_API_KEY:
        audio = await synthesize_speech_openai(payload.text, payload.language)
        if audio:
            voice_label = "Nova (Female)"

    if not audio:
        audio = await synthesize_speech_female_neural(payload.text, payload.language)
        if audio:
            voice_label = {
                "en": "Neerja (Female Neural)",
                "hi": "Swara (Female Neural)",
                "te": "Shruti (Female Neural)",
                "ta": "Pallavi (Female Neural)",
            }.get(payload.language, "Neerja (Female Neural)")

    if not audio:
        return {
            "audio_base64": None,
            "error": "TTS_OFFLINE_FALLBACK",
            "message": "Using browser female SpeechSynthesis fallback.",
            "text": payload.text,
        }

    return {
        "audio_base64": base64.b64encode(audio).decode("utf-8"),
        "content_type": "audio/mp3",
        "voice_name": voice_label,
        "text": payload.text,
    }


@router.post("/check-confirmation")
async def check_confirmation(payload: dict, current_user: User = Depends(get_current_user)):
    transcript = str(payload.get("transcript", ""))
    language = str(payload.get("language", "en"))
    return {
        "is_confirm": confirm_phrase_detected(transcript, language),
        "is_change": change_phrase_detected(transcript),
    }


@router.get("/status")
async def voice_status():
    return {
        "deepgram": bool(settings.DEEPGRAM_API_KEY),
        "openai_tts": bool(settings.OPENAI_API_KEY),
        "female_neural_tts": True,
        "browser_stt_fallback": True,
        "browser_tts_fallback": True,
    }
