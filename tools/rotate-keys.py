#!/usr/bin/env python3
"""Rotate the licence signing key.

Generates a fresh P-256 key pair, stores the private key under tools/dev-keys/ and
rewrites the public JWK embedded in src/license.js.

    python3 tools/rotate-keys.py
"""
import base64
import json
import pathlib
import re

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec

ROOT = pathlib.Path(__file__).resolve().parent.parent
KEY_DIR = ROOT / "tools" / "dev-keys"
LICENCE_JS = ROOT / "src" / "license.js"


def b64url(n: int) -> str:
    return base64.urlsafe_b64encode(n.to_bytes(32, "big")).decode().rstrip("=")


def main() -> None:
    key = ec.generate_private_key(ec.SECP256R1())
    KEY_DIR.mkdir(parents=True, exist_ok=True)
    (KEY_DIR / "sieve-demo-private.pem").write_bytes(
        key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
    )
    nums = key.public_key().public_numbers()
    jwk = {"kty": "EC", "crv": "P-256", "x": b64url(nums.x), "y": b64url(nums.y)}
    (KEY_DIR / "public.jwk.json").write_text(json.dumps(jwk, indent=2) + "\n")
    source = LICENCE_JS.read_text()
    replacement = (
        "export const LICENCE_PUBLIC_JWK = {\n"
        "  kty: 'EC',\n"
        "  crv: 'P-256',\n"
        f"  x: '{jwk['x']}',\n"
        f"  y: '{jwk['y']}',\n"
        "};"
    )
    source = re.sub(r"export const LICENCE_PUBLIC_JWK = \{[\s\S]*?\};", replacement, source, count=1)
    LICENCE_JS.write_text(source)
    print("Rotated. New public key embedded in src/license.js:")
    print(json.dumps(jwk, indent=2))


if __name__ == "__main__":
    main()
