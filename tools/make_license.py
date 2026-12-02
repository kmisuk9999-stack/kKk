#!/usr/bin/env python3
"""Issue a Sieve Pro licence key with the development signing key.

    python3 tools/make_license.py --email buyer@example.com --days 365

Outputs a key you can paste into the app's Upgrade dialog.
The production flow signs the same payload on your checkout webhook.
"""
import argparse
import base64
import json
import pathlib
import time

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature

ROOT = pathlib.Path(__file__).resolve().parent.parent
KEY_PATH = ROOT / "tools" / "dev-keys" / "sieve-demo-private.pem"


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--email", default="demo@sieve.local")
    parser.add_argument("--days", type=int, default=365)
    parser.add_argument("--expired", action="store_true", help="issue an already-expired key (for tests)")
    parser.add_argument("--product", default="sieve-pro")
    args = parser.parse_args()

    key = serialization.load_pem_private_key(KEY_PATH.read_bytes(), password=None)
    now = int(time.time())
    payload = {
        "v": 1,
        "p": args.product,
        "sub": args.email,
        "iat": now,
        "exp": now - 86400 if args.expired else now + args.days * 86400,
    }
    body = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode()
    signature = key.sign(body, ec.ECDSA(hashes.SHA256()))
    r, s = decode_dss_signature(signature)
    raw = r.to_bytes(32, "big") + s.to_bytes(32, "big")
    print(f"SV1.{b64url(body)}.{b64url(raw)}")


if __name__ == "__main__":
    main()
