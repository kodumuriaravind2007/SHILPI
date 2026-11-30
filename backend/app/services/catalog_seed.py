"""
Shared demo Materials Catalogue definitions and reset helper.
Used by seed.py and the Studio Owner reset-demo-catalogue endpoint.
"""
import json
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.models.materials import MaterialsProduct

DEMO_CATALOG_PRODUCTS = [
    # --- Plywood ---
    {
        "sku": "PLY-BWR-18",
        "name": "BWR Commercial Plywood (IS:303)",
        "search_keywords": "plywood ply sheet bwr 18mm wardrobe almirah almara cabinet body",
        "category": "plywood",
        "selling_unit": "per sheet",
        "unit_label_short": "sheet",
        "spec_summary": "8 ft × 4 ft · 18 mm · Moisture-Resistant IS:303",
        "specs": {
            "sheet_size": "8 ft × 4 ft",
            "thickness": "18 mm",
            "grade": "BWR IS:303",
            "material_group": "plywood",
            "recommended_sheets_wardrobe": 6,
            "wet_safe": False,
        },
        "price_paise": 250000,  # ₹2,500 per sheet (matches Scenario B)
        "in_stock": True,
        "stock_qty": 45,
        "image_url": "/assets/materials/plywood-bwr.jpg",
    },
    {
        "sku": "PLY-BWP-18",
        "name": "BWP Marine Plywood (IS:710)",
        "search_keywords": "plywood marine bwp waterproof 18mm wardrobe almirah almara",
        "category": "plywood",
        "selling_unit": "per sheet",
        "unit_label_short": "sheet",
        "spec_summary": "8 ft × 4 ft · 18 mm · 72-hr Boiling Waterproof IS:710",
        "specs": {
            "sheet_size": "8 ft × 4 ft",
            "thickness": "18 mm",
            "grade": "BWP IS:710 Marine",
            "material_group": "plywood",
            "recommended_sheets_wardrobe": 6,
            "wet_safe": True,
        },
        "price_paise": 340000,  # ₹3,400 per sheet
        "in_stock": True,
        "stock_qty": 32,
        "image_url": "/assets/materials/plywood-bwp.jpg",
    },
    {
        "sku": "PLY-HDHMR-18",
        "name": "High-Density HDHMR Board (18 mm)",
        "search_keywords": "hdhmr board plywood shutter routed wardrobe almirah almara",
        "category": "plywood",
        "selling_unit": "per sheet",
        "unit_label_short": "sheet",
        "spec_summary": "8 ft × 4 ft · 18 mm · 850 kg/m³ High Density",
        "specs": {
            "sheet_size": "8 ft × 4 ft",
            "thickness": "18 mm",
            "grade": "HDHMR Interior Grade",
            "material_group": "plywood",
            "recommended_sheets_wardrobe": 6,
            "wet_safe": False,
        },
        "price_paise": 285000,  # ₹2,850 per sheet
        "in_stock": True,
        "stock_qty": 28,
        "image_url": "/assets/materials/plywood-hdhmr.jpg",
    },
    # --- Solid Wood ---
    {
        "sku": "SW-TEAK-08",
        "name": "Burma Teak Solid Wood Plank",
        "search_keywords": "solid wood teak burma timber plank frame wardrobe almirah almara",
        "category": "solid_wood",
        "selling_unit": "per plank",
        "unit_label_short": "plank",
        "spec_summary": "8 ft × 4 in × 1.5 in · Kiln-Seasoned Burma Teak",
        "specs": {
            "dimensions": "8 ft × 4 in × 1.5 in",
            "wood_type": "Burma Teak",
            "grade": "First-Grade Heartwood",
            "material_group": "solid_wood",
            "recommended_planks_wardrobe": 8,
            "wet_safe": True,
        },
        "price_paise": 420000,  # ₹4,200 per plank
        "in_stock": True,
        "stock_qty": 24,
        "image_url": "/assets/materials/solidwood-teak.jpg",
    },
    {
        "sku": "SW-SHEESHAM-08",
        "name": "Seasoned Sheesham Timber Plank",
        "search_keywords": "solid wood sheesham rosewood timber plank wardrobe almirah almara",
        "category": "solid_wood",
        "selling_unit": "per plank",
        "unit_label_short": "plank",
        "spec_summary": "8 ft × 4 in × 1.5 in · Seasoned Indian Rosewood",
        "specs": {
            "dimensions": "8 ft × 4 in × 1.5 in",
            "wood_type": "Indian Sheesham",
            "grade": "Kiln-Dried Furniture Grade",
            "material_group": "solid_wood",
            "recommended_planks_wardrobe": 8,
            "wet_safe": False,
        },
        "price_paise": 290000,  # ₹2,900 per plank
        "in_stock": True,
        "stock_qty": 30,
        "image_url": "/assets/materials/solidwood-sheesham.jpg",
    },
    # --- Surface Finishes ---
    {
        "sku": "FIN-LAM-IVORY",
        "name": "Warm Ivory Matte Laminate (1 mm)",
        "search_keywords": "finish laminate matte ivory sheet wardrobe almirah almara",
        "category": "finishes",
        "selling_unit": "per sheet",
        "unit_label_short": "sheet",
        "spec_summary": "8 ft × 4 ft · 1 mm Anti-Scratch Matte Laminate",
        "specs": {
            "compatible_with": ["plywood"],
            "texture": "Silk Matte",
            "color_hex": "#EAE5DA",
            "accent_hex": "#D4CCBC",
            "recommended_qty_wardrobe": 4,
        },
        "price_paise": 145000,  # ₹1,450 per sheet
        "in_stock": True,
        "stock_qty": 60,
        "image_url": "/assets/materials/finish-ivory-laminate.jpg",
    },
    {
        "sku": "FIN-LAM-SAGE",
        "name": "Sage Green Architectural Laminate (1 mm)",
        "search_keywords": "finish laminate sage green matte wardrobe almirah almara",
        "category": "finishes",
        "selling_unit": "per sheet",
        "unit_label_short": "sheet",
        "spec_summary": "8 ft × 4 ft · 1 mm Soft-Touch Sage Matte",
        "specs": {
            "compatible_with": ["plywood"],
            "texture": "Architectural Matte",
            "color_hex": "#7D9184",
            "accent_hex": "#5E7266",
            "recommended_qty_wardrobe": 4,
        },
        "price_paise": 165000,  # ₹1,650 per sheet
        "in_stock": True,
        "stock_qty": 40,
        "image_url": "/assets/materials/finish-sage-laminate.jpg",
    },
    {
        "sku": "FIN-VEN-WALNUT",
        "name": "Smoked Walnut Natural Veneer Sheet",
        "search_keywords": "finish veneer walnut wood grain wardrobe almirah almara",
        "category": "finishes",
        "selling_unit": "per sheet",
        "unit_label_short": "sheet",
        "spec_summary": "8 ft × 4 ft · 0.6 mm Quarter-Cut Natural Veneer",
        "specs": {
            "compatible_with": ["plywood"],
            "texture": "Natural Grain Veneer",
            "color_hex": "#6D4F3B",
            "accent_hex": "#4E3728",
            "recommended_qty_wardrobe": 4,
        },
        "price_paise": 260000,  # ₹2,600 per sheet
        "in_stock": True,
        "stock_qty": 22,
        "image_url": "/assets/materials/finish-walnut-veneer.jpg",
    },
    {
        "sku": "FIN-PU-CLEAR",
        "name": "Clear Matte PU Timber Seal Coat",
        "search_keywords": "finish pu polish clear coat solid wood wardrobe almirah almara",
        "category": "finishes",
        "selling_unit": "per set",
        "unit_label_short": "set",
        "spec_summary": "1 L Base + Hardener Set · UV-Shield Matte Timber Coat",
        "specs": {
            "compatible_with": ["solid_wood"],
            "texture": "Clear Satin Matte",
            "color_hex": "#C8A679",
            "accent_hex": "#9E7B4F",
            "recommended_qty_wardrobe": 2,
        },
        "price_paise": 120000,  # ₹1,200 per set
        "in_stock": True,
        "stock_qty": 35,
        "image_url": "/assets/materials/finish-pu-coat.jpg",
    },
    {
        "sku": "FIN-OIL-TEAK",
        "name": "Natural Beeswax & Teak Oil Polish",
        "search_keywords": "finish oil wax polish solid wood teak wardrobe almirah almara",
        "category": "finishes",
        "selling_unit": "per set",
        "unit_label_short": "set",
        "spec_summary": "1 L Hand-Rubbed Timber Oil + Beeswax Set",
        "specs": {
            "compatible_with": ["solid_wood"],
            "texture": "Hand-Rubbed Oil",
            "color_hex": "#B58A59",
            "accent_hex": "#8B6439",
            "recommended_qty_wardrobe": 2,
        },
        "price_paise": 95000,  # ₹950 per set
        "in_stock": True,
        "stock_qty": 30,
        "image_url": "/assets/materials/finish-teak-oil.jpg",
    },
    # --- Handles ---
    {
        "sku": "HND-BLK-160",
        "name": "Matte Black Handle (160 mm Arch)",
        "search_keywords": "matte black handle arch pull door drawer wardrobe almirah almara",
        "category": "handles",
        "selling_unit": "per piece",
        "unit_label_short": "piece",
        "spec_summary": "160 mm Centre · Powder-Coated Aluminium · Matte Black",
        "specs": {
            "style": "Slim Arch Pull",
            "finish_color": "Matte Black",
            "swatch_hex": "#202925",
            "length": "160 mm",
            "recommended_qty_wardrobe": 4,
        },
        "price_paise": 15000,  # ₹150 per piece (matches Scenario B)
        "in_stock": True,
        "stock_qty": 120,
        "image_url": "/assets/materials/handle-matte-black.jpg",
    },
    {
        "sku": "HND-BRS-160",
        "name": "Brushed Brass Knurled Bar Handle",
        "search_keywords": "brass gold handle knurled bar pull wardrobe almirah almara",
        "category": "handles",
        "selling_unit": "per piece",
        "unit_label_short": "piece",
        "spec_summary": "160 mm Centre · Solid PVD Brass · Diamond Knurled",
        "specs": {
            "style": "Knurled T-Bar",
            "finish_color": "Warm Brushed Brass",
            "swatch_hex": "#B58A59",
            "length": "160 mm",
            "recommended_qty_wardrobe": 4,
        },
        "price_paise": 32000,  # ₹320 per piece
        "in_stock": True,
        "stock_qty": 80,
        "image_url": "/assets/materials/handle-brushed-brass.jpg",
    },
    {
        "sku": "HND-SS-200",
        "name": "SS 304 Recessed Edge Profile Pull",
        "search_keywords": "stainless steel ss304 profile edge handle wardrobe almirah almara",
        "category": "handles",
        "selling_unit": "per piece",
        "unit_label_short": "piece",
        "spec_summary": "200 mm Lip Profile · Hairline Brushed SS 304",
        "specs": {
            "style": "Flush Edge Profile",
            "finish_color": "Brushed Steel",
            "swatch_hex": "#9CA3AF",
            "length": "200 mm",
            "recommended_qty_wardrobe": 4,
        },
        "price_paise": 21000,  # ₹210 per piece
        "in_stock": True,
        "stock_qty": 95,
        "image_url": "/assets/materials/handle-ss-profile.jpg",
    },
    {
        "sku": "HND-BRZ-KNOB",
        "name": "Antique Bronze Heritage Knob",
        "search_keywords": "antique bronze knob round handle wardrobe almirah almara",
        "category": "handles",
        "selling_unit": "per piece",
        "unit_label_short": "piece",
        "spec_summary": "38 mm Dia · Cast Zinc Alloy · Oil-Rubbed Bronze",
        "specs": {
            "style": "Turned Heritage Knob",
            "finish_color": "Antique Bronze",
            "swatch_hex": "#6E523A",
            "length": "38 mm dia",
            "recommended_qty_wardrobe": 4,
        },
        "price_paise": 18000,  # ₹180 per piece
        "in_stock": True,
        "stock_qty": 70,
        "image_url": "/assets/materials/handle-bronze-knob.jpg",
    },
    # --- Hinges ---
    {
        "sku": "HNG-SC-PAIR",
        "name": "Soft-Close Hydraulic Hinge (110°)",
        "search_keywords": "hinge hinges soft close hydraulic pair wardrobe almirah almara",
        "category": "hinges",
        "selling_unit": "per pair",
        "unit_label_short": "pair",
        "spec_summary": "35 mm Cup · Clip-On Soft-Close · Sold in Pairs (2 pcs)",
        "specs": {
            "opening_angle": "110°",
            "sold_as": "Pair (2 hinges)",
            "recommended_qty_wardrobe": 6,
        },
        "price_paise": 42000,  # ₹420 per pair
        "in_stock": True,
        "stock_qty": 90,
        "image_url": "/assets/materials/hinge-softclose.jpg",
    },
    {
        "sku": "HNG-SS304-PAIR",
        "name": "SS 304 Anti-Rust Concealed Hinge",
        "search_keywords": "hinge hinges ss304 anti rust marine pair wardrobe almirah almara",
        "category": "hinges",
        "selling_unit": "per pair",
        "unit_label_short": "pair",
        "spec_summary": "35 mm Cup · 96h Salt-Spray Rated · Sold in Pairs (2 pcs)",
        "specs": {
            "opening_angle": "110°",
            "sold_as": "Pair (2 hinges)",
            "recommended_qty_wardrobe": 6,
        },
        "price_paise": 65000,  # ₹650 per pair
        "in_stock": True,
        "stock_qty": 55,
        "image_url": "/assets/materials/hinge-ss304.jpg",
    },
    # --- Drawer Channels ---
    {
        "sku": "CHN-TEL-18",
        "name": "Telescopic Ball-Bearing Channel (18 in)",
        "search_keywords": "drawer channel channels runner telescopic pair wardrobe almirah almara",
        "category": "drawer_channels",
        "selling_unit": "per pair",
        "unit_label_short": "pair",
        "spec_summary": "450 mm · 45 kg Load · Zinc Finish · Sold in Pairs (L+R)",
        "specs": {
            "length": "18 in (450 mm)",
            "load_rating": "45 kg",
            "sold_as": "Pair (Left + Right)",
            "recommended_qty_wardrobe": 2,
        },
        "price_paise": 55000,  # ₹550 per pair
        "in_stock": True,
        "stock_qty": 65,
        "image_url": "/assets/materials/channel-telescopic.jpg",
    },
    {
        "sku": "CHN-TANDEM-20",
        "name": "Concealed Tandem Soft-Close Channel Set",
        "search_keywords": "drawer channel channels tandem soft close set wardrobe almirah almara",
        "category": "drawer_channels",
        "selling_unit": "per set",
        "unit_label_short": "set",
        "spec_summary": "500 mm · Full-Extension 45 kg · Includes Clips & Runners",
        "specs": {
            "length": "20 in (500 mm)",
            "load_rating": "45 kg",
            "sold_as": "Complete Set (Pair + Locking Clips)",
            "recommended_qty_wardrobe": 2,
        },
        "price_paise": 185000,  # ₹1,850 per set
        "in_stock": True,
        "stock_qty": 30,
        "image_url": "/assets/materials/channel-tandem.jpg",
    },
    # --- Out-of-stock demo item for Scenario D visibility & availability filtering ---
    {
        "sku": "SW-LOUVER-OOS",
        "name": "Fluted Burma Teak Louver Trim",
        "search_keywords": "solid wood louver trim teak fluted wardrobe almirah almara",
        "category": "solid_wood",
        "selling_unit": "per piece",
        "unit_label_short": "piece",
        "spec_summary": "8 ft × 1 ft · Pre-Milled Architectural Fluted Trim",
        "specs": {
            "dimensions": "8 ft × 1 ft",
            "wood_type": "Burma Teak",
            "material_group": "solid_wood",
            "note": "Currently out of stock in demo warehouse",
        },
        "price_paise": 220000,  # ₹2,200 per piece
        "in_stock": False,
        "stock_qty": 0,
        "image_url": "/assets/materials/solidwood-louver.jpg",
    },
]


async def ensure_demo_catalog(db: AsyncSession, site_id: int | None = None, reset_existing: bool = False):
    """Idempotently seed or reset the demo materials catalogue."""
    for item in DEMO_CATALOG_PRODUCTS:
        res = await db.execute(select(MaterialsProduct).where(MaterialsProduct.sku == item["sku"]))
        existing = res.scalar_one_or_none()
        specs_str = json.dumps(item["specs"])
        if existing:
            if reset_existing:
                existing.site_id = site_id
                existing.name = item["name"]
                existing.search_keywords = item["search_keywords"]
                existing.category = item["category"]
                existing.selling_unit = item["selling_unit"]
                existing.unit_label_short = item["unit_label_short"]
                existing.spec_summary = item["spec_summary"]
                existing.specs_json = specs_str
                existing.price_paise = item["price_paise"]
                existing.is_demo_price = True
                existing.in_stock = item["in_stock"]
                existing.stock_qty = item["stock_qty"]
                existing.image_url = item["image_url"]
                existing.is_active = True
            elif existing.image_url and existing.image_url.endswith(".svg"):
                existing.image_url = item["image_url"]
        else:
            db.add(MaterialsProduct(
                site_id=site_id,
                sku=item["sku"],
                name=item["name"],
                search_keywords=item["search_keywords"],
                category=item["category"],
                selling_unit=item["selling_unit"],
                unit_label_short=item["unit_label_short"],
                spec_summary=item["spec_summary"],
                specs_json=specs_str,
                price_paise=item["price_paise"],
                is_demo_price=True,
                in_stock=item["in_stock"],
                stock_qty=item["stock_qty"],
                image_url=item["image_url"],
                is_active=True,
            ))
    await db.commit()
