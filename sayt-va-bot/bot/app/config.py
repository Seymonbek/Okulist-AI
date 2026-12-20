"""Configuration for the KO'ZIM aiogram 3 Telegram Bot."""

from functools import lru_cache
import os
from pydantic_settings import BaseSettings, SettingsConfigDict


class BotSettings(BaseSettings):
    telegram_bot_token: str = ""
    webapp_url: str = "https://localhost:5174"
    database_url: str = "sqlite+aiosqlite:///../api/kozim_dev.db"
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from_name: str = "Okulist AI"

    model_config = SettingsConfigDict(
        # OKULIST_NO_ENV_FILE=1 (testlarda) production .env qiymatlari o'qilmasin.
        env_file=None if os.environ.get("OKULIST_NO_ENV_FILE") else (".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache
def get_bot_settings() -> BotSettings:
    return BotSettings()



PROD_WEBAPP_HOST = "okulist.ursu.uz"
PROD_BOT_ROOT = "/opt/okulist/"


def prod_bot_conflict(webapp_url: str, module_path: str, override: str | None) -> str | None:
    """Prod boti faqat serverda ishlasin.

    Bitta token bilan ikki joyda polling bo'lsa, Telegram xabarlarni ikkiga bo'lib beradi va
    "Flood control"/"Conflict" xatolari chiqadi — foydalanuvchilar javobsiz qoladi. Kompyuterdagi
    .env serverning nusxasi bo'lgani uchun buni tasodifan qilish oson. Lokal sinov uchun
    @BotFather'da alohida test bot yarating va uning tokeni + WEBAPP_URL=http://localhost:5174 qo'ying.
    """
    if override == "1":
        return None
    if PROD_WEBAPP_HOST not in (webapp_url or ""):
        return None
    if module_path.replace("\\", "/").startswith(PROD_BOT_ROOT):
        return None
    return (
        "Bu prod bot sozlamasi (WEBAPP_URL = okulist.ursu.uz), lekin bot serverda emas, shu kompyuterda "
        "ishga tushirilyapti. Jonli bot bilan to'qnashmasligi uchun to'xtatildi. Lokal sinov uchun "
        "test bot tokeni va WEBAPP_URL=http://localhost:5174 ishlating "
        "(majburan ishga tushirish: OKULIST_ALLOW_PROD_BOT=1)."
    )
