"""Redaction before persistence (VER-P8-CLO-008) and the verifier's digest-bound quote check."""

import hashlib

from sscorps_runtime.privacy import redact_personal
from sscorps_runtime.verifier import quote_matches


def test_redacts_recognisable_personal_data_and_secrets() -> None:
    text = ("Mail ana.p+test@example.co.uk or call +44 20 7946 0958. Card 4111 1111 1111 1111, "
            "IBAN GB82 WEST 1234 5698 7654 32, SSN 123-45-6789, PAN ABCDE1234F, Aadhaar 2345 6789 0124, "
            "NINO AB123456C, key sk-abcdefghijklmnop, db postgres://u:local-dev-only@host/db")
    out = redact_personal(text)
    for raw in ["ana.p+test@example.co.uk", "7946 0958", "4111 1111 1111 1111", "GB82 WEST", "123-45-6789",
                "ABCDE1234F", "2345 6789 0124", "AB123456C", "sk-abcdefghijklmnop", "local-dev-only"]:
        assert raw not in out, raw
    for label in ["email", "phone", "card", "iban", "us-ssn", "in-pan", "in-aadhaar", "uk-nino", "secret"]:
        assert f"[REDACTED:{label}]" in out, label


def test_catches_cards_glued_to_letters_dotted_and_lowercase_ibans() -> None:
    # Found by independent verification, 2026-12-19.
    for raw in ["ref 4111111111111111x", "card 4111.1111.1111.1111", "iban gb82 west 1234 5698 7654 32"]:
        out = redact_personal(raw)
        assert "[REDACTED:" in out, raw
        assert "1111" not in out and "5698" not in out


def test_leaves_ordinary_figures_and_ids_alone() -> None:
    text = ("Revenue grew 1234567890123 units; order 4111 1111 1111 1112 failed Luhn; "
            "Aadhaar-shaped 2345 6789 0123 fails Verhoeff; "
            "task 0b6d9a3e-4c1f-4e2a-9b7d-2f8e1c3a5d70; budget 0.05; version 26.4; call ext. 2045")
    assert redact_personal(text) == text


def test_verifier_binds_the_quote_to_the_digest_not_the_redacted_copy() -> None:
    output = "Contact ana@example.com for the brief."
    payload = {"output_digest": "sha256:" + hashlib.sha256(output.encode()).hexdigest(),
               "output": redact_personal(output), "output_redacted": True}
    assert quote_matches(output, payload)
    assert not quote_matches("Contact bob@example.com for the brief.", payload)  # same redacted copy, wrong digest
    assert not quote_matches(redact_personal(output), payload)  # quoting the redacted copy is not the output
    legacy = {"output_digest": payload["output_digest"], "output": output}
    assert quote_matches(output, legacy)
