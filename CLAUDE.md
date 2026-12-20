# Okulist AI — Claude uchun loyiha qoidalari

Bu fayl loyihada ishlaydigan har bir jamoa a'zosining Claude Code'i uchun. Jamoa o'zbek tilida yozishadi — javoblar o'zbekcha bo'lsin.

## Loyiha

- `sayt-va-bot/` — API (FastAPI, SQLite), sayt va Telegram Mini App (React 18, Vite), bot (aiogram 3). Server 1: okulist.ursu.uz.
- `qurilma/` — klinikadagi iPad uchun kiosk (React 19, Vite). Server 2: `https://16-176-216-76.sslip.io`, `/api/` ni Server 1 ga uzatadi.
- Batafsil: `README.md`, `sayt-va-bot/README.md`, `qurilma/README.md`.

## Qat'iy qoidalar

1. **Serverga yuklash (deploy) faqat foydalanuvchi aniq aytganda.** "Kodni yoz" — bu yuklash degani emas.
2. **Bir vaqtda faqat bitta odam yuklaydi.** `deploy.sh` serverda qulf qo'yadi va GitHub'dagi branch sizda to'liq bo'lmasa to'xtaydi — bu tekshiruvni chetlab o'tmang, avval `git pull` qiling.
3. **Commit/push faqat so'ralganda.** `main` ga birlashtirish — faqat jamoa sardori ruxsati bilan. Ish branchi: `main` dan ochiladi.
4. **Maxfiy fayllar hech qachon commit qilinmaydi va tashqariga yuborilmaydi:** `*.pem`, `.env*`, `*.db`, `SERVER_VA_LOYIHA_TAHLILI.md`. Telefon raqamli intervyu hujjatlari repoga kirmaydi.
5. **Serverda tuzilmani o'zgartirmang** (instance turi, ko'chirish, nginx) — faqat so'ralsa, oldin zaxira olib.
6. **Ma'lumot to'qib chiqarilmaydi:** intervyu, raqam, hamkor, statistika — faqat haqiqiy manbadan (jamoa qoidasi).
7. Prod bazaga faqat o'qish uchun ulaning (`mode=ro`).

## Tekshiruv (o'zgarishdan keyin)

```bash
# API
cd sayt-va-bot/api && OKULIST_NO_ENV_FILE=1 .venv/Scripts/python -m pytest -q
# Sayt
cd sayt-va-bot/web && npx tsc -b && npx vitest run && npm run build
# Qurilma
cd qurilma && npx tsc -b && npx vitest run && npx vite build
```

## Muhim joylar

- Ko'z yopilishi nazorati: `*/src/lib/faceEyeGuard.ts`, `*/src/hooks/useFaceEyeGuard.ts` (ikkala ilovada bir xil — o'zgartirsangiz ikkalasida).
- Qurilma testi va zinapoya: `qurilma/src/components/KioskVisionTestView.tsx`, `qurilma/src/lib/optotype.ts`.
- Ovoz: `qurilma/src/hooks/useVoiceCommand.ts`, server STT: `sayt-va-bot/api/app/services/stt.py`.
- Qurilma kalibrlashi serverda saqlanadi (iPad A16 11" uchun 5.20 px/mm) — PIN menyusidan.
