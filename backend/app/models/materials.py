from sqlalchemy import (
    Column, Integer, String, Boolean, DateTime, Text, ForeignKey, UniqueConstraint
)
from sqlalchemy.orm import relationship
from app.database import Base
from datetime import datetime, timezone


class MaterialsProduct(Base):
    __tablename__ = "materials_products"

    id = Column(Integer, primary_key=True, index=True)
    site_id = Column(Integer, ForeignKey("sites.id"), nullable=True, index=True)
    sku = Column(String(64), unique=True, nullable=False, index=True)
    name = Column(String(200), nullable=False)
    search_keywords = Column(Text, nullable=True)
    category = Column(String(50), nullable=False, index=True)
    selling_unit = Column(String(40), nullable=False)      # e.g. "per sheet", "per piece", "per pair", "per set"
    unit_label_short = Column(String(24), nullable=False)  # e.g. "sheet", "piece", "pair", "set"
    spec_summary = Column(String(300), nullable=False)
    specs_json = Column(Text, nullable=True)
    price_paise = Column(Integer, nullable=False)
    is_demo_price = Column(Boolean, default=True, nullable=False)
    in_stock = Column(Boolean, default=True, nullable=False)
    stock_qty = Column(Integer, default=50, nullable=False)
    image_url = Column(String(500), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


class MaterialsCartItem(Base):
    __tablename__ = "materials_cart_items"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    site_id = Column(Integer, ForeignKey("sites.id"), nullable=False, index=True)
    product_id = Column(Integer, ForeignKey("materials_products.id"), nullable=False)
    quantity = Column(Integer, nullable=False, default=1)
    selected_variant = Column(String(200), nullable=True)
    unit_price_paise_snapshot = Column(Integer, nullable=False)
    source_mode = Column(String(30), default="individual", nullable=False)  # individual | guided_wardrobe
    wardrobe_config_json = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    product = relationship("MaterialsProduct")


class MaterialsOrder(Base):
    __tablename__ = "materials_orders"
    __table_args__ = (
        UniqueConstraint("site_id", "homeowner_id", "client_order_id", name="uq_materials_client_order"),
    )

    id = Column(Integer, primary_key=True, index=True)
    order_number = Column(String(32), unique=True, nullable=False, index=True)
    site_id = Column(Integer, ForeignKey("sites.id"), nullable=False, index=True)
    homeowner_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    client_order_id = Column(String(64), nullable=False, index=True)

    room = Column(String(100), nullable=True)
    wardrobe_name = Column(String(200), nullable=True)
    delivery_address = Column(String(500), nullable=False)
    delivery_notes = Column(Text, nullable=True)
    payment_method = Column(String(40), default="pay_later_demo", nullable=False)
    installation_included = Column(Boolean, default=False, nullable=False)

    materials_subtotal_paise = Column(Integer, nullable=False)
    delivery_charge_paise = Column(Integer, nullable=False, default=0)
    total_paise = Column(Integer, nullable=False)
    status = Column(String(40), default="placed_demo", nullable=False)
    linked_change_order_id = Column(Integer, nullable=True)

    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    homeowner = relationship("User")
    site = relationship("Site")
    items = relationship("MaterialsOrderItem", back_populates="order", cascade="all, delete-orphan")


class MaterialsOrderItem(Base):
    __tablename__ = "materials_order_items"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("materials_orders.id"), nullable=False, index=True)
    product_id = Column(Integer, ForeignKey("materials_products.id"), nullable=False)
    product_name = Column(String(200), nullable=False)
    sku = Column(String(64), nullable=False)
    category = Column(String(50), nullable=False)
    selling_unit = Column(String(40), nullable=False)
    spec_summary = Column(String(300), nullable=False)
    selected_variant = Column(String(200), nullable=True)
    quantity = Column(Integer, nullable=False)
    unit_price_paise = Column(Integer, nullable=False)
    line_total_paise = Column(Integer, nullable=False)
    image_url = Column(String(500), nullable=True)
    source_mode = Column(String(30), default="individual", nullable=False)

    order = relationship("MaterialsOrder", back_populates="items")
