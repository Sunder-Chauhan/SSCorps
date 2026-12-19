"""Personal-data and secret redaction for anything the runtime persists (VER-P8-CLO-008, code part).

Applied before text reaches memory or the insert-only event log, where it could never be erased
(GDPR Art. 17). It is a data-minimisation control, not an anonymiser: names and free-text personal
details are not detected, so the CLO condition "no real personal data" still stands until the privacy
schema (consent, subject keys, crypto-shredding) exists and counsel has reviewed it.

Numbers are redacted only when they validate (Luhn for cards, mod-97 for IBANs), so ordinary figures in
AI prose survive.
"""

from __future__ import annotations

import re

SECRET = re.compile(r"(sk-[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|://[^/\s:]+:[^@\s]+@)")
_EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")
_PHONE = re.compile(r"\+\d[\d ().-]{6,20}\d")  # international form only; local numbers are too ambiguous
# Digit lookarounds, not \b: a card glued to letters ("...1111x") is still a card.
_CARD = re.compile(r"(?<!\d)\d(?:[ .-]?\d){12,18}(?!\d)")
# Exactly 12 digits: never a slice of a longer number such as a card.
_AADHAAR = re.compile(r"(?<![\d][ -])(?<!\d)[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}(?![ -]?\d)")
_IBAN = re.compile(r"\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,30}\b", re.IGNORECASE)
_FIXED = [
    ("us-ssn", re.compile(r"\b\d{3}-\d{2}-\d{4}\b")),
    ("uk-nino", re.compile(r"\b[A-CEGHJ-PR-TW-Z]{2}\d{6}[A-D]\b")),
    ("in-pan", re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b")),
]


def _digits(s: str) -> str:
    return re.sub(r"\D", "", s)


def _luhn(number: str) -> bool:
    total = 0
    for i, ch in enumerate(reversed(number)):
        d = int(ch)
        if i % 2:
            d = d * 2 - 9 if d > 4 else d * 2
        total += d
    return total % 10 == 0


# Verhoeff check digit (Aadhaar numbers end in one).
_VD = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
       [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
       [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
       [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]]
_VP = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
       [8, 9, 1, 6, 0, 4, 3, 5, 2, 7], [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
       [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]]


def _verhoeff(number: str) -> bool:
    c = 0
    for i, ch in enumerate(reversed(number)):
        c = _VD[c][_VP[i % 8][int(ch)]]
    return c == 0


def _iban_ok(raw: str) -> bool:
    s = raw.replace(" ", "").upper()
    if not 15 <= len(s) <= 34:
        return False
    moved = s[4:] + s[:4]
    return int("".join(str(int(c, 36)) for c in moved)) % 97 == 1


def redact_personal(text: str) -> str:
    """Replace secrets and recognisable personal data with typed placeholders such as [REDACTED:email]."""
    text = SECRET.sub("[REDACTED:secret]", text)
    text = _EMAIL.sub("[REDACTED:email]", text)
    text = _IBAN.sub(lambda m: "[REDACTED:iban]" if _iban_ok(m.group()) else m.group(), text)
    text = _CARD.sub(lambda m: "[REDACTED:card]" if 13 <= len(_digits(m.group())) <= 19 and _luhn(_digits(m.group())) else m.group(), text)
    text = _AADHAAR.sub(lambda m: "[REDACTED:in-aadhaar]" if _verhoeff(_digits(m.group())) else m.group(), text)
    for label, pattern in _FIXED:
        text = pattern.sub(f"[REDACTED:{label}]", text)
    return _PHONE.sub(lambda m: "[REDACTED:phone]" if 8 <= len(_digits(m.group())) <= 15 else m.group(), text)
