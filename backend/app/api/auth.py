"""
Auth routes: login, registration, email verification, password reset,
change password, account deletion, onboarding state, language preference,
and optional acoustic voice sample enrollment.
"""
import hashlib
import json
import re
import secrets
import smtplib
import uuid
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from typing import Optional, List

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from pydantic import BaseModel, ConfigDict, Field, field_validator
from slowapi import Limiter
from slowapi.util import get_remote_address
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.models.change_order import Site
from app.models.user import User, UserRole, EmailVerificationToken, PasswordResetToken
from app.services.auth_service import (
    authenticate_user, create_access_token, decode_token,
    get_password_hash, get_user_by_email, verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/token")
limiter = Limiter(key_func=get_remote_address)


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _try_send_smtp_email(to_email: str, subject: str, body_text: str) -> bool:
    if not settings.SMTP_HOST:
        return False
    try:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = settings.SMTP_FROM
        msg["To"] = to_email
        msg.set_content(body_text)
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=8) as server:
            server.starttls()
            if settings.SMTP_USER and settings.SMTP_PASSWORD:
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)
        return True
    except Exception:
        return False


class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user_id: int
    name: str
    email: str
    role: str
    site_id: Optional[int]
    site_name: Optional[str] = None
    language: str
    email_verified: bool = True
    onboarding_completed: bool = False
    voice_enrolled: bool = False


class UserOut(BaseModel):
    id: int
    name: str
    email: str
    role: str
    site_id: Optional[int]
    site_name: Optional[str] = None
    language: str
    email_verified: bool = True
    onboarding_completed: bool = False
    voice_enrolled: bool = False
    voice_enrollment_phrase: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: str = Field(..., min_length=5, max_length=200)
    password: str = Field(..., min_length=8, max_length=100)
    role: str = Field(default="studio_owner")
    studio_site_name: Optional[str] = Field(default=None, max_length=150)
    language: str = Field(default="en")

    @field_validator("email", mode="before")
    @classmethod
    def validate_email_fmt(cls, v: str) -> str:
        val = (v or "").strip().lower()
        if not _EMAIL_RE.match(val):
            raise ValueError("Invalid email address")
        return val


class EmailVerifyRequest(BaseModel):
    token: str = Field(..., min_length=10, max_length=256)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=200)

    @field_validator("email", mode="before")
    @classmethod
    def validate_fp_email(cls, v: str) -> str:
        val = (v or "").strip().lower()
        if not _EMAIL_RE.match(val):
            raise ValueError("Invalid email address")
        return val


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=10, max_length=256)
    new_password: str = Field(..., min_length=8, max_length=100)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=100)
    new_password: str = Field(..., min_length=8, max_length=100)


class DeleteAccountRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=100)
    confirmation_text: str = Field(..., min_length=6, max_length=20)


class LanguageUpdate(BaseModel):
    language: str


class OnboardingUpdate(BaseModel):
    completed: bool = True


class VoiceEnrollRequest(BaseModel):
    voice_signature: List[float] = Field(..., min_length=8, max_length=64)
    phrase: str = Field(..., min_length=3, max_length=300)
    consent_given: bool = True


async def _resolve_user_site(db: AsyncSession, user: User) -> tuple[Optional[int], Optional[str]]:
    if user.site_id:
        site = await db.get(Site, user.site_id)
        if site and site.is_active:
            return site.id, site.name
    if user.role == UserRole.STUDIO_OWNER:
        res = await db.execute(
            select(Site).where(Site.studio_owner_id == user.id, Site.is_active == True).order_by(Site.id).limit(1)
        )
        site = res.scalar_one_or_none()
        if site:
            return site.id, site.name
    return user.site_id, None


async def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db)
) -> User:
    payload = decode_token(token)
    if not payload:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")
    email = payload.get("sub")
    if not email:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    user = await get_user_by_email(db, email)
    if not user or not user.is_active or user.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive")
    return user


@router.post("/token", response_model=TokenResponse)
@limiter.limit("30/minute")
async def login(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db)
):
    user = await authenticate_user(db, form_data.username, form_data.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    resolved_site_id, resolved_site_name = await _resolve_user_site(db, user)
    token = create_access_token({
        "sub": user.email,
        "uid": user.id,
        "role": user.role.value,
        "site_id": resolved_site_id,
    })
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user_id=user.id,
        name=user.name,
        email=user.email,
        role=user.role.value,
        site_id=resolved_site_id,
        site_name=resolved_site_name,
        language=user.language,
        email_verified=bool(user.email_verified),
        onboarding_completed=bool(user.onboarding_completed),
        voice_enrolled=bool(user.voice_profile_json),
    )


@router.post("/register", status_code=201)
@limiter.limit("10/minute")
async def register(
    request: Request,
    payload: RegisterRequest,
    db: AsyncSession = Depends(get_db),
):
    email_norm = payload.email.lower().strip()
    existing = await get_user_by_email(db, email_norm)
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists")

    try:
        role_enum = UserRole(payload.role)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid role selection")

    if payload.language not in ("en", "hi", "te", "ta"):
        raise HTTPException(status_code=400, detail="Unsupported language")

    # Create an isolated site for the newly registered user so existing demo sites remain strictly isolated
    site_name = (payload.studio_site_name or "").strip() or f"{payload.name.strip()}'s Studio Project"
    new_site = Site(name=site_name, address="Workspace Site")
    db.add(new_site)
    await db.flush()

    user = User(
        name=payload.name.strip(),
        email=email_norm,
        hashed_password=get_password_hash(payload.password),
        role=role_enum,
        site_id=new_site.id if role_enum != UserRole.STUDIO_OWNER else None,
        language=payload.language,
        is_active=True,
        email_verified=False,
        onboarding_completed=False,
    )
    db.add(user)
    await db.flush()
    if role_enum == UserRole.STUDIO_OWNER:
        new_site.studio_owner_id = user.id

    raw_verif = secrets.token_urlsafe(32)
    verif_rec = EmailVerificationToken(
        user_id=user.id,
        token_hash=_hash_token(raw_verif),
        expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
    )
    db.add(verif_rec)
    await db.commit()

    sent_email = _try_send_smtp_email(
        user.email,
        "Verify your SHILPI account",
        f"Hello {user.name},\n\nVerify your email using token: {raw_verif}\n",
    )

    resolved_site_id, resolved_site_name = await _resolve_user_site(db, user)
    jwt_token = create_access_token({
        "sub": user.email,
        "uid": user.id,
        "role": user.role.value,
        "site_id": resolved_site_id,
    })

    response = {
        "access_token": jwt_token,
        "token_type": "bearer",
        "user_id": user.id,
        "name": user.name,
        "email": user.email,
        "role": user.role.value,
        "site_id": resolved_site_id,
        "site_name": resolved_site_name,
        "language": user.language,
        "email_verified": False,
        "onboarding_completed": False,
        "voice_enrolled": False,
        "delivery_mode": "smtp" if sent_email else "development_preview",
    }
    if settings.DEBUG and not sent_email:
        response["dev_verification_token"] = raw_verif
    return response


@router.post("/verify-email")
@limiter.limit("20/minute")
async def verify_email(
    request: Request,
    payload: EmailVerifyRequest,
    db: AsyncSession = Depends(get_db),
):
    token_hash = _hash_token(payload.token.strip())
    res = await db.execute(
        select(EmailVerificationToken).where(EmailVerificationToken.token_hash == token_hash)
    )
    rec = res.scalar_one_or_none()
    now = datetime.now(timezone.utc)
    if not rec or rec.used_at is not None:
        raise HTTPException(status_code=400, detail="Verification token is invalid or already used")

    expires_at = rec.expires_at if rec.expires_at.tzinfo else rec.expires_at.replace(tzinfo=timezone.utc)
    if expires_at < now:
        raise HTTPException(status_code=400, detail="Verification token has expired")

    user = await db.get(User, rec.user_id)
    if not user or not user.is_active:
        raise HTTPException(status_code=404, detail="User not found")

    rec.used_at = now
    user.email_verified = True
    user.email_verified_at = now
    await db.commit()
    return {"email_verified": True, "email": user.email}


@router.post("/resend-verification")
@limiter.limit("5/minute")
async def resend_verification(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.email_verified:
        return {"email_verified": True, "message": "Email is already verified."}

    raw_verif = secrets.token_urlsafe(32)
    db.add(EmailVerificationToken(
        user_id=current_user.id,
        token_hash=_hash_token(raw_verif),
        expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
    ))
    await db.commit()

    sent_email = _try_send_smtp_email(
        current_user.email,
        "SHILPI Email Verification",
        f"Verify your SHILPI email using token: {raw_verif}\n",
    )
    res = {
        "sent": True,
        "delivery_mode": "smtp" if sent_email else "development_preview",
        "message": "Verification token generated.",
    }
    if settings.DEBUG and not sent_email:
        res["dev_verification_token"] = raw_verif
    return res


@router.post("/forgot-password")
@limiter.limit("5/minute")
async def forgot_password(
    request: Request,
    payload: ForgotPasswordRequest,
    db: AsyncSession = Depends(get_db),
):
    user = await get_user_by_email(db, payload.email)
    dev_token = None
    sent_email = False
    if user and user.is_active and user.deleted_at is None:
        raw_reset = secrets.token_urlsafe(32)
        db.add(PasswordResetToken(
            user_id=user.id,
            token_hash=_hash_token(raw_reset),
            expires_at=datetime.now(timezone.utc) + timedelta(hours=1),
        ))
        await db.commit()
        sent_email = _try_send_smtp_email(
            user.email,
            "SHILPI Password Reset",
            f"Reset your SHILPI password using token: {raw_reset}\nValid for 1 hour.",
        )
        if settings.DEBUG and not sent_email:
            dev_token = raw_reset

    resp = {
        "message": "If an account matches that email, password reset instructions have been prepared.",
        "delivery_mode": "smtp" if sent_email else "development_preview",
    }
    if dev_token and settings.DEBUG:
        resp["dev_reset_token"] = dev_token
    return resp


@router.post("/reset-password")
@limiter.limit("10/minute")
async def reset_password(
    request: Request,
    payload: ResetPasswordRequest,
    db: AsyncSession = Depends(get_db),
):
    token_hash = _hash_token(payload.token.strip())
    res = await db.execute(select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash))
    rec = res.scalar_one_or_none()
    now = datetime.now(timezone.utc)
    if not rec or rec.used_at is not None:
        raise HTTPException(status_code=400, detail="Reset token is invalid or already used")

    expires_at = rec.expires_at if rec.expires_at.tzinfo else rec.expires_at.replace(tzinfo=timezone.utc)
    if expires_at < now:
        raise HTTPException(status_code=400, detail="Reset token has expired")

    user = await db.get(User, rec.user_id)
    if not user or not user.is_active:
        raise HTTPException(status_code=404, detail="Account unavailable")

    user.hashed_password = get_password_hash(payload.new_password)
    rec.used_at = now
    await db.commit()
    return {"reset": True, "message": "Password updated. You can now sign in with your new password."}


@router.post("/change-password")
async def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    current_user.hashed_password = get_password_hash(payload.new_password)
    await db.commit()
    return {"updated": True}


@router.get("/me", response_model=UserOut)
async def get_me(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    resolved_site_id, resolved_site_name = await _resolve_user_site(db, current_user)
    return UserOut(
        id=current_user.id,
        name=current_user.name,
        email=current_user.email,
        role=current_user.role.value,
        site_id=resolved_site_id,
        site_name=resolved_site_name,
        language=current_user.language,
        email_verified=bool(current_user.email_verified),
        onboarding_completed=bool(current_user.onboarding_completed),
        voice_enrolled=bool(current_user.voice_profile_json),
        voice_enrollment_phrase=current_user.voice_enrollment_phrase,
    )


@router.patch("/me/language")
async def update_language(
    payload: LanguageUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    if payload.language not in ("en", "hi", "te", "ta"):
        raise HTTPException(status_code=400, detail="Unsupported language")
    current_user.language = payload.language
    await db.commit()
    return {"language": payload.language}


@router.patch("/me/onboarding")
async def update_onboarding(
    payload: OnboardingUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    current_user.onboarding_completed = bool(payload.completed)
    await db.commit()
    return {"onboarding_completed": current_user.onboarding_completed}


@router.delete("/me")
async def delete_account(
    payload: DeleteAccountRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if payload.confirmation_text.strip() != "DELETE":
        raise HTTPException(status_code=400, detail="Type DELETE exactly to confirm account deletion")
    if not verify_password(payload.current_password, current_user.hashed_password):
        raise HTTPException(status_code=403, detail="Incorrect password")

    now = datetime.now(timezone.utc)
    # Anonymize & deactivate so linked site audit history remains intact without leaking PII
    current_user.is_active = False
    current_user.deleted_at = now
    current_user.name = "Deleted Account"
    current_user.email = f"deleted-{current_user.id}-{uuid.uuid4().hex[:8]}@deleted.shilpi.local"
    current_user.hashed_password = get_password_hash(secrets.token_urlsafe(24))
    current_user.voice_profile_json = None
    current_user.voice_enrollment_phrase = None
    current_user.voice_enrolled_at = None
    await db.commit()
    return {"deleted": True}


@router.post("/voice-enroll")
async def enroll_voice(
    payload: VoiceEnrollRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Save optional acoustic voice reference sample after explicit user consent."""
    if not payload.consent_given:
        raise HTTPException(status_code=400, detail="Explicit microphone recording consent is required")
    norm = sum(x * x for x in payload.voice_signature)
    if norm <= 0:
        raise HTTPException(status_code=400, detail="Silent or invalid voice signature")

    now = datetime.now(timezone.utc)
    current_user.voice_profile_json = json.dumps([round(float(x), 6) for x in payload.voice_signature])
    current_user.voice_enrollment_phrase = payload.phrase.strip()
    current_user.voice_enrolled_at = now
    current_user.voice_consent_given_at = now
    await db.commit()

    return {
        "voice_enrolled": True,
        "voice_enrolled_at": current_user.voice_enrolled_at.isoformat(),
        "phrase": current_user.voice_enrollment_phrase,
        "note": "Acoustic sample saved as optional confirmation evidence (not a biometric identity guarantee).",
    }
