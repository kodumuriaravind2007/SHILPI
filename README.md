# SHILPI — Voice-First Change Order & Materials Platform for Interior Design Studios

> **"Every change. Priced. Approved. Recorded."**
>
> **Stack:** Python 3.13 (FastAPI + SQLAlchemy + SQLite WAL + WebSockets) · React 18 + Vite + Tailwind CSS · Zustand · TanStack React Query · IndexedDB Offline Sync

SHILPI answers one core question for interior design-and-build studios:
**"Did the homeowner approve this exact work at this exact price before it started?"**

---

## Implemented Features vs. Planned / Demo Scope

### Implemented End-to-End
- **Voice-First Change Order Capture (Supervisor):** Multilingual transcript parsing (`en`, `hi`, `te`, `ta`), phonetic ASR fixes, Indian currency grouping (`₹8,000`, `₹1,25,000`), standardized ambiguous price & quantity clarification (`₹15,000` vs `₹50,000`, `₹13,000` vs `₹30,000`, `15` vs `50`), editable structured fields, mandatory read-back confirmation, and manual keypad/picker fallback.
- **Strict Version & Approval Integrity:** Scope edits across *any* field (`item`, `quantity`, `room`, `finish`, `total_price`, `description`, `specs`) increment `version` once, withdraw prior approval/clearance immediately, clear supervisor confirmation, preserve immutable history & approval snapshots, and enforce `expected_version` + `expected_total_price` optimistic concurrency (`HTTP 409` on stale screens).
- **Started Record Immutability:** Once `work_started_at` is recorded, scope and price are locked (`HTTP 409` on edit); additional work uses linked follow-up change orders (`parent_change_order_id`). Unapproved start requires explicit override and never retro-edits `work_started_had_approval`.
- **Homeowner Portal & Honest Voice Evidence:** Multi-language UI (`en`, `hi`, `te`, `ta`), version revision alerts, explicit approval confirmation modal, reject confirmation, frozen approval snapshots, printable digital approval records (`Print / Save as PDF`), and optional microphone recording with explicit consent (authenticated account session is primary authorization; acoustic similarity is clearly labeled as a demo indicator, not production biometric verification).
- **Homeowner Materials Shop (Wardrobe & Individual Purchases):**
  - **Build a Wardrobe:** 6-step guided configurator (Name & Room → Body Material Plywood/Solid Wood → Compatible Surface Finish with texture preview → Close-up Handles → Optional Hinges in pairs & Drawer Channels in pairs/sets → Itemised Review).
  - **Shop Individual Items:** Live search recognizing `wardrobe`, `almirah`, `almara`, and exact items like `matte black handle`, with category, price, and availability filters.
  - **Persistent Cart & Checkout Recovery:** Per-user DB-backed cart surviving refresh; `"Pay later — demo order"`; server-side price & stock verification (`409 PRICE_CHANGED` and `409 ITEM_UNAVAILABLE` recovery); double-tap `client_order_id` idempotency; shared order numbers visible to both Homeowner and Studio Owner.
  - **Linked Installation Quotes:** `"Request installation quote"` sends a linked unpriced Change Order to the supervisor separating materials already ordered from installation labour, leaving the owner dashboard's `"Approved Before Work Began"` metric unaffected by materials purchases.
- **Studio Owner Overview & Operations:** Live KPIs (`Total Extras`, `Pending Approvals`, `Started Extras`, `Approved Before Work Began`), compliance donut chart, status pipeline, real chronological activity feed, materials orders & catalogue price/stock management, SQLite online backups, and real analytics/error logging.
- **Full-Stack Auth, Security & Evidence:** JWT + bcrypt (`rounds=12`), registration with isolated per-studio sites, email verification tokens, forgot/reset/change password, account deletion/anonymization, rate limiting (`slowapi`), CORS + security headers, authenticated image evidence uploads (`JPG/PNG/WEBP <= 5MB`), Privacy Policy, Terms of Service, and custom 404 page.

### Demo / Out-of-Scope Boundaries
- **Payment Processing:** Orders use `"Pay later — demo order"`; online payment gateway processing is not connected.
- **Studio Plan Pricing:** Displayed on Owner Overview (`₹3,000/month — One Site`, `₹6,000/month — Up to Three Sites`) as demo plan pricing; subscription billing is outside hackathon scope.
- **Email Delivery:** Without `SMTP_HOST` configured, email verification and password reset run in `development_preview` mode (`DEBUG=true`) instead of sending external emails.

---

## Architecture Overview

```text
voice to speech/
├── backend/
│   ├── app/
│   │   ├── api/            # auth.py, changes.py, voice.py, dashboard.py, materials.py, admin_telemetry.py, websocket.py
│   │   ├── models/         # user.py, change_order.py, materials.py, telemetry.py
│   │   ├── services/       # auth_service.py, voice_service.py, ws_manager.py, catalog_seed.py, backup_service.py
│   │   ├── utils/          # money.py (Decimal & integer paise math)
│   │   ├── config.py       # Settings & runtime secret generation
│   │   ├── database.py     # Async SQLite WAL engine + non-destructive forward migrations
│   │   └── main.py         # FastAPI app, SlowAPI limiter, security headers, global error logger
│   ├── tests/              # pytest unit + e2e + materials/security integration suites
│   ├── seed.py             # Seeds Banjara Hills 3BHK + 2 initial extras + Materials Shop catalogue
│   └── backup.py           # CLI SQLite online backup utility
└── frontend/
    ├── public/assets/materials/  # Local architectural SVG assets
    └── src/
        ├── components/ui/        # SHILPI AppShell, KpiCard, DetailDrawer, ApprovalSnapshot, VersionTimeline, PrintableChangeOrder, EvidencePanel, etc.
        ├── components/           # VoiceCapture, MaterialsShop, CarpentryConfigurator, VoiceVerificationModals, NumPad, StatusBadge
        ├── pages/                # LoginPage, SupervisorPage, HomeownerPage, DashboardPage, RegisterPage, AuthRecoveryPages, AccountPage, LegalPages, NotFoundPage
        ├── store/                # authStore.js, draftStore.js (IndexedDB + legacy storage migration)
        └── utils/                # api.js, telemetry.js, voiceBio.js
```

---

## Quick Start

### 1. Run with Docker (One Command, No `.env` or External Keys Required)
```bash
docker compose up --build
```
- **Web App:** `http://localhost:3000`
- **Backend Health:** `http://localhost:8000/api/health`

### 2. Deploy to Render (Single Combined Web Service)
The root [`Dockerfile`](Dockerfile) and [`render.yaml`](render.yaml) build both the React frontend and FastAPI backend into one container (`PORT` auto-detected cleanly, demo database auto-seeded, no external API keys required).
1. Push to GitHub and create a **Web Service** (or **Blueprint**) on Render pointing to the repository root.
2. Open the deployed `https://*.onrender.com` URL directly.

### 3. Run Locally (Without Docker)

**Backend (Python 3.12+ / 3.13):**
```bash
cd backend
pip install -r requirements.txt
python seed.py
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

**Frontend (Node 20+):**
```bash
cd frontend
npm install --legacy-peer-deps
npm run dev
```
Open **`http://localhost:3000`**.

---

## Environment Variables (`.env`)

Copy `.env.example` to `.env` when customizing settings:
- `SECRET_KEY` — Recommended 32+ char random string in production. If omitted in dev, a strong runtime secret is generated in an ignored local `.secret_key` file.
- `DEEPGRAM_API_KEY` *(optional)* — Enables server-side Deepgram speech transcription. Without it, the app uses browser Web Speech API + manual/sample fallback cleanly.
- `OPENAI_API_KEY` *(optional)* — Enables OpenAI TTS. Without it, Edge Neural female voices (`Neerja/Swara/Shruti/Pallavi`) and browser `SpeechSynthesis` are used.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` *(optional)* — Enables outbound email delivery for verification & password reset.
- `ALLOW_DEMO_LOGIN` — Enables demo persona buttons on `/login` (`true` by default for demo).

---

## Demo Accounts (`Banjara Hills 3BHK`)

| Role | Name | Email | Password | Route |
|------|------|-------|----------|-------|
| **Site Supervisor** | Ravi Kumar | `supervisor@demo.com` | `demo1234` | `/supervisor` (Phone 1) |
| **Homeowner** | Priya Sharma | `homeowner@demo.com` | `demo1234` | `/homeowner` (Phone 2) |
| **Studio Owner** | Ananya Reddy | `owner@demo.com` | `demo1234` | `/dashboard` (Laptop) |

---

## Two-Phone Demonstration Walkthrough (`₹8,000 → ₹9,000`)

1. Connect laptop and both phones to the same Wi-Fi (or use an HTTPS tunnel for mic permissions on LAN mobile browsers; on Android Chrome HTTP LAN, enable `chrome://flags/#unsafely-treat-insecure-origin-as-secure`).
2. **Laptop (Studio Owner):** Sign in as `owner@demo.com` -> observe **`50% · 1 of 2 started extras`**.
3. **Phone 1 (Supervisor):** Sign in as `supervisor@demo.com` -> tap mic (or sample phrase) -> say `"Add two drawers in the guest bedroom, same finish"`.
4. System asks for price -> say `"Aath hazaar"` -> system extracts `₹8,000` -> review read-back and tap **Confirm & Send to Homeowner**.
5. **Phone 2 (Homeowner):** Sign in as `homeowner@demo.com` -> tap **Approve** on `₹8,000` (v1) -> confirm approval.
6. **Phone 1 (Supervisor):** Open the order, tap Total Price, change to `₹9,000` -> previous clearance immediately withdraws (`Re-approval Needed`, v2) -> confirm revision & send.
7. **Phone 2 (Homeowner):** Notice the old-version withdrawal alert -> approve `₹9,000` (v2).
8. **Phone 1 (Supervisor):** Tap **Mark Work Started (Cleared)**.
9. **Laptop (Studio Owner):** Live dashboard updates via WebSocket from **`50% (1 of 2)`** to **`67% (2 of 3)`**, with the original `₹8,000` v1 approval preserved in the timeline!

---

## Materials Shop Walkthrough & Demo Scenarios (A, B, C, D)

- **Open the Shop:** Log in as Homeowner (`homeowner@demo.com`) -> click **Materials Shop** in the sidebar/bottom bar.
- **Reset Demo Catalogue:** Log in as Studio Owner (`owner@demo.com`) -> **Materials** -> **Reset Demo Catalogue** (or run `cd backend && python seed.py` for full DB reset).

1. **Scenario A (Guided Wardrobe):** Open **Build a Wardrobe** -> name `"Guest Bedroom Wardrobe"`, select `guest bedroom` -> pick Plywood (`BWR Commercial Plywood`) -> pick compatible finish -> pick handles -> select optional hinges/channels -> click **Change** on any line or step back to adjust -> **Review selections** -> **Add Wardrobe Materials to Cart** -> **Place materials order** -> verify receipt matches final selections.
2. **Scenario B (Individual Purchase — ₹5,600):** Open **Shop Individual Items** -> search `"matte black handle"`, select `4` pieces -> add `2` sheets of `BWR Commercial Plywood (IS:303)` (`₹2,500` each) -> Cart subtotal = **`₹5,600`** -> refresh page (cart persists) -> **Place materials order** -> verify Homeowner (`My Orders`) and Studio Owner (`Materials`) see the exact same `MS-XXXX` order number.
3. **Scenario C (Linked Installation Quote):** On the placed order receipt, tap **Request installation quote** -> verify Owner Dashboard **`Approved Before Work Began`** remains unchanged -> Supervisor sees the linked materials order separately and quotes installation labour (e.g. `₹4,000`) -> Homeowner approves -> Supervisor starts work.
4. **Scenario D (Checkout Recovery):**
   - *Changed price:* Studio Owner updates a cart product price in **Materials** -> Homeowner clicks **Place materials order** -> sees old vs new price conflict modal and confirms.
   - *Unavailable item:* Studio Owner clicks **Mark OOS** on a cart item -> Homeowner clicks **Place materials order** -> sees unavailable item identified while rest of cart stays intact -> removes unavailable item and completes order.
   - *Double tap:* Clicking **Place materials order** repeatedly reuses `client_order_id` and creates strictly one order.

---

## Database Reset & Backups

**Reset demo database:**
```bash
cd backend && python seed.py
```

**Create an online SQLite backup:**
```bash
cd backend && python backup.py
```
Studio Owners can also trigger and download `.db` backups from **Activity & Reports → SQLite Database Backups**.

---

## Tests & Verification

**Backend (`pytest`):**
```bash
cd backend && python -m pytest tests/ -v
```

**Frontend (`eslint` & `vite build`):**
```bash
cd frontend && npm run lint && npm run build
```

**Languages & Devices Verified:**
- Multilingual NLU & UI tested across English (`en`), Hindi (`hi`), Telugu (`te`), and Tamil (`ta`).
- Browser UI verified across desktop (`1440×900`) and mobile (`390×844`) viewports; live hardware microphone capture & speaker playback depend on browser mic/speaker hardware or HTTPS/LAN flags.
