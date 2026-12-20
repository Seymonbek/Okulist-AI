"""Offline bot onboarding smoke test; uses a temporary SQLite database."""

import asyncio
from datetime import datetime, timezone
import os
from pathlib import Path
import tempfile
from types import SimpleNamespace


async def main() -> None:
    with tempfile.TemporaryDirectory(prefix="okulist-bot-smoke-") as temp_dir:
        database = Path(temp_dir) / "bot.db"
        os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{database.as_posix()}"
        os.environ["WEBAPP_URL"] = "https://example.test/"

        from app.db import AsyncSessionLocal, Profile, User, engine, init_bot_db
        from app.main import cmd_code, cmd_profile, cmd_start
        from app.usage import UsageEvent
        from sqlalchemy import select

        await init_bot_db()

        class FakeMessage:
            def __init__(self) -> None:
                self.from_user = SimpleNamespace(
                    id=44332211,
                    first_name="Ali",
                    last_name="Valiyev",
                    username="ali_kozim",
                )
                self.text = "/start"
                self.chat = SimpleNamespace(id=self.from_user.id)
                self.message_id = 101
                self.date = datetime.now(timezone.utc)
                self.sent = []

            async def answer(self, text, **kwargs):
                self.sent.append((text, kwargs))

        message = FakeMessage()
        await cmd_start(message)
        assert "Ali Valiyev" in message.sent[-1][0]
        assert "Okulist AI ilovasi" in message.sent[-1][0]

        def assert_single_miniapp_button() -> None:
            keyboard = message.sent[-1][1]["reply_markup"]
            assert len(keyboard.inline_keyboard) == 1
            assert len(keyboard.inline_keyboard[0]) == 1
            button = keyboard.inline_keyboard[0][0]
            assert button.text == "📱 Okulist AI ilovasi"
            assert button.web_app.url == "https://example.test/"
            assert button.callback_data is None

        assert_single_miniapp_button()

        await cmd_start(message)  # redelivery
        message.message_id += 1
        await cmd_start(message)  # second real start by the same person

        async with AsyncSessionLocal() as db:
            user = (await db.execute(select(User).where(User.telegram_id == 44332211))).scalar_one()
            profile = (await db.execute(select(Profile).where(Profile.user_id == user.id))).scalar_one()
            assert user.telegram_username == "ali_kozim"
            assert profile.display_name == "Ali Valiyev"

        message.text = "/code"
        await cmd_code(message)
        assert_single_miniapp_button()
        assert "Gmail tasdiqlovi kerak emas" in message.sent[-1][0]
        async with AsyncSessionLocal() as db:
            user = (await db.execute(select(User).where(User.telegram_id == 44332211))).scalar_one()
            assert user.link_code and len(user.link_code) == 6
            assert user.link_code in message.sent[-1][0]
            assert user.link_code_expires_at is not None

        message.text = "/profile"
        await cmd_profile(message)
        assert "Ali Valiyev" in message.sent[-1][0]
        assert_single_miniapp_button()

        async with AsyncSessionLocal() as db:
            starts = (await db.scalars(select(UsageEvent))).all()
            assert len(starts) == 2
            assert all(s.source == "bot" and s.kind == "start" and s.user_id == user.id for s in starts)

        from datetime import datetime as _dt

        from app.main import FOLLOWUP_LABELS, _local_time

        assert _local_time(_dt(2026, 12, 12, 20, 30)) == "13.12.2026 01:30"  # UTC -> Toshkent
        assert _local_time(None) == "-"
        assert "annual" in FOLLOWUP_LABELS

        # Qayta tekshiruv eslatmalari: muddati kelgani yuboriladi, eskirgani va tungi vaqtda yuborilmaydi
        from datetime import timedelta as _td, timezone as _tz

        from app.db import Followup, Session
        from app.main import _followup_for, send_due_followups

        day = _dt(2026, 12, 12, 7, 0, tzinfo=_tz.utc)  # Toshkent 12:00
        assert _followup_for("red", day) == (day + _td(days=7), "urgent_1w")
        assert _followup_for("incomplete", day) is None

        async with AsyncSessionLocal() as db:
            user = (await db.execute(select(User).where(User.telegram_id == 44332211))).scalar_one()
            profile = (await db.execute(select(Profile).where(Profile.user_id == user.id))).scalar_one()
            due = Followup(profile_id=profile.id, kind="urgent_1w", due_at=day - _td(hours=1), created_at=day - _td(days=7))
            stale = Followup(profile_id=profile.id, kind="annual", due_at=day - _td(hours=1), created_at=day - _td(days=400))
            future = Followup(profile_id=profile.id, kind="annual", due_at=day + _td(days=30), created_at=day)
            # Eskirgan eslatmadan keyin qayta skrining o'tilgan (lekin "due" dan oldin)
            retest = Session(profile_id=profile.id, started_at=day - _td(days=100), finished_at=day - _td(days=100))
            db.add_all([due, stale, future, retest])
            await db.commit()
            ids = (due.id, stale.id, future.id)

        class FakeBot:
            def __init__(self) -> None:
                self.sent = []

            async def send_message(self, chat_id, text, **kwargs):
                self.sent.append((chat_id, text))

        night = _dt(2026, 12, 12, 18, 0, tzinfo=_tz.utc)  # Toshkent 23:00
        fake = FakeBot()
        assert await send_due_followups(fake, now=night) == 0 and not fake.sent
        assert await send_due_followups(fake, now=day) == 1
        assert fake.sent[0][0] == 44332211 and "okulist ko‘rigi" in fake.sent[0][1]
        assert await send_due_followups(fake, now=day) == 0  # qayta yuborilmaydi
        async with AsyncSessionLocal() as db:
            rows = {f.id: f for f in (await db.execute(select(Followup).where(Followup.id.in_(ids)))).scalars()}
            assert rows[ids[0]].sent_at is not None
            assert rows[ids[1]].sent_at is not None  # eskirgan: yopildi, xabar yuborilmadi
            assert rows[ids[2]].sent_at is None
        print("Bot onboarding and site link code smoke passed")
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
