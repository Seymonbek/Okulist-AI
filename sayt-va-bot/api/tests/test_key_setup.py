"""Exercise the private setup helper without a network, credentials or production files."""
from tempfile import TemporaryDirectory
from pathlib import Path

import httpx
import pytest

from app.config import Settings
from scripts import setup_ai_keys as setup


@pytest.fixture
def keys():
    return {name: ("gsk_" if name.startswith("GROQ") else "AQ.") + name * 3 for name in setup.SLOTS}


def test_private_file_loads_all_slots_and_preserves_base(keys):
    with TemporaryDirectory() as tmp:
        base = Path(tmp) / ".env"
        base.write_text("WHISPER_MODEL_SIZE=small\n", encoding="utf-8")
        target = Path(tmp) / ".env.ai.local"
        setup.save(target, keys)
        settings = Settings(_env_file=(base, target))
        assert settings.whisper_model_size == "small"
        assert all(getattr(settings, name.lower()) == value for name, value in keys.items())
        assert base.read_text(encoding="utf-8") == "WHISPER_MODEL_SIZE=small\n"
        assert len(list(Path(tmp).iterdir())) == 2


def test_invalid_key_never_replaces_working_configuration(keys):
    with TemporaryDirectory() as tmp:
        target = Path(tmp) / ".env.ai.local"
        target.write_text("unchanged", encoding="utf-8")
        for invalid in ("", "x\nAI_PROVIDER=abc", keys["AI_API_KEY"]):
            with pytest.raises(ValueError):
                setup.save(target, {**keys, "GROQ_API_KEY": invalid})
            assert target.read_text(encoding="utf-8") == "unchanged"


def test_metadata_check_uses_only_provider_headers(keys, monkeypatch, capsys):
    calls = []

    def fake(url, **kwargs):
        calls.append((url, kwargs))
        return httpx.Response(200)

    monkeypatch.setattr(httpx, "get", fake)
    for name, value in keys.items():
        assert setup.check(name, value) == 200
        url, opts = calls[-1]
        assert value not in url and not opts["follow_redirects"]
        if name.startswith("GROQ"):
            assert url == "https://api.groq.com/openai/v1/models"
            assert opts["headers"] == {"Authorization": "Bearer " + value}
        else:
            assert url == "https://generativelanguage.googleapis.com/v1beta/models"
            assert opts["headers"] == {"x-goog-api-key": value}
    assert not capsys.readouterr().out
