from sqlalchemy import Column, Integer, String, Boolean, DateTime, Text, ForeignKey, Enum as SAEnum
from sqlalchemy.orm import relationship
from app.database import Base
from datetime import datetime, timezone
import enum


class UserRole(str, enum.Enum):
    SUPERVISOR = "supervisor"
    HOMEOWNER = "homeowner"
    STUDIO_OWNER = "studio_owner"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    email = Column(String(200), unique=True, index=True, nullable=False)
    hashed_password = Column(String(200), nullable=False)
    role = Column(SAEnum(UserRole), nullable=False)
    site_id = Column(Integer, nullable=True)
    language = Column(String(10), default="en")
    is_active = Column(Boolean, default=True)
    email_verified = Column(Boolean, default=False, nullable=False)
    email_verified_at = Column(DateTime(timezone=True), nullable=True)
    onboarding_completed = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    deleted_at = Column(DateTime(timezone=True), nullable=True)

    # Optional acoustic reference sample (not a production biometric identity system)
    voice_profile_json = Column(Text, nullable=True)
    voice_enrollment_phrase = Column(String(300), nullable=True)
    voice_enrolled_at = Column(DateTime(timezone=True), nullable=True)
    voice_consent_given_at = Column(DateTime(timezone=True), nullable=True)

    # Relationships
    supervised_changes = relationship(
        "ChangeOrder", foreign_keys="ChangeOrder.supervisor_id", back_populates="supervisor"
    )
    homeowner_changes = relationship(
        "ChangeOrder", foreign_keys="ChangeOrder.homeowner_id", back_populates="homeowner"
    )
    approval_records = relationship("ApprovalRecord", back_populates="approver")
    change_history = relationship("ChangeHistory", back_populates="changed_by_user")


class EmailVerificationToken(Base):
    __tablename__ = "email_verification_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    token_hash = Column(String(128), nullable=False, unique=True, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    token_hash = Column(String(128), nullable=False, unique=True, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
