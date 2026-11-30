"""
Seed demo data: Banjara Hills 3BHK site with all three user roles,
two seeded "started" change orders (one approved before start, one not -> 50% initial KPI),
and the SHILPI Materials Shop demo catalogue.
"""
import json
import sys
import asyncio
from decimal import Decimal
from datetime import datetime, timezone, timedelta
from sqlalchemy import delete, select

from app.database import AsyncSessionLocal, init_db
from app.models.user import User, UserRole, EmailVerificationToken, PasswordResetToken
from app.models.change_order import (
    ChangeOrder, ChangeStatus, ApprovalRecord, ChangeHistory, ChangeEvidence, Site
)
from app.models.materials import (
    MaterialsProduct, MaterialsCartItem, MaterialsOrder, MaterialsOrderItem
)
from app.models.telemetry import AnalyticsEvent, ErrorLog
from app.services.auth_service import get_password_hash
from app.services.catalog_seed import ensure_demo_catalog


SITE_NAME = "Banjara Hills 3BHK"

DEMO_USERS = [
    {
        "name": "Ravi Kumar",
        "email": "supervisor@demo.com",
        "password": "demo1234",
        "role": UserRole.SUPERVISOR,
        "language": "en",
    },
    {
        "name": "Priya Sharma",
        "email": "homeowner@demo.com",
        "password": "demo1234",
        "role": UserRole.HOMEOWNER,
        "language": "en",
    },
    {
        "name": "Ananya Reddy",
        "email": "owner@demo.com",
        "password": "demo1234",
        "role": UserRole.STUDIO_OWNER,
        "language": "en",
    },
]


async def seed(if_empty: bool = False):
    await init_db()

    async with AsyncSessionLocal() as db:
        if if_empty:
            existing = await db.execute(select(Site).limit(1))
            if existing.scalar_one_or_none() is not None:
                # Still ensure demo materials catalogue exists on upgrade
                site_res = await db.execute(select(Site).order_by(Site.id).limit(1))
                first_site = site_res.scalar_one_or_none()
                await ensure_demo_catalog(db, site_id=first_site.id if first_site else None, reset_existing=False)
                print("Database already contains data — skipping seed (--if-empty).")
                return

        # Clear existing demo data in FK-safe order
        await db.execute(delete(AnalyticsEvent))
        await db.execute(delete(ErrorLog))
        await db.execute(delete(ChangeEvidence))
        await db.execute(delete(ChangeHistory))
        await db.execute(delete(ApprovalRecord))
        await db.execute(delete(ChangeOrder))
        await db.execute(delete(MaterialsOrderItem))
        await db.execute(delete(MaterialsOrder))
        await db.execute(delete(MaterialsCartItem))
        await db.execute(delete(MaterialsProduct))
        await db.execute(delete(EmailVerificationToken))
        await db.execute(delete(PasswordResetToken))
        await db.execute(delete(Site))
        await db.execute(delete(User))
        await db.commit()

        # Create site first
        site = Site(name=SITE_NAME, address="Plot 42, Banjara Hills, Hyderabad")
        db.add(site)
        await db.flush()

        now = datetime.now(timezone.utc)

        # Create users (demo accounts pre-verified; onboarding_completed=False shows non-blocking quick guide)
        users = {}
        for ud in DEMO_USERS:
            u = User(
                name=ud["name"],
                email=ud["email"],
                hashed_password=get_password_hash(ud["password"]),
                role=ud["role"],
                site_id=site.id if ud["role"] in (UserRole.SUPERVISOR, UserRole.HOMEOWNER) else None,
                language=ud["language"],
                is_active=True,
                email_verified=True,
                email_verified_at=now,
                onboarding_completed=True,
            )
            db.add(u)
            await db.flush()
            users[ud["role"]] = u

        owner = users[UserRole.STUDIO_OWNER]
        sup = users[UserRole.SUPERVISOR]
        hw = users[UserRole.HOMEOWNER]
        site.studio_owner_id = owner.id

        # --- Seeded Change #1: Wall paint — approved BEFORE work started ---
        co1_confirmed = "Add one wall paint in the living room, matte. Quantity: one. Total: ₹15,000. Price digits: one, five, zero, zero, zero."
        co1 = ChangeOrder(
            site_id=site.id,
            supervisor_id=sup.id,
            homeowner_id=hw.id,
            client_request_id="seed-wall-paint-001",
            item="wall paint",
            quantity=1,
            room="living room",
            finish="matte",
            total_price=Decimal("15000.00"),
            total_price_paise=1500000,
            description="Extra coat of premium matte paint",
            confirmed_text=co1_confirmed,
            supervisor_confirmed_at=now - timedelta(hours=3),
            supervisor_confirmed_version=1,
            status=ChangeStatus.APPROVED,
            version=1,
            sent_at=now - timedelta(hours=3),
            approved_total_price=Decimal("15000.00"),
            approved_total_price_paise=1500000,
            approved_at=now - timedelta(hours=2),
            approved_version=1,
            work_started_at=now - timedelta(hours=1),
            work_started_had_approval=True,
            work_started_by_id=sup.id,
            work_started_override=False,
        )
        db.add(co1)
        await db.flush()

        apr1_ts = now - timedelta(hours=2)
        apr1_snapshot = {
            "change_order_id": co1.id,
            "site_id": site.id,
            "site_name": site.name,
            "version": 1,
            "item": "wall paint",
            "quantity": 1,
            "room": "living room",
            "finish": "matte",
            "description": "Extra coat of premium matte paint",
            "specs": None,
            "total_price": 15000.0,
            "total_price_paise": 1500000,
            "confirmed_text": co1_confirmed,
            "approver_id": hw.id,
            "approver_name": hw.name,
            "action": "approved",
            "server_timestamp": apr1_ts.isoformat(),
        }
        apr1 = ApprovalRecord(
            change_order_id=co1.id,
            approver_id=hw.id,
            action="approved",
            version_at_decision=1,
            total_price_at_decision=Decimal("15000.00"),
            total_price_paise_at_decision=1500000,
            confirmed_text_at_decision=co1_confirmed,
            snapshot_json=json.dumps(apr1_snapshot),
            approval_method="authenticated_account",
            step1_confirmed_at=apr1_ts,
            decided_at=apr1_ts,
            server_timestamp=apr1_ts,
        )
        db.add(apr1)

        # --- Seeded Change #2: Ceiling fans — work started WITHOUT prior approval ---
        co2_confirmed = "Add two ceiling fans in the master bedroom. Quantity: two. Total: ₹8,000. Price digits: eight, zero, zero, zero."
        co2 = ChangeOrder(
            site_id=site.id,
            supervisor_id=sup.id,
            homeowner_id=hw.id,
            client_request_id="seed-ceiling-fan-002",
            item="ceiling fans",
            quantity=2,
            room="master bedroom",
            finish=None,
            total_price=Decimal("8000.00"),
            total_price_paise=800000,
            description="Two additional ceiling fans",
            confirmed_text=co2_confirmed,
            supervisor_confirmed_at=now - timedelta(hours=1),
            supervisor_confirmed_version=1,
            status=ChangeStatus.AWAITING_APPROVAL,
            version=1,
            sent_at=now - timedelta(hours=1),
            work_started_at=now - timedelta(minutes=30),
            work_started_had_approval=False,
            work_started_by_id=sup.id,
            work_started_override=True,
        )
        db.add(co2)
        await db.flush()

        await db.commit()

        # Seed demo Materials Shop catalogue for Banjara Hills 3BHK
        await ensure_demo_catalog(db, site_id=site.id, reset_existing=True)

        print("SHILPI demo data seeded successfully!")
        print(f"Site: {SITE_NAME} (id={site.id})")
        for ud in DEMO_USERS:
            print(f"  [{ud['role'].value}] {ud['email']}")
        print("Dashboard seed: 2 started extras -> 50% approved before start (1 of 2)")
        print("Materials Shop demo catalogue seeded.")


if __name__ == "__main__":
    asyncio.run(seed(if_empty="--if-empty" in sys.argv))
