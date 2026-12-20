"""Prod boti kompyuterda tasodifan ishga tushib, jonli bot bilan to'qnashmasligi."""

import importlib.util
from pathlib import Path

_spec = importlib.util.spec_from_file_location(
    "bot_config", Path(__file__).resolve().parents[2] / "bot" / "app" / "config.py"
)
bot_config = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(bot_config)
guard = bot_config.prod_bot_conflict


def test_prod_bot_runs_on_server():
    assert guard("https://okulist.ursu.uz", "/opt/okulist/bot/app/main.py", None) is None


def test_prod_bot_blocked_on_laptop():
    msg = guard("https://okulist.ursu.uz", r"C:\Users\x\Desktop\Okulist AI\sayt-va-bot\bot\app\main.py", None)
    assert msg and "test bot" in msg


def test_test_bot_allowed_locally_and_override_works():
    assert guard("http://localhost:5174", r"C:\dev\bot\app\main.py", None) is None
    assert guard("https://okulist.ursu.uz", r"C:\dev\bot\app\main.py", "1") is None
