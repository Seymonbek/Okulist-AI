# Okulist AI · Sayt, Telegram bot va API

**Ko‘rishni uyda, telefon yoki kompyuterda tekshirish.** Natija tushunarli tilda chiqadi, PDF Telegram’ga keladi, kerak bo‘lsa okulistga yo‘llanma beriladi. Odamlar uchun bepul.

| | |
| --- | --- |
| **Sayt** | [okulist.ursu.uz](https://okulist.ursu.uz) · namuna natija: [/demo](https://okulist.ursu.uz/demo) |
| **Telegram bot va Mini App** | [@okulistAI_bot](https://t.me/okulistAI_bot) |
| **Tillar** | O‘zbek (lotin va kirill), rus |
| **Texnologiya** | React 18 + Vite + Tailwind 4 · FastAPI + SQLAlchemy (async) + SQLite · aiogram 3 · faster-whisper · Gemini (ixtiyoriy) |
| **Avtomatik testlar** | API: 210 ta (pytest) · Sayt: 206 ta (Vitest) |

> Okulist AI — **skrining** vositasi, tashxis qo‘ymaydi. U «okulistga borish kerakmi va qanchalik tez?» degan savolga javob beradi.

---

## Mundarija

1. [Kim uchun va qanday muammoni hal qiladi](#kim-uchun-va-qanday-muammoni-hal-qiladi)
2. [Foydalanuvchi yo‘li](#foydalanuvchi-yoli)
3. [Imkoniyatlar](#imkoniyatlar)
4. [Natija qanday hisoblanadi](#natija-qanday-hisoblanadi)
5. [Telegram bot](#telegram-bot)
6. [Rollar: bemor, okulist, tashkilot, admin](#rollar-bemor-okulist-tashkilot-admin)
7. [Arxitektura](#arxitektura)
8. [Kod tuzilmasi](#kod-tuzilmasi)
9. [API qisqacha](#api-qisqacha)
10. [Mahalliy ishga tushirish](#mahalliy-ishga-tushirish)
11. [Tekshiruv va sifat](#tekshiruv-va-sifat)
12. [Xavfsizlik va maxfiylik](#xavfsizlik-va-maxfiylik)
13. [Serverga chiqarish va zaxira](#serverga-chiqarish-va-zaxira)
14. [Cheklovlar](#cheklovlar)

---

## Kim uchun va qanday muammoni hal qiladi

| Muammo | Okulist AI’dagi yechim |
| --- | --- |
| Okulistga navbat uzun, odam bormaydi | Test uyda 10 daqiqada o‘tadi, navbat yo‘q |
| Qabul 100–225 ming so‘m | Sayt va bot bepul |
| Odam natijani tushunmaydi | Xulosa rangli (yashil/sariq/qizil) va oddiy tilda: «nima qilish kerak va qachon» |
| Natijadan keyin hech narsa qilinmaydi | Bot vaqtida eslatadi, okulist bilan chat orqali bog‘laydi |

Asosiy foydalanuvchilar: ekran oldida ko‘p o‘tiradigan ofis va IT xodimlari, talabalar, ota-onalar (bola uchun) va okulistga borishga vaqti yo‘q odamlar.

---

## Foydalanuvchi yo‘li

```mermaid
flowchart LR
  A[Sayt yoki<br/>Telegram Mini App] --> B[Kirish:<br/>Telegram · SMS · e-mail]
  B --> C[Profil<br/>o‘zi yoki bolasi]
  C --> D[Ekranni kalibrlash<br/>bank kartasi bilan]
  D --> E[Testlar]
  E --> F[Natija:<br/>rangli xulosa + tavsiya]
  F --> G[PDF Telegram’ga]
  F --> H[Okulist bilan chat]
  F --> I[Eslatma:<br/>1 kun … 1 yil]
```

---

## Imkoniyatlar

### Testlar

**To‘liq kompleks** 6 bosqichdan iborat. Har bir testni alohida o‘tish ham mumkin.

| № | Test | Foydalanuvchi nima qiladi | Nimani aniqlaydi |
| :-: | --- | --- | --- |
| 1 | **O‘ng ko‘z (OD)** | Chap ko‘zni yopadi va harfni **ovoz chiqarib** aytadi | Uzoqni ko‘rish o‘tkirligi |
| 2 | **Chap ko‘z (OS)** | O‘ng ko‘zni yopadi va testni takrorlaydi | Xuddi shu, ikkinchi ko‘z uchun |
| 3 | **Ranglar** | Rangli nuqtalar ichidagi raqamni tanlaydi | Qizil-yashil va ko‘k-sariq ranglarni ajratish |
| 4 | **Astigmatizm** | Turli yo‘nalishdagi chiziqlarni solishtiradi | Astigmatizm belgisi |
| 5 | **Amsler to‘ri** | Egri, xira yoki qora ko‘ringan kataklarni belgilaydi | Ko‘z tubining markazidagi o‘zgarish belgisi |
| 6 | **Yaqinni ko‘rish** | 40 sm masofada o‘qiy oladigan eng kichik qatorni tanlaydi | Yaqinni ko‘rish (presbiopiya) |

- **Harf o‘lchami aniq.** Ekran bank kartasi bilan kalibrlanadi ([`CalibrationView.tsx`](web/src/components/CalibrationView.tsx)). Belgi o‘lchami burchak formulasi bo‘yicha hisoblanadi ([`optotype.ts`](web/src/lib/optotype.ts)).
- **Ovoz bilan javob.** Brauzer ovozni yozadi, server uni **faster-whisper** bilan matnga aylantiradi va harflar lug‘ati bilan solishtiradi ([`stt.py`](api/app/services/stt.py)). Lug‘at bitta: [`letter_vocab.json`](api/app/data/letter_vocab.json). Uning nusxalari sayt va qurilmada bor, uchalasi bir xil ekanini test tekshiradi.
- **Ko‘z yopilganini kamera kuzatadi.** MediaPipe Face Landmarker ishlatiladi ([`faceEyeGuard.ts`](web/src/lib/faceEyeGuard.ts)). Ko‘z ochilib qolsa, javob hisoblanmaydi. Model fayllari testlar sahifasi ochilishi bilan oldindan yuklana boshlaydi, shuning uchun test tezroq boshlanadi.

### Ko‘z tahlili (surat orqali)

**Testlar → Ko‘z tahlili**. Kamera bilan suratga olish yoki tayyor suratni yuklash mumkin ([`EyePhotoAnalysisView.tsx`](web/src/components/EyePhotoAnalysisView.tsx)).
1. **Sifat tekshiruvi.** Yorug‘lik, tiniqlik va ko‘z ochiqligi baholanadi. Sifat yetarli bo‘lmasa, qayta suratga olish so‘raladi.
2. **Qurilmaning o‘zida hisoblanadi:**
   - qovoq osilishi;
   - ko‘z yo‘nalishidagi farq;
   - ko‘z oqining qizarishi yoki sarg‘ayishi.
3. **AI tahlili.** Faqat foydalanuvchi rozilik bersa ishlaydi. Ko‘z atrofidan kesilgan suratlar Gemini’ga yuboriladi ([`eye_vision.py`](api/app/services/eye_vision.py)). Kvota tugasa yoki AI javob bermasa, tizim to‘xtab qolmaydi: faqat qurilmadagi natija ko‘rsatiladi.

### Natijadan keyin

| Imkoniyat | Qayerda |
| --- | --- |
| **PDF hisobot.** Ikkala ko‘z, rang testi, xulosa va tavsiya. ~40 KB, 0,2–0,3 soniyada tayyor bo‘ladi | [`pdf_report.py`](api/app/services/pdf_report.py) |
| **Natijalar tarixi.** Vaqt o‘tishi bilan ko‘rish o‘zgarishini kuzatish | [`ResultsHistoryView.tsx`](web/src/components/ResultsHistoryView.tsx) |
| **AI yordamchi.** Natija bo‘yicha savolga javob beradi. Tashxis qo‘ymaydi va dori yozmaydi | [`ai_advisor.py`](api/app/services/ai_advisor.py) |
| **Okulist bilan chat.** Hududdagi tasdiqlangan mutaxassisga so‘rov yuboriladi. Okulist natijani faqat foydalanuvchi rozi bo‘lsa ko‘radi | [`CareAndChatView.tsx`](web/src/components/CareAndChatView.tsx), [`routers_care.py`](api/app/routers_care.py) |
| **Ko‘z mashqlari.** 20-20-20 tanaffusi va mashqlar katalogi | [`EyeExercisesView.tsx`](web/src/components/EyeExercisesView.tsx) |
| **Eslatma.** Natija rangiga qarab bot vaqtida eslatadi | [`bot/app/main.py`](bot/app/main.py) |

### Qulaylik

- **Katta shrift rejimi**, kunduzgi va tungi mavzu bor. Harf testida fon va belgi rangini almashtirsa bo‘ladi.
- **Mikrofonsiz ishlaydigan testlar:** rang, astigmatizm, Amsler va yaqinni ko‘rish.
- **Bir hisobda bir nechta profil.** Masalan, ota-ona o‘zi va bolalari uchun alohida profil ochadi.
- **Telegram Mini App.** Sayt Telegram ichida ham ochiladi. Kirish Telegram orqali avtomatik bo‘ladi, parol kerak emas.

---

## Natija qanday hisoblanadi

Qoidalar bitta faylda: [`rules.py`](api/app/services/rules.py) (versiya `RULE_VERSION`). Tavsiya matnlari: [`advice.json`](api/app/data/advice.json).

| Ko‘rish o‘tkirligi (har ko‘z) | logMAR | Daraja |
| --- | --- | --- |
| 0,8 va undan yuqori | ≤ 0,1 | 🟢 **yashil** |
| 0,5 – 0,63 | 0,2 – 0,3 | 🟡 **sariq** |
| 0,5 dan past | > 0,3 | 🔴 **qizil** |

Umumiy xulosa uchun quyidagilar ham hisobga olinadi:
- ikki ko‘z orasidagi farq;
- rang, Amsler va astigmatizm testlari;
- favqulodda belgilar (to‘satdan ko‘rmay qolish, og‘riq va boshqalar). Shular bo‘lsa, natija **emergency** bo‘ladi.

Tugallanmagan test `incomplete`, yaroqsiz test `invalid` deb belgilanadi va qizil yoki yashil deb hisoblanmaydi.

**Rang testi** (8 ta plastina: 1 nazorat, 6 qizil-yashil, 1 ko‘k-sariq):

| Javoblar | Natija |
| --- | --- |
| Nazorat plastinasi noto‘g‘ri | `invalid`: natija haqiqiy emas, ekran yorqinligi va tungi rejimni tekshirib, qayta o‘tish so‘raladi |
| 2 va undan ko‘p xato **yoki** ko‘k-sariq plastina xato | 🟡 sariq: oftalmologda rasmiy rang ko‘rish tekshiruvi tavsiya etiladi |
| 0–1 ta qizil-yashil xato | Rang testi bo‘yicha belgi yo‘q |

Ko‘k-sariq buzilishi ko‘pincha tug‘ma emas, orttirilgan bo‘ladi, shuning uchun bitta xato ham hisobga olinadi. Demo va oflayn rejimda ham xuddi shu qoidalar ishlaydi: [`localEvaluator.ts`](web/src/lib/localEvaluator.ts) `rules.py` bilan bir xil, tavsiya matnlari esa [`advice.json`](api/app/data/advice.json) nusxasidan olinadi (test ikkalasini solishtiradi).

| Natija | Bot qachon eslatadi |
| --- | --- |
| emergency | 1 kundan keyin |
| qizil | 7 kundan keyin |
| sariq | 45 kundan keyin |
| yashil | 1 yildan keyin |

---

## Telegram bot

[`bot/app/main.py`](bot/app/main.py) · aiogram 3. Bot API kodini (`pdf_report`, `rules`) qayta ishlatadi, shuning uchun `api/` papkasi bilan yonma-yon turadi.

| Buyruq | Nima qiladi |
| --- | --- |
| `/start` | Mini App’ni ochadigan tugma va til tanlash |
| `/claim K-XXXXXX` | Qurilmadagi natijani profilga bog‘laydi. QR orqali bu avtomatik bo‘ladi |
| `/report` | Oxirgi natijaning PDF hisoboti |
| `/history` | Natijalar tarixi |
| `/remind` | Rejalashtirilgan eslatmalar |
| `/exercises` | Ko‘z mashqlari |
| `/profile`, `/setname`, `/code` | Profil, ism, saytga kirish kodi |
| `/partner`, `/confirm` | Hamkor (optika yoki klinika) yo‘llanmasini tasdiqlash |

Eslatmalarni bot o‘zi yuboradi: fonda ishlaydigan jarayon muddati kelgan eslatmalarni tekshirib turadi.

---

## Rollar: bemor, okulist, tashkilot, admin

| Rol | Imkoniyati |
| --- | --- |
| `patient` | Testlar, natijalar, PDF, AI yordamchi, okulist bilan chat, rozilikni boshqarish |
| `doctor` | Faqat o‘z hududidagi va rozilik bergan bemorlarni ko‘radi, natijani ko‘rib chiqib xulosa yozadi |
| `partner_operator` | Optika yoki klinika: yo‘llanma bilan kelgan bemorlarni tasdiqlaydi |
| `clinic_admin` | Tashkilot (B2B) xodimlari bo‘yicha statistika, CSV eksport |
| `platform_admin` | `/admin` paneli: voronka, faollik, okulistlarni tasdiqlash, qurilmalar |

---

## Arxitektura

```mermaid
flowchart TB
  subgraph Client["Foydalanuvchi"]
    WEB[Sayt / Telegram Mini App<br/>React 18]
    TG[Telegram]
  end
  subgraph S1["Server 1 · okulist.ursu.uz · nginx"]
    API[FastAPI · uvicorn]
    BOT[aiogram bot]
    DB[(SQLite<br/>Alembic migratsiyalari)]
    W[faster-whisper<br/>ovoz → matn]
    PDF[fpdf2<br/>PDF hisobot]
  end
  G[Google Gemini<br/>ixtiyoriy: ovoz, ko‘z surati, AI yordamchi]
  K[Qurilma · Server 2] -->|/api/kiosk/*| API
  WEB -->|/api/*| API
  TG <--> BOT
  BOT --> DB
  BOT --> PDF
  API --> DB
  API --> W
  API --> PDF
  API -.->|faqat rozilik bilan| G
```

**Barqarorlik bo‘yicha qarorlar:**
- **AI ishlamasa ham tizim ishlaydi.** Gemini kvotasi tugasa (429), xizmat 30 daqiqaga o‘chiriladi va zaxira modelga murojaat qilinmaydi. Ovoz faster-whisper bilan taniladi, AI yordamchi o‘rniga oddiy matnli xulosa beriladi.
- **PDF alohida oqimda yaratiladi.** Shuning uchun PDF tayyorlanayotganda server boshqa so‘rovlarni ham bajaraveradi.
- **Bitta baza va bitta qoidalar to‘plami.** Sayt, bot va qurilma bitta API va bitta `rules.py` bilan ishlaydi, natijalar bir xil hisoblanadi.

---

## Kod tuzilmasi

```
sayt-va-bot/
├── api/                          # FastAPI
│   ├── app/
│   │   ├── main.py               # asosiy endpointlar: kirish, profil, sessiya, natija, PDF, admin
│   │   ├── routers_kiosk.py      # /api/kiosk/* — qurilma
│   │   ├── routers_eye.py        # /api/eye-scan/* — ko‘z surati AI tahlili
│   │   ├── routers_care.py       # okulist bilan aloqa va chat
│   │   ├── routers_validation.py # /api/validation/* — aniqlikni o‘lchash
│   │   ├── models.py             # SQLAlchemy jadvallari
│   │   ├── security.py           # scrypt, HMAC, rate limit, ruxsatlar, audit
│   │   ├── services/
│   │   │   ├── rules.py          # natijani baholash qoidalari
│   │   │   ├── stt.py            # ovoz → harf (faster-whisper + ixtiyoriy Gemini)
│   │   │   ├── eye_vision.py     # ko‘z surati AI tahlili, kvota himoyasi
│   │   │   ├── ai_advisor.py     # AI yordamchi va xavfsizlik filtrlari
│   │   │   ├── pdf_report.py     # PDF hisobot
│   │   │   └── kiosk.py          # qurilma sessiyalari va QR tokenlari
│   │   └── data/                 # letter_vocab.json, advice.json
│   ├── alembic/                  # migratsiyalar
│   ├── scripts/                  # aniqlik o‘lchovi, pilot hisoboti, zaxira
│   └── tests/                    # 210 ta test
├── web/                          # React 18 + Vite: sayt va Mini App
│   └── src/
│       ├── components/           # har bir ekran alohida (Testlar, Natija, Chat, Admin …)
│       ├── lib/                  # optotype, faceEyeGuard, eyePhotoAnalysis, vocabMatcher …
│       └── i18n/                 # uz-latn, uz-cyrl, ru
├── bot/                          # aiogram 3
├── docs/                         # baza sxemasi, migratsiyalar, release audit, final/
├── ops/                          # nginx xavfsizligi, zaxira timer’i, server sozlamalari
├── deploy.sh                     # Server 1 ga chiqarish
└── docker-compose.yml            # muqobil: PostgreSQL bilan
```

---

## API qisqacha

Hamma endpointlar ro‘yxati ishlab turgan API’ning o‘zida: `http://localhost:8001/docs` (Swagger).

| Guruh | Endpointlar |
| --- | --- |
| Kirish | `POST /api/auth/telegram`, `/otp/request`, `/otp/verify`, `/email-otp/*`, `/password-login`, `/link-code` |
| Profil va rozilik | `GET/POST/PATCH /api/profiles`, `GET/POST/DELETE /api/consents/{profile_id}` |
| Sessiya va natija | `POST /api/sessions`, `/{id}/results`, `/{id}/progress`, `/{id}/finish`, `GET /api/history/{profile_id}` |
| Hisobot | `GET /api/report/{session_id}` (PDF), `POST /api/report/{session_id}/send-telegram` |
| Ovoz | `POST /api/stt/command` |
| Ko‘z surati | `POST /api/eye-scan/ai`, `/api/eye-scan/kiosk-ai` |
| Okulist | `GET /api/doctors/available`, `POST /api/care/request`, `/api/care/threads/*`, `/api/doctor/*` |
| Qurilma | `POST /api/kiosk/bootstrap`, `/sessions`, `/stt/command`, `PATCH /calibration`, `GET /claim-status/{token}` |
| Shaxsiy ma’lumot | `GET /api/me/export` (barcha ma’lumotni olish), `DELETE /api/me` (hisobni o‘chirish), `GET /api/me/access-audit/{profile_id}` |
| Admin | `GET /api/admin/overview`, `/api/analytics/funnel`, `/api/orgs/{id}/analytics`, `/api/orgs/{id}/export.csv` |
| Holat | `GET /api/health`, `GET /api/integrations/status` |

---

## Mahalliy ishga tushirish

Kerak: Python 3.12, Node.js 20+. Har bir xizmat uchun alohida terminal oching.

```powershell
# 1. Sozlamalar
cd sayt-va-bot
copy .env.example .env      # ENVIRONMENT=development, DATABASE_URL=sqlite+aiosqlite:///./kozim_dev.db

# 2. API (8001-port)
cd api
py -3.12 -m venv .venv
.venv\Scripts\pip install -r requirements.txt -r ..\bot\requirements.txt
.venv\Scripts\uvicorn app.main:app --reload --port 8001

# 3. Sayt (5174-port; Vite /api ni 127.0.0.1:8001 ga uzatadi)
cd ..\web
npm ci
npm run dev

# 4. Bot (alohida TEST tokeni bilan, prod bot tokenini ishlatmang)
cd ..\bot
..\api\.venv\Scripts\python.exe -m app.main
```

Kalitlarsiz ham ishlaydi:
- `AI_API_KEY` (Gemini) bo‘lmasa, AI qismi o‘chadi, qolgani ishlayveradi;
- bot tokeni bo‘lmasa, faqat sayt va API ishlaydi.

---

## Tekshiruv va sifat

```bash
cd api && OKULIST_NO_ENV_FILE=1 .venv/Scripts/python -m pytest -q     # 210 ta test
cd web && npx tsc -b && npx vitest run && npm run build                # 206 ta test + build
```

`deploy.sh` testlar yoki build o‘tmasa serverga yuklamaydi.

**Ovozdan harfni tanish aniqligi:**

```powershell
cd api; .venv\Scripts\python scripts\eval_letter_stt.py --verbose
```

| O‘lchov | Natija |
| --- | --- |
| 306 ta sintetik (TTS) ovoz namunasi | **90,5%** |
| Sozlashda ishlatilmagan 402 ta yangi ovoz | **76,4%** |
| Saralash bosqichida (30-noyabr), eski kod | 58,5% |

Haqiqiy odamlarning ovozida aniqlik pilotda o‘lchanadi. Buning uchun saytda **Aniqlikni o‘lchash** bo‘limi bor ([`ValidationView.tsx`](web/src/components/ValidationView.tsx), [`routers_validation.py`](api/app/routers_validation.py)). Okulist bilan solishtirish tartibi: [`docs/final/1_VALIDATSIYA_PROTOKOLI.md`](docs/final/1_VALIDATSIYA_PROTOKOLI.md).

---

## Xavfsizlik va maxfiylik

| Nima | Qanday |
| --- | --- |
| Parollar | `scrypt` bilan xeshlanadi, solishtirish doimiy vaqtda bajariladi |
| SMS/e-mail kodlari | HMAC-SHA256 bilan saqlanadi. 5 daqiqada ko‘pi bilan 4 ta so‘rov va 10 ta urinish |
| Kirish | JWT. Production’da kamida 32 belgili sir talab qilinadi, aks holda API ishga tushmaydi |
| Telegram orqali kirish | Telegram `initData` imzosi tekshiriladi |
| Okulistga ruxsat | Faqat foydalanuvchi rozi bo‘lsa. Kim qachon ko‘rgani yoziladi (`access-audit`) |
| AI’ga ma’lumot | Faqat alohida rozilik bilan. AI’ga ism va telefon raqami yuborilmaydi |
| AI xavfsizligi | Favqulodda belgi, tashxis yoki dori so‘rovi va prompt-injection maxsus filtrlar bilan ushlanadi |
| Foydalanuvchi huquqi | Barcha ma’lumotini yuklab olishi (`/api/me/export`) va hisobini o‘chirishi (`DELETE /api/me`) mumkin |
| Server | nginx xavfsizlik sarlavhalari ([`ops/nginx-security.conf`](ops/nginx-security.conf)), `.env` va baza deploy’da o‘zgartirilmaydi |

---

## Serverga chiqarish va zaxira

**Serverga faqat jamoa sardori ruxsat berganda yuklanadi.** Ikki kishi bir vaqtda yuklay olmaydi: `deploy.sh` serverda qulf qo‘yadi.

```bash
./deploy.sh --dry-run  # faqat test va build
./deploy.sh            # test → build → yuklash → zaxira → almashtirish → servislarni qayta ishga tushirish → /api/health
```

Xato bo‘lsa, eski versiyaga o‘zi qaytadi.

**Zaxira nusxa.** API ishlab turganda ham xavfsiz olinadi: SQLite onlayn backup, `integrity_check`, gzip, oxirgi 14 nusxa saqlanadi. Har kuni [`okulist-backup.timer`](ops/okulist-backup.timer) orqali avtomatik bajariladi.

```bash
/opt/okulist/venv/bin/python /opt/okulist/api/scripts/backup_db.py
```

Production talablari va ochiq qolgan bandlar: [`docs/RELEASE_GATE_AUDIT.md`](docs/RELEASE_GATE_AUDIT.md). Migratsiyalar: [`docs/MIGRATIONS.md`](docs/MIGRATIONS.md).

---

## Cheklovlar

- **Klinik tasdiq yo‘q.** Natija okulist tekshiruvi bilan hali solishtirilmagan. Bu pilotning birinchi vazifasi.
- **Saytdagi harf testi ovoz talab qiladi.** Gapira olmaydiganlar uchun **Testlar → «Qo‘l ishorasi bilan (gapirmasdan)»**: E belgisining yo‘nalishi barmoq bilan ko‘rsatiladi, ochiq kaft — «ko‘rinmayapti», kamera ko‘rmasa — tugmalar. Mikrofon kerak emas. Modul qurilmadagi bilan bir xil ([`handGesture.ts`](web/src/lib/handGesture.ts)).
- **Uy sharoiti nazorat qilinmaydi.** Masofa va yorug‘lik foydalanuvchiga bog‘liq. Kamera masofani faqat taxminan tekshiradi.
- **Server kichik:** bitta `t3.micro` va SQLite. Pilot uchun yetarli, kengayish rejasi [`../KELAJAK.md`](../KELAJAK.md) da.

Qurilma (kiosk): [`../qurilma/README.md`](../qurilma/README.md) · Kelajak rejalari: [`../KELAJAK.md`](../KELAJAK.md)
