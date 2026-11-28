"""Authentificateur WebAuthn LOGICIEL pour les tests : produit de vraies signatures ES256 (comme un téléphone ou une clé de sécurité)."""
import base64
import hashlib
import json
import os
import struct

import cbor2
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec


def b64u(octets: bytes) -> str:
    return base64.urlsafe_b64encode(octets).rstrip(b"=").decode()


class Authentificateur:
    def __init__(self, domaine: str, origine: str = None):
        self.domaine, self.origine = domaine, origine or f"https://{domaine}"
        self.cle = ec.generate_private_key(ec.SECP256R1())
        self.id = os.urandom(32)
        self.compteur = 0

    def _cose(self) -> bytes:
        n = self.cle.public_key().public_numbers()
        return cbor2.dumps({1: 2, 3: -7, -1: 1, -2: n.x.to_bytes(32, "big"), -3: n.y.to_bytes(32, "big")})

    def inscrire(self, options: dict) -> dict:
        donnees = json.dumps({"type": "webauthn.create", "challenge": options["challenge"], "origin": self.origine, "crossOrigin": False}).encode()
        rp = hashlib.sha256(self.domaine.encode()).digest()
        auth = rp + bytes([0x01 | 0x04 | 0x40]) + struct.pack(">I", 0) + b"\x00" * 16 + struct.pack(">H", len(self.id)) + self.id + self._cose()
        att = cbor2.dumps({"fmt": "none", "attStmt": {}, "authData": auth})
        return {"id": b64u(self.id), "rawId": b64u(self.id), "type": "public-key", "clientExtensionResults": {},
                "response": {"clientDataJSON": b64u(donnees), "attestationObject": b64u(att), "transports": ["internal"]}}

    def authentifier(self, options: dict, domaine: str = None) -> dict:
        donnees = json.dumps({"type": "webauthn.get", "challenge": options["challenge"], "origin": self.origine, "crossOrigin": False}).encode()
        self.compteur += 1
        auth = hashlib.sha256((domaine or self.domaine).encode()).digest() + bytes([0x01 | 0x04]) + struct.pack(">I", self.compteur)
        signature = self.cle.sign(auth + hashlib.sha256(donnees).digest(), ec.ECDSA(hashes.SHA256()))
        return {"id": b64u(self.id), "rawId": b64u(self.id), "type": "public-key", "clientExtensionResults": {},
                "response": {"clientDataJSON": b64u(donnees), "authenticatorData": b64u(auth), "signature": b64u(signature)}}
