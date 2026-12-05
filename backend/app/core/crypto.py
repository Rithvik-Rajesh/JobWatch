"""Encryption for credentials JobWatch must keep in the database (e.g. a Discord webhook URL).

The key is derived from JOBWATCH_SESSION_SECRET, so changing that secret makes stored credentials unreadable
and the integration has to be connected again.
"""

import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import get_settings


class UnreadableSecret(Exception):
    pass


def _fernet() -> Fernet:
    secret = get_settings().session_secret.get_secret_value().encode()
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(b"jobwatch-integrations\0" + secret).digest()))


def encrypt(value: str) -> str:
    return _fernet().encrypt(value.encode()).decode()


def decrypt(token: str) -> str:
    try:
        return _fernet().decrypt(token.encode()).decode()
    except InvalidToken as exc:
        raise UnreadableSecret("Stored credentials can no longer be read; connect again") from exc
