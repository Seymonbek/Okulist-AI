# Okulist AI — Telegram bot (`aiogram 3`)

[@okulistAI_bot](https://t.me/okulistAI_bot):

- `/start` — Mini App tugmasi va profilni bog‘lash (`/code` orqali saytdagi akkaunt bilan).
- Qurilma QR kodi (`?start=claim_...` yoki `/claim K-XXXXXX`) — qurilmadagi natijani profilga bog‘lab, PDF hisobotni yuboradi.
- Tarix, eslatmalar, ko‘z mashqlari (`/exercises`).

Bot `../api/app` dagi `pdf_report` va `rules` modullarini import qiladi, shuning uchun `api/` bilan yonma-yon turishi kerak (serverda `/opt/okulist/api` va `/opt/okulist/bot`).

Ishga tushirish: `python -m app.main` (shu papkadan).

Oflayn tekshiruv (production `.env` o'qilmaydi):

```powershell
$env:OKULIST_NO_ENV_FILE='1'; $env:PYTHONPATH='.'; ..\api\.venv\Scripts\python tests\smoke_onboarding.py
```

- Tugma va menyu matni o'zbekcha («📱 Okulist AI ilovasi»), vaqtlar Toshkent vaqtida ko'rsatiladi.
- `/delete` darhol o'chirmaydi: tasdiqlash tugmasi so'raladi.
- Kutilmagan xatoda foydalanuvchi «vaqtinchalik xatolik» javobini oladi, tafsilot logga yoziladi.
- **Qayta tekshiruv eslatmalari:** bot har 30 daqiqada muddati kelgan eslatmalarni yuboradi (Toshkent vaqti 09:00–20:00). Shoshilinch — 1 kun, qizil — 1 hafta, sariq — 45 kun, yashil — 1 yil. Foydalanuvchi o'zi qayta tekshirilgan bo'lsa, eski eslatma yuborilmaydi. Qurilmadagi natijani bot orqali olganlarga ham eslatma rejalashtiriladi.
