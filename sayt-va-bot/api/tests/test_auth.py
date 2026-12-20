import hashlib
import hmac
import json
import time
from urllib.parse import urlencode

import pytest

from app.auth import verify_telegram_init_data


def _sign_init_data(bot_token: str, user_payload: dict, auth_date: int) -> str:
    pairs = {
        "auth_date": str(auth_date),
        "query_id": "AAHdF6IQAAAAAN0XohDhrOrc",
        "user": json.dumps(user_payload, separators=(",", ":")),
    }
    data_check_string = "\n".join(f"{k}={v}" for k, v in sorted(pairs.items()))
    secret_key = hmac.new(b"WebAppData", bot_token.encode("utf-8"), hashlib.sha256).digest()
    sig = hmac.new(secret_key, data_check_string.encode("utf-8"), hashlib.sha256).hexdigest()
    pairs["hash"] = sig
    return urlencode(pairs)


def test_verify_valid_init_data():
    token = "123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11"
    now = int(time.time())
    raw = _sign_init_data(token, {"id": 424242, "first_name": "Mansur", "language_code": "uz"}, now)

    info = verify_telegram_init_data(raw, token, max_age_seconds=3600, now_ts=now + 10)
    assert info.telegram_id == 424242
    assert info.first_name == "Mansur"


def test_verify_tampered_hash_fails():
    token = "123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11"
    now = int(time.time())
    raw = _sign_init_data(token, {"id": 424242}, now) + "tamper"

    with pytest.raises(ValueError, match="Invalid initData signature"):
        verify_telegram_init_data(raw, token, now_ts=now)


def test_verify_expired_init_data_fails():
    token = "123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11"
    old_ts = 1_700_000_000
    raw = _sign_init_data(token, {"id": 424242}, old_ts)

    with pytest.raises(ValueError, match="expired"):
        verify_telegram_init_data(raw, token, max_age_seconds=3600, now_ts=old_ts + 7200)

