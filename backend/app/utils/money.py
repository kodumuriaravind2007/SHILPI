"""
Exact monetary arithmetic and formatting utilities using Decimal and integer paise.
Avoids floating-point rounding drift in currency comparisons, totals, and audits.
"""
from decimal import Decimal, ROUND_HALF_UP, InvalidOperation
from typing import Union

MoneyInput = Union[int, float, str, Decimal]


def to_decimal(value: MoneyInput) -> Decimal:
    if value is None:
        return Decimal("0.00")
    try:
        d = value if isinstance(value, Decimal) else Decimal(str(value).strip())
        return d.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError, TypeError) as exc:
        raise ValueError(f"Invalid monetary value: {value!r}") from exc


def to_paise(value: MoneyInput) -> int:
    if value is None:
        return 0
    d = to_decimal(value)
    return int((d * 100).to_integral_value(rounding=ROUND_HALF_UP))


def paise_to_decimal(paise: int) -> Decimal:
    return (Decimal(int(paise or 0)) / Decimal(100)).quantize(Decimal("0.01"))


def paise_to_float(paise: int) -> float:
    return float(paise_to_decimal(paise))


def money_equal(a: MoneyInput, b: MoneyInput) -> bool:
    if a is None or b is None:
        return False
    return to_paise(a) == to_paise(b)


def format_inr(amount: MoneyInput) -> str:
    paise = to_paise(amount)
    return format_inr_paise(paise)


def format_inr_paise(paise: int) -> str:
    sign = "-" if paise < 0 else ""
    abs_p = abs(int(paise))
    rupees, rem_paise = divmod(abs_p, 100)
    s = str(rupees)
    if len(s) <= 3:
        grouped = s
    else:
        grouped = s[-3:]
        s = s[:-3]
        while s:
            grouped = s[-2:] + "," + grouped
            s = s[:-2]
    if rem_paise:
        return f"{sign}₹{grouped}.{rem_paise:02d}"
    return f"{sign}₹{grouped}"
