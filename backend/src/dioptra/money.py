"""Euros on the wire, integer cents in the database.

Rounding happens exactly once, here, on the way in. Everything downstream is
integer arithmetic. Same rule as the desktop build's `model::money`, and the
same behaviour: half away from zero on the binary value, so 1.005 (which has
no exact binary form and sits a hair below the midpoint) becomes 100 cents.
"""

from decimal import ROUND_HALF_UP, Decimal


def to_cents(euros: float) -> int:
    # Rust's f64::round is half away from zero on the exact binary value; Python's round() is half
    # to even. Decimal(float) is that exact value, and ROUND_HALF_UP rounds half away from zero.
    return int(Decimal(float(euros) * 100.0).to_integral_value(rounding=ROUND_HALF_UP))


def to_euros(cents: int) -> float:
    return cents / 100.0
