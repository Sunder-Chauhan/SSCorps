"""Canonical JSON, digests and signed tokens — mirror of packages/contracts/src/canonical.ts."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
from typing import Any


def canonical_json(value: Any) -> str:
    def check(v: Any) -> None:
        if isinstance(v, float):
            raise ValueError("floats are not allowed in digested content")
        if isinstance(v, dict):
            for item in v.values():
                check(item)
        elif isinstance(v, list):
            for item in v:
                check(item)

    check(value)
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def sha256_digest(value: Any) -> str:
    return "sha256:" + hashlib.sha256(canonical_json(value).encode("utf-8")).hexdigest()


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def sign_token(claims: dict[str, Any], key: str) -> str:
    body = _b64(canonical_json(claims).encode("utf-8"))
    sig = _b64(hmac.new(key.encode("utf-8"), body.encode("ascii"), hashlib.sha256).digest())
    return f"{body}.{sig}"


def verify_token_signature(token: str, key: str) -> dict[str, Any] | None:
    parts = token.split(".")
    if len(parts) != 2:
        return None
    body, sig = parts
    expected = _b64(hmac.new(key.encode("utf-8"), body.encode("ascii"), hashlib.sha256).digest())
    if not hmac.compare_digest(expected, sig):
        return None
    try:
        padded = body + "=" * (-len(body) % 4)
        claims = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")))
    except (ValueError, UnicodeDecodeError):
        return None
    return claims if isinstance(claims, dict) else None
