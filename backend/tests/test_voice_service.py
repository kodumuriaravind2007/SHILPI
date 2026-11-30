"""
Backend unit tests for multilingual NLU, currency formatting, digit-by-digit readback,
ambiguous numbers (price & quantity), language detection, and exact Decimal/paise money math.
Run: cd backend && python -m pytest tests/ -v
"""
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from app.services.voice_service import (
    parse_price_from_text, extract_change_fields,
    build_readback_text, build_speech_readback_text,
    digit_by_digit, format_indian_currency,
    confirm_phrase_detected, change_phrase_detected,
    check_ambiguous_number, build_ambiguous_option_payload,
    detect_language_from_text, verify_speaker_voiceprint,
    approval_voice_phrase_valid,
)
from app.utils.money import to_paise, paise_to_decimal, money_equal, format_inr_paise


class TestMoneyExactness:
    def test_decimal_paise_conversion(self):
        assert to_paise(8000) == 800000
        assert to_paise("8000.00") == 800000
        assert to_paise(0.1 + 0.2) == 30
        assert money_equal(0.1 + 0.2, 0.3)
        assert not money_equal(8000, 9000)
        assert str(paise_to_decimal(800050)) == "8000.50"
        assert format_inr_paise(800000) == "₹8,000"
        assert format_inr_paise(12500000) == "₹1,25,000"


class TestParsePriceFromText:
    def test_digit_rupee(self):
        assert parse_price_from_text("₹8000") == 8000.0

    def test_digit_plain(self):
        assert parse_price_from_text("8000") == 8000.0

    def test_digit_comma(self):
        assert parse_price_from_text("8,000") == 8000.0

    def test_digit_indian_comma(self):
        assert parse_price_from_text("₹1,25,000") == 125000.0

    def test_hindi_aath_hazaar(self):
        assert parse_price_from_text("aath hazaar") == 8000.0

    def test_hindi_pandrah_and_pachaas_hazaar(self):
        assert parse_price_from_text("pandrah hazaar") == 15000.0
        assert parse_price_from_text("pachaas hazaar") == 50000.0

    def test_english_eight_thousand(self):
        assert parse_price_from_text("eight thousand") == 8000.0

    def test_telugu_ettu_vela_and_padihenu_vela(self):
        assert parse_price_from_text("ettu vela") == 8000.0
        assert parse_price_from_text("padihenu vela") == 15000.0

    def test_tamil_ettu_aayiram_and_padhinainthu_aayiram(self):
        assert parse_price_from_text("ettu aayiram") == 8000.0
        assert parse_price_from_text("padhinainthu aayiram") == 15000.0

    def test_shorthand_k(self):
        assert parse_price_from_text("8k") == 8000.0

    def test_lakh(self):
        assert parse_price_from_text("1 lakh 25 thousand") == 125000.0

    def test_no_price_returns_none(self):
        assert parse_price_from_text("add two drawers in the guest bedroom, same finish") is None

    def test_rs_prefix(self):
        assert parse_price_from_text("rs 3000") == 3000.0


class TestExtractFields:
    def test_demo_example_without_price(self):
        r = extract_change_fields("Add two drawers in the guest bedroom, same finish")
        assert r["item"] == "drawers"
        assert r["quantity"] == 2
        assert r["room"] == "guest bedroom"
        assert r["finish"] == "same finish"
        assert r["total_price"] is None

    def test_basic_english_with_hinglish_price(self):
        r = extract_change_fields("Add two drawers in the guest bedroom, same finish, aath hazaar")
        assert r["item"] == "drawers"
        assert r["quantity"] == 2
        assert r["room"] == "guest bedroom"
        assert r["finish"] == "same finish"
        assert r["total_price"] == 8000.0

    def test_hindi_mixed(self):
        r = extract_change_fields("guest bedroom mein do drawer lagao aath hazaar")
        assert r["room"] == "guest bedroom"
        assert r["item"] == "drawers"
        assert r["quantity"] == 2
        assert r["total_price"] == 8000.0

    def test_price_extraction_no_qty_bleed(self):
        r = extract_change_fields("two fans in master bedroom fifteen thousand")
        assert r["quantity"] == 2
        assert r["total_price"] == 15000.0

    def test_room_detection(self):
        r = extract_change_fields("Add light in kitchen area")
        assert r["room"] == "kitchen"
        assert r["item"] == "light"


class TestLanguageDetection:
    def test_detect_hinglish(self):
        assert detect_language_from_text("aath hazaar", "en") == "hi"

    def test_detect_telugu(self):
        assert detect_language_from_text("ettu vela pettandi", "en") == "te"

    def test_detect_tamil(self):
        assert detect_language_from_text("ettu aayiram", "en") == "ta"

    def test_detect_english(self):
        assert detect_language_from_text("Add two drawers in the guest bedroom", "hi") == "en"


class TestDigitByDigit:
    def test_8000(self):
        assert digit_by_digit(8000) == "eight, zero, zero, zero"

    def test_15000(self):
        assert digit_by_digit(15000) == "one, five, zero, zero, zero"

    def test_quantity_2(self):
        assert digit_by_digit(2) == "two"

    def test_quantity_12(self):
        assert digit_by_digit(12) == "one, two"


class TestFormatINR:
    def test_8000(self):
        assert format_indian_currency(8000) == "₹8,000"

    def test_125000(self):
        assert format_indian_currency(125000) == "₹1,25,000"

    def test_1000(self):
        assert format_indian_currency(1000) == "₹1,000"

    def test_100(self):
        assert format_indian_currency(100) == "₹100"

    def test_1500000(self):
        assert format_indian_currency(1500000) == "₹15,00,000"


class TestConfirmDetect:
    def test_english_confirm(self):
        assert confirm_phrase_detected("confirm", "en")

    def test_english_yes(self):
        assert confirm_phrase_detected("yes go ahead", "en")

    def test_hindi_haan(self):
        assert confirm_phrase_detected("haan", "hi")

    def test_telugu_sari(self):
        assert confirm_phrase_detected("sari", "te")

    def test_tamil_sari(self):
        assert confirm_phrase_detected("sari", "ta")

    def test_negative(self):
        assert not confirm_phrase_detected("add two drawers", "en")


class TestChangeDetect:
    def test_change(self):
        assert change_phrase_detected("change the price")

    def test_hindi_no(self):
        assert change_phrase_detected("nahi")

    def test_negative(self):
        assert not change_phrase_detected("confirm")


class TestAmbiguousNumbers:
    def test_15000_ambiguous(self):
        assert check_ambiguous_number(15000) == (15000, 50000)
        p = build_ambiguous_option_payload(15000, "price", "en")
        assert p["options"] == [15000, 50000]
        assert p["formatted_options"] == ["₹15,000", "₹50,000"]
        assert "₹15,000" in p["prompt"] and "₹50,000" in p["prompt"]

    def test_13000_ambiguous(self):
        assert check_ambiguous_number(13000) == (13000, 30000)
        p = build_ambiguous_option_payload(13000, "price", "hi")
        assert p["options"] == [13000, 30000]

    def test_15_quantity_ambiguous(self):
        assert check_ambiguous_number(15) == (15, 50)
        q = build_ambiguous_option_payload(15, "quantity", "en")
        assert q["field"] == "quantity"
        assert q["options"] == [15, 50]

    def test_8000_not_ambiguous(self):
        assert check_ambiguous_number(8000) is None
        assert build_ambiguous_option_payload(8000, "price", "en") is None


class TestReadback:
    def test_english_readback(self):
        text = build_readback_text("drawers", 2, "guest bedroom", "same finish", 8000.0, "en")
        assert "drawers" in text.lower()
        assert "guest bedroom" in text.lower()
        assert "₹8,000" in text
        assert "eight, zero, zero, zero" in text
        assert "two" in text

    def test_speech_readback_clean(self):
        text = build_speech_readback_text("drawers", 2, "guest bedroom", "same finish", 8000.0, "en")
        assert "eight thousand rupees" in text.lower()
        assert "eight, zero, zero, zero" in text.lower()

    def test_hindi_readback(self):
        text = build_readback_text("drawers", 2, "guest bedroom", None, 8000.0, "hi")
        assert "confirm" in text.lower() or "haan" in text.lower()

    def test_readback_contains_digit_sequence(self):
        text = build_readback_text("fan", 1, "living room", None, 15000.0, "en")
        assert "one, five, zero, zero, zero" in text


class TestPhoneticAndSpeakerProof:
    def test_asr_phonetic_fixes(self):
        r = extract_change_fields("Add two drawers in guess bedroom, art hazaar")
        assert r["room"] == "guest bedroom"
        assert r["total_price"] == 8000.0

        r2 = extract_change_fields("one almera in master bedroom a2 vela")
        assert r2["item"] == "almirah"
        assert r2["room"] == "master bedroom"
        assert r2["total_price"] == 8000.0

    def test_voiceprint_similarity(self):
        enrolled = [0.5, 0.4, 0.3, 0.2, 0.1, 0.2, 0.3, 0.4]
        same_user = [0.49, 0.41, 0.31, 0.19, 0.11, 0.2, 0.29, 0.41]
        impostor = [0.01, 0.01, 0.01, 0.01, 0.8, 0.7, 0.01, 0.01]
        assert verify_speaker_voiceprint(enrolled, same_user) > 0.95
        assert verify_speaker_voiceprint(enrolled, impostor) < 0.70

    def test_buy_intent_validation(self):
        assert approval_voice_phrase_valid("I want to buy this with Brushed Brass Metal")
        assert not approval_voice_phrase_valid("hello testing microphone")
