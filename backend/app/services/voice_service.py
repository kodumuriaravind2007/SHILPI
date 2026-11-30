"""
Voice intelligence service.

Handles:
  - Speech-to-text via Deepgram (multilingual: en, hi, te, ta)
  - Phonetic ASR correction for Indian English, Hinglish, Tanglish, Telugu-English
  - Multilingual NLU extraction of item, quantity, room, finish, price
  - Ambiguous price & quantity detection across en, hi, te, ta
  - Acoustic reference similarity scoring (experimental indicator, not biometric identity verification)
  - Digit-by-digit and natural Indian-English/regional readback
  - Warm female TTS via OpenAI (nova) or Edge Neural fallback
"""
import re
import math
import logging
from typing import Optional, Sequence
from app.config import settings
from app.utils.money import format_inr

logger = logging.getLogger(__name__)

_NATIVE_DIGITS = str.maketrans(
    "०१२३४५६७८९౦౧౨౩౪౫౬౭౮౯௦௧௨௩௪௫௬௭௮௯",
    "012345678901234567890123456789",
)

# Common Web Speech API phonetic misrecognitions for Indian languages/carpentry
PHONETIC_FIXES: list[tuple[str, str]] = [
    (r"\bart\s+hazaa?r\b", "aath hazaar"),
    (r"\bat\s+hazard\b", "aath hazaar"),
    (r"\baat\s+hazard\b", "aath hazaar"),
    (r"\baath\s+hazard\b", "aath hazaar"),
    (r"\b8\s+hazard\b", "8 hazaar"),
    (r"\b8\s+hazar\b", "8 hazaar"),
    (r"\ba2\s+vela\b", "ettu vela"),
    (r"\b8\s+vella\b", "ettu vela"),
    (r"\bettu\s+vella\b", "ettu vela"),
    (r"\b8\s+velu\b", "ettu vela"),
    (r"\b8\s+ayiram\b", "ettu aayiram"),
    (r"\b8\s+aayiram\b", "ettu aayiram"),
    (r"\balmera\b", "almirah"),
    (r"\balmira\b", "almirah"),
    (r"\balmara\b", "almirah"),
    (r"\bcup\s+board\b", "cupboard"),
    (r"\bkabard\b", "cupboard"),
    (r"\bguess\s+bedroom\b", "guest bedroom"),
    (r"\bbest\s+bedroom\b", "guest bedroom"),
    (r"\bdraw\s+ers\b", "drawers"),
    (r"\bdrows\b", "drawers"),
    (r"\bsame\s+polish\b", "same finish"),
    (r"\bmatching\s+finish\b", "same finish"),
]

UNIT_WORDS: dict[str, int] = {
    "zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
    "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "eleven": 11, "twelve": 12, "thirteen": 13, "fourteen": 14, "fifteen": 15,
    "sixteen": 16, "seventeen": 17, "eighteen": 18, "nineteen": 19,
    "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50,
    "sixty": 60, "seventy": 70, "eighty": 80, "ninety": 90,
    # Hindi / Hinglish
    "ek": 1, "एक": 1, "do": 2, "दो": 2, "teen": 3, "तीन": 3,
    "char": 4, "chaar": 4, "चार": 4, "paanch": 5, "panch": 5, "पांच": 5, "पाँच": 5,
    "chhe": 6, "che": 6, "छह": 6, "saat": 7, "sat": 7, "सात": 7,
    "aath": 8, "ath": 8, "आठ": 8, "nau": 9, "nao": 9, "नौ": 9,
    "das": 10, "दस": 10, "gyarah": 11, "ग्यारह": 11, "barah": 12, "बारह": 12,
    "terah": 13, "tera": 13, "तेरह": 13, "chaudah": 14, "चौदह": 14,
    "pandrah": 15, "पंद्रह": 15, "solah": 16, "सोलह": 16,
    "satrah": 17, "सत्रह": 17, "attharah": 18, "atharah": 18, "अठारह": 18,
    "unnees": 19, "उन्नीस": 19, "bees": 20, "बीस": 20,
    "pachis": 25, "pachchis": 25, "tees": 30, "तीस": 30, "paintis": 35,
    "chalis": 40, "chalees": 40, "चालीस": 40, "paintalis": 45,
    "pachaas": 50, "pachas": 50, "पचास": 50, "pachpan": 55,
    "saath": 60, "साठ": 60, "painsath": 65, "sattar": 70, "सत्तर": 70,
    "pachhattar": 75, "assi": 80, "अस्सी": 80, "pachasi": 85,
    "nabbe": 90, "नब्बे": 90, "pichanbe": 95,
    # Telugu
    "okati": 1, "ఒకటి": 1, "rendu": 2, "రెండు": 2, "moodu": 3, "మూడు": 3,
    "nalugu": 4, "నాలుగు": 4, "idu": 5, "aidu": 5, "ఐదు": 5,
    "aaru": 6, "ఆరు": 6, "edu": 7, "ఏడు": 7,
    "enimidi": 8, "ఎనిమిది": 8, "tommidi": 9, "తొమ్మిది": 9,
    "padi": 10, "పది": 10, "padakondu": 11, "పదకొండు": 11, "pannendu": 12, "పన్నెండు": 12,
    "padamudu": 13, "padamoodu": 13, "పదమూడు": 13,
    "padnalugu": 14, "padhanalugu": 14, "పద్నాలుగు": 14,
    "padihenu": 15, "padhihenu": 15, "పదిహేను": 15,
    "padaharu": 16, "పదహారు": 16, "padihedu": 17, "పదిహేడు": 17,
    "paddhenimidi": 18, "పద్దెనిమిది": 18, "pandommidi": 19, "పందొమ్మిది": 19,
    "iravai": 20, "ఇరవై": 20, "muppai": 30, "ముప్పై": 30,
    "nalabhai": 40, "నలభై": 40, "yabhai": 50, "యాభై": 50,
    "aravai": 60, "అరవై": 60, "debbhai": 70, "డెబ్బై": 70,
    "enabhai": 80, "ఎనభై": 80, "tombhai": 90, "తొంభై": 90,
    # Tamil
    "onnu": 1, "ondru": 1, "ஒன்று": 1, "irandu": 2, "இரண்டு": 2,
    "moonu": 3, "moondru": 3, "மூன்று": 3, "naalu": 4, "naangu": 4, "நான்கு": 4,
    "ayndu": 5, "ainthu": 5, "anju": 5, "ஐந்து": 5, "ఆறு": 6, "ஆறு": 6,
    "yelu": 7, "ezhu": 7, "ஏழு": 7, "ettu": 8, "எட்டு": 8,
    "onbadu": 9, "onbathu": 9, "ஒன்பது": 9, "pathu": 10, "paththu": 10, "பத்து": 10,
    "padhinondru": 11, "பன்னிரண்டு": 12, "pannirendu": 12,
    "padhimoondru": 13, "pathimoondru": 13, "padhimoonu": 13, "பதின்மூன்று": 13,
    "padhinaangu": 14, "pathinaalu": 14, "பதினான்கு": 14,
    "padhinainthu": 15, "pathinainthu": 15, "pathinanchu": 15, "பதினைந்து": 15,
    "padhinaaru": 16, "பதினாறு": 16, "padhinelu": 17, "பதினேழு": 17,
    "padhinettu": 18, "பதினெட்டு": 18, "paththonbathu": 19, "பத்தொன்பது": 19,
    "irupathu": 20, "இருபது": 20, "muppathu": 30, "முப்பது": 30,
    "naapathu": 40, "நாற்பது": 40, "aimbathu": 50, "ஐம்பது": 50,
    "arupathu": 60, "அறுபது": 60, "ezhupathu": 70, "எழுபது": 70,
    "enbathu": 80, "எண்பது": 80, "thonnooru": 90, "தொண்ணூறு": 90,
}

SCALE_WORDS: dict[str, int] = {
    "hundred": 100, "sau": 100, "सौ": 100, "vanda": 100, "vandalu": 100, "వంద": 100, "వందలు": 100, "nooru": 100, "நூறு": 100,
    "thousand": 1000, "hazaar": 1000, "hazar": 1000, "हजार": 1000, "हज़ार": 1000,
    "vela": 1000, "velu": 1000, "వేల": 1000, "వేలు": 1000,
    "aayiram": 1000, "ayiram": 1000, "ஆயிரம்": 1000,
    "lakh": 100000, "laakh": 100000, "lac": 100000, "लाख": 100000,
    "laksha": 100000, "lakshalu": 100000, "లక్ష": 100000, "latcham": 100000, "லட்சம்": 100000,
    "crore": 10000000, "karod": 10000000, "करोड़": 10000000,
}

PRICE_WORDS: dict[str, int] = {**UNIT_WORDS, **SCALE_WORDS, "k": 1000}

AMBIGUOUS_PAIRS = [
    (15000, 50000), (13000, 30000), (14000, 40000), (16000, 60000),
    (17000, 70000), (18000, 80000), (19000, 90000),
    (1500, 5000), (1300, 3000), (1400, 4000),
    (15, 50), (13, 30), (14, 40), (16, 60), (17, 70), (18, 80), (19, 90),
]

AMBIGUOUS_QUANTITY_VALUES = {13, 14, 15, 16, 17, 18, 19, 30, 40, 50, 60, 70, 80, 90}

LANG_MARKERS = {
    "hi": [
        "hazaar", "hazar", "mein", "lagao", "chahiye", "kitna", "kitne", "daam",
        "haan", "theek", "bhejo", "nahi", "aath", "paanch", "pandrah", "pachaas",
        "terah", "tees", "laakh", "sau", "daraz", "kamra", "chalis", "paintalis",
    ],
    "te": [
        "vela", "velu", "pettandi", "entha", "avunu", "sari", "kaadu", "rendu",
        "enimidi", "nalugu", "moodu", "vanda", "laksha", "gadi", "padihenu",
        "yabhai", "padamudu", "muppai", "dhara",
    ],
    "ta": [
        "aayiram", "ayiram", "pettunga", "pannunga", "evvalavu", "yevvalavu",
        "aamam", "illai", "maathu", "ettu", "irandu", "moonu", "naalu", "nooru",
        "latcham", "arai", "padhinainthu", "aimbathu", "padhimoondru", "muppathu", "vilai",
    ],
}


def _normalize(text: str) -> str:
    norm = text.translate(_NATIVE_DIGITS).lower().strip()
    for pattern, repl in PHONETIC_FIXES:
        norm = re.sub(pattern, repl, norm)
    return norm


def detect_language_from_text(text: str, current_lang: str = "en") -> str:
    if not text:
        return current_lang
    if re.search(r"[\u0900-\u097F]", text):
        return "hi"
    if re.search(r"[\u0C00-\u0C7F]", text):
        return "te"
    if re.search(r"[\u0B80-\u0BFF]", text):
        return "ta"

    norm = _normalize(text)
    tokens = set(re.findall(r"[a-zA-Z]+", norm))
    scores = {lang: len(tokens.intersection(markers)) for lang, markers in LANG_MARKERS.items()}
    best_lang, best_score = max(scores.items(), key=lambda x: x[1])
    if best_score > 0:
        return best_lang
    if len(tokens) >= 2 and any(w in tokens for w in {"add", "in", "the", "price", "thousand", "bedroom", "same", "finish", "confirm", "change"}):
        return "en"
    return current_lang


def parse_price_from_text(text: str) -> Optional[float]:
    norm = _normalize(text)
    if not norm:
        return None

    for p in [
        r"₹\s*(\d+(?:,\d+)*(?:\.\d+)?)",
        r"\brs\.?\s*(\d+(?:,\d+)*(?:\.\d+)?)",
        r"\brupees?\s*(\d+(?:,\d+)*(?:\.\d+)?)",
        r"\binr\s*(\d+(?:,\d+)*(?:\.\d+)?)",
    ]:
        m = re.search(p, norm)
        if m and m.group(1):
            val = float(m.group(1).replace(",", ""))
            if val > 0:
                return val

    m = re.search(r"\b(\d+(?:\.\d+)?)\s*k\b", norm)
    if m:
        return float(m.group(1)) * 1000.0

    raw_tokens = re.findall(r"[\w]+(?:\.[\w]+)?|[₹,]+", norm)
    tokens = [t.strip(",") for t in raw_tokens if t.strip(",")]

    scale_indices = [i for i, tok in enumerate(tokens) if tok in SCALE_WORDS]
    if scale_indices:
        first_scale = scale_indices[0]
        start_idx = first_scale
        i = first_scale - 1
        while i >= 0:
            tok = tokens[i]
            is_num = tok in UNIT_WORDS or tok in SCALE_WORDS or bool(re.fullmatch(r"\d+(?:,\d+)*(?:\.\d+)?", tok))
            if is_num:
                start_idx = i
                i -= 1
            elif tok in ("and", "aur", "rupees", "rs"):
                i -= 1
            else:
                break

        total = 0.0
        current = 0.0
        found = False
        for tok in tokens[start_idx:]:
            if tok in ("and", "aur", "rupees", "rs", "only"):
                continue
            if re.fullmatch(r"\d+(?:,\d+)*(?:\.\d+)?", tok):
                current += float(tok.replace(",", ""))
                found = True
            elif tok in UNIT_WORDS:
                current += UNIT_WORDS[tok]
                found = True
            elif tok in SCALE_WORDS:
                scale = SCALE_WORDS[tok]
                found = True
                if scale == 100:
                    current = (current * 100.0) if current > 0 else 100.0
                else:
                    total += (current if current > 0 else 1.0) * scale
                    current = 0.0
            else:
                if found:
                    break
        total += current
        if found and total > 0:
            return float(total)

    m = re.search(r"\b(\d{1,3}(?:,\d{2,3})+|\d{3,})\b", norm)
    if m:
        val = float(m.group(1).replace(",", ""))
        if val > 0:
            return val

    return None


def parse_quantity_from_text(text: str) -> Optional[int]:
    norm = _normalize(text)
    m = re.search(r"\b(\d+)\b", norm)
    if m:
        return int(m.group(1))
    for word, val in UNIT_WORDS.items():
        if re.search(r"(?<!\w)" + re.escape(word) + r"(?!\w)", norm):
            if 1 <= val <= 100:
                return val
    return None


def _alias_matches(alias: str, text: str) -> bool:
    if alias.isascii():
        return bool(re.search(rf"\b{re.escape(alias)}\b", text))
    return alias in text


def extract_change_fields(transcript: str) -> dict:
    text = _normalize(transcript)

    rooms = {
        "guest bedroom": ["guest bedroom", "guest room", "मेहमान", "अतिथि"],
        "master bedroom": ["master bedroom", "master room", "main bedroom"],
        "living room": ["living room", "hall", "drawing room", "बैठक"],
        "dining room": ["dining room", "dining area"],
        "kitchen": ["kitchen", "kitchen area", "रसोई", "వంటగది", "சமையலறை"],
        "bathroom": ["bathroom", "washroom", "toilet", "बाथरूम"],
        "balcony": ["balcony", "terrace", "बालकनी"],
        "study room": ["study room", "study", "office room"],
        "kids room": ["kids room", "children room", "child room"],
        "pooja room": ["pooja room", "puja room", "prayer room"],
        "bedroom": ["bedroom"],
    }
    detected_room = None
    for room_name, aliases in rooms.items():
        for alias in aliases:
            if _alias_matches(alias, text):
                detected_room = room_name
                break
        if detected_room:
            break

    items = {
        "drawers": ["drawers", "drawer", "drawar", "दराज", "డ్రాయర్", "டிராயர்"],
        "almirah": ["almirah", "almira", "अलमारी"],
        "cupboard": ["cupboards", "cupboard"],
        "wardrobe": ["wardrobes", "wardrobe"],
        "tv unit": ["tv unit", "tv cabinet", "entertainment unit"],
        "study table": ["study table", "desk"],
        "shelves": ["shelves", "shelf", "shelving"],
        "tiles": ["tiles", "tile", "tiling"],
        "lights": ["lights", "light", "lighting", "bulb", "spotlights", "spotlight"],
        "ceiling fan": ["ceiling fans", "ceiling fan", "fans", "fan", "पंखा"],
        "switches": ["switchboard", "switches", "switch"],
        "door": ["doors", "door", "दरवाजा"],
        "window": ["windows", "window", "खिड़की"],
        "flooring": ["wood flooring", "flooring", "floor", "laminate flooring"],
        "wall paint": ["wall paint", "painting", "paint", "पेंट"],
        "false ceiling": ["false ceiling", "pop ceiling", "gypsum ceiling", "gypsum"],
        "bathroom fitting": ["bathroom fitting", "fittings", "fitting", "fixture"],
        "kitchen cabinet": ["kitchen cabinet", "cabinets", "cabinet"],
        "curtain rod": ["curtain rods", "curtain rod"],
    }
    detected_item = None
    matched_alias = None
    for item_name, aliases in items.items():
        for alias in aliases:
            if _alias_matches(alias, text):
                detected_item = item_name
                matched_alias = alias
                break
        if detected_item:
            break

    finishes = {
        "same finish": ["same finish", "same as before", "same"],
        "natural wood": ["natural wood", "natural"],
        "matte": ["matte", "matt"],
        "glossy": ["glossy", "gloss", "shiny"],
        "wooden": ["wooden", "wood"],
        "white": ["white"],
        "laminate": ["laminate"],
        "veneer": ["veneer"],
        "acrylic": ["acrylic"],
    }
    detected_finish = None
    for finish_name, aliases in finishes.items():
        for alias in aliases:
            if alias in text:
                detected_finish = finish_name
                break
        if detected_finish:
            break

    quantity = None
    if detected_item:
        for alias in items.get(detected_item, [detected_item]):
            m = re.search(r"([^\s,]+)\s+" + re.escape(alias), text)
            if m:
                q = parse_quantity_from_text(m.group(1))
                if q and 1 <= q < 1000:
                    quantity = q
                    break
    if not quantity:
        for m in re.finditer(
            r"(?<!₹)\b(\d+)\b(?!\s*(?:k|sau|vanda|nooru|hazaar|hazar|thousand|lakh|laakh|lac|vela|velu|aayiram|ayiram|rupees?|rs|inr))",
            text,
        ):
            val = int(m.group(1))
            if 1 <= val <= 99:
                quantity = val
                break

    if detected_item == "drawers" and (quantity == 1 or matched_alias == "drawer") and quantity != 2:
        detected_item = "drawer"
    elif detected_item == "lights" and (quantity == 1 or matched_alias == "light"):
        detected_item = "light"
    elif detected_item == "shelves" and (quantity == 1 or matched_alias == "shelf"):
        detected_item = "shelf"
    elif detected_item == "tiles" and (quantity == 1 or matched_alias == "tile"):
        detected_item = "tile"
    elif detected_item == "switches" and (quantity == 1 or matched_alias == "switch"):
        detected_item = "switch"
    elif detected_item == "ceiling fan" and quantity and quantity > 1 and matched_alias in ("ceiling fans", "fans"):
        detected_item = "ceiling fans"

    price = parse_price_from_text(text)

    return {
        "item": detected_item,
        "quantity": quantity,
        "room": detected_room,
        "finish": detected_finish,
        "total_price": price,
    }


def format_indian_currency(amount: float) -> str:
    return format_inr(amount)


def digit_by_digit(value) -> str:
    digit_words = {
        "0": "zero", "1": "one", "2": "two", "3": "three", "4": "four",
        "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine",
    }
    return ", ".join(digit_words[d] for d in str(int(round(value))) if d.isdigit())


def number_to_indian_words(n: int) -> str:
    n = int(round(n))
    if n == 0:
        return "zero"
    ones = [
        "", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
        "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
        "seventeen", "eighteen", "nineteen",
    ]
    tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]

    def two_digits(num: int) -> str:
        if num < 20:
            return ones[num]
        return tens[num // 10] + (f" {ones[num % 10]}" if num % 10 else "")

    def three_digits(num: int) -> str:
        if num < 100:
            return two_digits(num)
        rem = num % 100
        return f"{ones[num // 100]} hundred" + (f" {two_digits(rem)}" if rem else "")

    parts = []
    if n >= 10000000:
        parts.append(f"{three_digits(n // 10000000)} crore")
        n %= 10000000
    if n >= 100000:
        parts.append(f"{two_digits(n // 100000)} lakh")
        n %= 100000
    if n >= 1000:
        parts.append(f"{two_digits(n // 1000)} thousand")
        n %= 1000
    if n > 0:
        parts.append(three_digits(n))
    return " ".join(parts)


def build_readback_text(
    item: str, quantity: int, room: str, finish: Optional[str], total_price: float, lang: str = "en"
) -> str:
    price_str = format_indian_currency(total_price)
    qty_digits = digit_by_digit(quantity)
    price_digits = digit_by_digit(total_price)
    price_words = number_to_indian_words(int(round(total_price)))
    qty_words = number_to_indian_words(quantity)

    finish_part = f", {finish}" if finish else ""
    if lang == "hi":
        return (
            f"{quantity} {item} — {room}{finish_part}. "
            f"Quantity: {qty_words} ({qty_digits}). "
            f"Total: {price_str}. Price digits: {price_digits}. "
            f"Bhejne ke liye 'confirm' ya 'haan' boliye, ya 'change' boliye."
        )
    elif lang == "te":
        return (
            f"{quantity} {item} — {room}{finish_part}. "
            f"Quantity: {qty_words} ({qty_digits}). "
            f"Total: {price_str}. Price digits: {price_digits}. "
            f"Pampadaniki 'confirm' leda 'sari' cheppandi, marchataniki 'change' cheppandi."
        )
    elif lang == "ta":
        return (
            f"{quantity} {item} — {room}{finish_part}. "
            f"Quantity: {qty_words} ({qty_digits}). "
            f"Total: {price_str}. Price digits: {price_digits}. "
            f"Anuppa 'confirm' allathu 'sari' sollunga, maatha 'change' sollunga."
        )
    else:
        return (
            f"Add {qty_words} {item} in the {room}{finish_part}. "
            f"Quantity: {qty_words} ({qty_digits}). "
            f"Total: {price_str} ({price_words} rupees). "
            f"Price digits: {price_digits}. "
            f"Say confirm to send, or say change."
        )


def build_speech_readback_text(
    item: str, quantity: int, room: str, finish: Optional[str], total_price: float, lang: str = "en"
) -> str:
    qty_digits = digit_by_digit(quantity)
    price_digits = digit_by_digit(total_price)
    price_words = number_to_indian_words(int(round(total_price)))
    qty_words = number_to_indian_words(quantity)
    finish_part = f", {finish}" if finish else ""

    if lang == "hi":
        return (
            f"{qty_words} {item} in {room}{finish_part}. "
            f"Quantity: {qty_digits}. "
            f"Total: {int(round(total_price))} rupees. Price digits: {price_digits}. "
            f"Confirm karne ke liye confirm ya haan boliye, ya change boliye."
        )
    elif lang == "te":
        return (
            f"{qty_words} {item} in {room}{finish_part}. "
            f"Quantity: {qty_digits}. "
            f"Total: {int(round(total_price))} rupees. Price digits: {price_digits}. "
            f"Confirm cheyadaniki confirm leda sari cheppandi, leda change cheppandi."
        )
    elif lang == "ta":
        return (
            f"{qty_words} {item} in {room}{finish_part}. "
            f"Quantity: {qty_digits}. "
            f"Total: {int(round(total_price))} rupees. Price digits: {price_digits}. "
            f"Confirm seiya confirm allathu sari sollunga, allathu change sollunga."
        )
    else:
        return (
            f"Add {qty_words} {item} in the {room}{finish_part}. "
            f"Quantity: {qty_words if quantity < 10 else qty_digits}. "
            f"Total: {price_words} rupees. Price digits: {price_digits}. "
            f"Say confirm to send, or say change."
        )


def check_ambiguous_number(value: float) -> Optional[tuple[int, int]]:
    val = int(round(value))
    for a, b in AMBIGUOUS_PAIRS:
        if val == a:
            return (a, b)
        if val == b:
            return (b, a)
    return None


def build_ambiguous_option_payload(value: Optional[float], field: str = "price", lang: str = "en") -> Optional[dict]:
    """Return a standardized ambiguity clarification object for API & UI consumers."""
    if value is None:
        return None
    if field == "quantity" and int(round(value)) not in AMBIGUOUS_QUANTITY_VALUES:
        return None
    pair = check_ambiguous_number(value)
    if not pair:
        return None
    a, b = pair
    if field == "quantity":
        formatted = [str(a), str(b)]
        if lang == "hi":
            prompt = f"Kya quantity {a} ya {b} hai?"
            speech = f"Kya quantity {a} ya {b} hai?"
        elif lang == "te":
            prompt = f"Quantity {a} leda {b}?"
            speech = f"Quantity {a} leda {b}?"
        elif lang == "ta":
            prompt = f"Alavu {a} allathu {b}?"
            speech = f"Alavu {a} allathu {b}?"
        else:
            prompt = f"Did you mean quantity {a} or {b}?"
            speech = f"Did you mean quantity {a} or {b}?"
    else:
        formatted = [format_indian_currency(a), format_indian_currency(b)]
        if lang == "hi":
            prompt = f"Kya aapka matlab {formatted[0]} ya {formatted[1]} tha?"
            speech = f"Kya aapka matlab {a} rupees ya {b} rupees tha?"
        elif lang == "te":
            prompt = f"Meeru {formatted[0]} leda {formatted[1]} annara?"
            speech = f"Meeru {a} rupees leda {b} rupees annara?"
        elif lang == "ta":
            prompt = f"Neengal {formatted[0]} allathu {formatted[1]} sonneergala?"
            speech = f"Neengal {a} rupees allathu {b} rupees sonneergala?"
        else:
            prompt = f"Did you mean {formatted[0]} or {formatted[1]}?"
            speech = f"Did you mean {a} rupees or {b} rupees?"

    return {
        "field": "quantity" if field == "quantity" else "total_price",
        "detected_value": int(round(value)),
        "options": [a, b],
        "formatted_options": formatted,
        "prompt": prompt,
        "speech_text": speech,
    }


def confirm_phrase_detected(text: str, lang: str = "en") -> bool:
    low = _normalize(text)
    confirm_words = {
        "en": ["confirm", "confirmed", "yes", "yeah", "yep", "okay", "ok", "send it", "go ahead", "approve"],
        "hi": ["haan", "ha", "हाँ", "confirm", "theek hai", "bhejo", "sahi hai"],
        "te": ["avunu", "అవును", "sari", "సరి", "confirm", "pampinchu"],
        "ta": ["aamam", "ஆமாம்", "sari", "சரி", "confirm", "anuppu"],
    }
    words = confirm_words.get(lang, []) + confirm_words["en"] + confirm_words["hi"] + confirm_words["te"] + confirm_words["ta"]
    return any(re.search(r"(?<!\w)" + re.escape(w) + r"(?!\w)", low) for w in words)


def change_phrase_detected(text: str) -> bool:
    low = _normalize(text)
    words = [
        "change", "edit", "modify", "no", "nope", "nahi", "नहीं", "illai", "இல்லை",
        "kaadu", "కాదు", "wrong", "galat", "maathu", "திருத்து", "repeat"
    ]
    return any(re.search(r"(?<!\w)" + re.escape(w) + r"(?!\w)", low) for w in words)


def approval_voice_phrase_valid(transcript: str) -> bool:
    """Verify homeowner spoke an affirmative purchase/approval statement."""
    if not transcript or len(transcript.strip()) < 2:
        return False
    low = _normalize(transcript)
    buy_phrases = [
        "want to buy", "buy this", "approve", "i approve", "confirm", "yes",
        "build this", "go ahead", "agreed", "haan", "kharidna", "sari", "avunu", "aamam"
    ]
    return any(p in low for p in buy_phrases)


def verify_speaker_voiceprint(enrolled_sig: Sequence[float], sample_sig: Sequence[float]) -> float:
    """
    Compute cosine similarity (0.0 .. 1.0) between two acoustic reference vectors.
    Experimental acoustic similarity indicator only (not production biometric verification).
    """
    if not enrolled_sig or not sample_sig:
        return 0.0
    n = min(len(enrolled_sig), len(sample_sig))
    if n < 8:
        return 0.0
    a = [float(x) for x in enrolled_sig[:n]]
    b = [float(x) for x in sample_sig[:n]]
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    sim = dot / (norm_a * norm_b)
    return max(0.0, min(1.0, round(sim, 4)))


# ---------------------------------------------------------------------------
# Async TTS / STT wrappers
# ---------------------------------------------------------------------------

async def transcribe_audio_deepgram(audio_bytes: bytes, language: str = "en") -> dict:
    if not settings.DEEPGRAM_API_KEY:
        return {"transcript": "", "confidence": 0.0, "language": language, "error": "DEEPGRAM_KEY_NOT_SET"}
    try:
        from deepgram import DeepgramClient, PrerecordedOptions
        client = DeepgramClient(settings.DEEPGRAM_API_KEY)
        lang_map = {"en": "en-IN", "hi": "hi", "te": "te", "ta": "ta"}
        options = PrerecordedOptions(
            model="nova-2",
            language=lang_map.get(language, "en-IN"),
            smart_format=True,
            punctuate=True,
            detect_language=True,
        )
        source = {"buffer": audio_bytes, "mimetype": "audio/webm"}
        response = await client.listen.asyncprerecorded.v("1").transcribe_file(source, options)
        channel = response.results.channels[0]
        alt = channel.alternatives[0]
        return {
            "transcript": alt.transcript,
            "confidence": alt.confidence,
            "language": getattr(channel, "detected_language", language),
        }
    except Exception as e:
        logger.error(f"Deepgram error: {e}")
        return {"transcript": "", "confidence": 0.0, "language": language, "error": str(e)}


async def synthesize_speech_openai(text: str, language: str = "en") -> Optional[bytes]:
    """Use OpenAI warm female voice ('nova' / 'shimmer') with low-latency tts-1."""
    if not settings.OPENAI_API_KEY:
        return None
    try:
        from openai import AsyncOpenAI
        client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
        voice = "nova" if language == "en" else "shimmer"
        response = await client.audio.speech.create(
            model="tts-1",
            voice=voice,
            input=text,
            response_format="mp3",
            speed=1.02,
        )
        return response.content
    except Exception as e:
        logger.error(f"OpenAI TTS error: {e}")
        return None


async def synthesize_speech_female_neural(text: str, language: str = "en") -> Optional[bytes]:
    """
    Free high-quality neural female AI reply voice (no API key required):
      - English (India): en-IN-NeerjaNeural
      - Hindi:           hi-IN-SwaraNeural
      - Telugu:          te-IN-ShrutiNeural
      - Tamil:           ta-IN-PallaviNeural
    """
    try:
        import asyncio
        import edge_tts
        voice_map = {
            "en": "en-IN-NeerjaNeural",
            "hi": "hi-IN-SwaraNeural",
            "te": "te-IN-ShrutiNeural",
            "ta": "ta-IN-PallaviNeural",
        }
        voice = voice_map.get(language, "en-IN-NeerjaNeural")
        comm = edge_tts.Communicate(text, voice, rate="+4%")
        audio_buf = bytearray()

        async def _collect():
            async for chunk in comm.stream():
                if chunk.get("type") == "audio":
                    audio_buf.extend(chunk["data"])

        await asyncio.wait_for(_collect(), timeout=6.0)
        return bytes(audio_buf) if audio_buf else None
    except Exception as e:
        logger.warning(f"edge-tts fallback unavailable: {e}")
        return None
