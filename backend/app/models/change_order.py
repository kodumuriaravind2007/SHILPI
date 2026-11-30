from sqlalchemy import (
    Column, Integer, String, Float, Numeric, Boolean, DateTime,
    ForeignKey, Enum as SAEnum, Text, UniqueConstraint
)
from sqlalchemy.orm import relationship
from app.database import Base
from datetime import datetime, timezone
import enum


class ChangeStatus(str, enum.Enum):
    DRAFT = "draft"
    AWAITING_APPROVAL = "awaiting_approval"
    APPROVED = "approved"
    REAPPROVAL_NEEDED = "reapproval_needed"
    REJECTED = "rejected"


class ChangeOrder(Base):
    __tablename__ = "change_orders"
    __table_args__ = (
        UniqueConstraint("site_id", "client_request_id", name="uq_site_client_request"),
    )

    id = Column(Integer, primary_key=True, index=True)
    site_id = Column(Integer, ForeignKey("sites.id"), nullable=False, index=True)
    supervisor_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    homeowner_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    # Client idempotency key
    client_request_id = Column(String(64), nullable=True, index=True)

    # Relationships to parent started order or linked materials order
    parent_change_order_id = Column(Integer, ForeignKey("change_orders.id"), nullable=True)
    linked_materials_order_id = Column(Integer, ForeignKey("materials_orders.id"), nullable=True)

    # Core scope fields
    item = Column(String(200), nullable=False)
    quantity = Column(Integer, nullable=False, default=1)
    room = Column(String(100), nullable=False)
    finish = Column(String(100), nullable=True)
    unit_price = Column(Numeric(12, 2), nullable=True)
    total_price = Column(Numeric(12, 2), nullable=False, default=0)
    total_price_paise = Column(Integer, nullable=False, default=0)
    description = Column(Text, nullable=True)

    # Custom carpentry / material / installation specs JSON
    specs_json = Column(Text, nullable=True)
    requested_by_role = Column(String(30), default="supervisor", nullable=False)

    # Status & version
    status = Column(SAEnum(ChangeStatus), default=ChangeStatus.DRAFT, nullable=False, index=True)
    version = Column(Integer, default=1, nullable=False)

    # Voice transcript & exact supervisor confirmed readback snapshot
    voice_transcript = Column(Text, nullable=True)
    confirmed_text = Column(Text, nullable=True)
    supervisor_confirmed_at = Column(DateTime(timezone=True), nullable=True)
    supervisor_confirmed_version = Column(Integer, nullable=True)

    # Approval tracking (valid only when version == approved_version and status == APPROVED)
    approved_total_price = Column(Numeric(12, 2), nullable=True)
    approved_total_price_paise = Column(Integer, nullable=True)
    approved_at = Column(DateTime(timezone=True), nullable=True)
    approved_version = Column(Integer, nullable=True)

    # Work started tracking (first start is permanently immutable)
    work_started_at = Column(DateTime(timezone=True), nullable=True)
    work_started_had_approval = Column(Boolean, nullable=True)
    work_started_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    work_started_override = Column(Boolean, default=False)

    # Timestamps
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
    sent_at = Column(DateTime(timezone=True), nullable=True)

    # Relationships
    site = relationship("Site", back_populates="change_orders")
    supervisor = relationship("User", foreign_keys=[supervisor_id], back_populates="supervised_changes")
    homeowner = relationship("User", foreign_keys=[homeowner_id], back_populates="homeowner_changes")
    work_started_by = relationship("User", foreign_keys=[work_started_by_id])
    linked_materials_order = relationship("MaterialsOrder", foreign_keys=[linked_materials_order_id])
    approval_records = relationship("ApprovalRecord", back_populates="change_order", cascade="all, delete-orphan", order_by="ApprovalRecord.decided_at")
    history = relationship("ChangeHistory", back_populates="change_order", cascade="all, delete-orphan", order_by="ChangeHistory.created_at")
    evidence_items = relationship("ChangeEvidence", back_populates="change_order", cascade="all, delete-orphan", order_by="ChangeEvidence.created_at")


class ApprovalRecord(Base):
    """Immutable record of each approval/rejection decision + exact frozen snapshot."""
    __tablename__ = "approval_records"

    id = Column(Integer, primary_key=True, index=True)
    change_order_id = Column(Integer, ForeignKey("change_orders.id"), nullable=False, index=True)
    approver_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    action = Column(String(20), nullable=False)   # "approved" | "rejected"
    version_at_decision = Column(Integer, nullable=False)
    total_price_at_decision = Column(Numeric(12, 2), nullable=False)
    total_price_paise_at_decision = Column(Integer, nullable=True)
    confirmed_text_at_decision = Column(Text, nullable=True)
    snapshot_json = Column(Text, nullable=True)

    # Authorization method & optional recorded voice evidence
    approval_method = Column(String(50), default="authenticated_account", nullable=False)
    voice_consent_given = Column(Boolean, default=False, nullable=False)
    step1_confirmed_at = Column(DateTime(timezone=True), nullable=True)
    voice_transcript = Column(Text, nullable=True)
    voice_match_score = Column(Float, nullable=True)
    audio_proof_base64 = Column(Text, nullable=True)

    decided_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    server_timestamp = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    change_order = relationship("ChangeOrder", back_populates="approval_records")
    approver = relationship("User", back_populates="approval_records")


class ChangeHistory(Base):
    """Immutable audit trail for every field change."""
    __tablename__ = "change_history"

    id = Column(Integer, primary_key=True, index=True)
    change_order_id = Column(Integer, ForeignKey("change_orders.id"), nullable=False, index=True)
    changed_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    field_name = Column(String(50), nullable=False)
    old_value = Column(Text, nullable=True)
    new_value = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    change_order = relationship("ChangeOrder", back_populates="history")
    changed_by_user = relationship("User", back_populates="change_history")


class ChangeEvidence(Base):
    """Authenticated site/design/completion evidence photo attached to a specific version."""
    __tablename__ = "change_evidence"

    id = Column(Integer, primary_key=True, index=True)
    change_order_id = Column(Integer, ForeignKey("change_orders.id"), nullable=False, index=True)
    uploaded_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    version_at_upload = Column(Integer, nullable=False, default=1)
    evidence_type = Column(String(30), nullable=False, default="site_photo")
    file_name = Column(String(255), nullable=False)
    stored_path = Column(String(500), nullable=False)
    mime_type = Column(String(100), nullable=False)
    file_size = Column(Integer, nullable=False)
    caption = Column(String(300), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    change_order = relationship("ChangeOrder", back_populates="evidence_items")
    uploaded_by = relationship("User")


class Site(Base):
    __tablename__ = "sites"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False)
    address = Column(String(500), nullable=True)
    studio_owner_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    change_orders = relationship("ChangeOrder", back_populates="site")
