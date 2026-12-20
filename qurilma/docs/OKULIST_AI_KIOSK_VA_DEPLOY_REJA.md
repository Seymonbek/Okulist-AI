# Okulist AI — Shifoxona iPad Kiosk Qurilmasi va 2-Serverli Arxitektura Rejasi

**Maqsad:** Shifoxona va klinikalarga o‘rnatiladigan fizik stend (hozirgi bosqichda **iPad**) orqali bemorlarga **Harf testi** va **Rang testini** tez, qulay va navbatsiz o‘tkazish, test yakunida **QR kod** ko‘rsatish va bemor telefoni bilan QR kodni skaner qilganda **@okulistAI_bot** orqali tayyor **PDF hisobot** hamda shaxsiy Mini App tarixini yetkazish.

---

## 1. Hozirgi Stend (iPad) Suratlaridan Aniqlangan Muhim Kuzatuvlar

Yuborilgan stend suratlaridan quyidagi texnik va dizayn jihatlariga alohida e’tibor qaratish kerak:

1. **iPad Landscape (~1024px) interfeys sig‘imi:**
   - Hozirgi asosiy veb-versiyada chap yon menyu (`w-68`) ochiq turgani uchun `Rang testi` kartasining o‘ng chetidagi emblema ekran chetida biroz qirqilgan.
   - **Yechim:** Kiosk ilovasida chap yon menyu, chat, sozlamalar va profil bo‘limlari **butunlay olib tashlanadi** — ekran 100% faqat test jarayoniga ajratiladi.
2. **Ekran aks etishi (Glare):**
   - Stenddagi iPad oynasida xona yoritgichi kuchli aks bergan (`glare`). Rang testida noto‘g‘ri natija chiqmasligi uchun stendga **mat (anti-glare) himoya plyonkasi** yopishtirish va stend tepa qirrasini 3–5 sm oldinga chiqarish (soya berish) kerak.
3. **Klinika shovqini va mikrofon:**
   - Harf testi **faqat ovozli** bo‘lgani uchun shifoxona yo‘lagi shovqinini kamaytirish maqsadida iPadning tepasidagi teshikka **yo‘naltirilgan tashqi mikrofon** (USB-C / Lightning kardioid mikrofon) ulash Whisper aniqligini keskin oshiradi.
4. **Aniq kalibrovka:**
   - Stend oldida bemor turadigan/o‘tiradigan masofa (masalan, **60 sm** yoki **100 sm** polda/stendda belgilangan chiziq) va aynan o‘sha iPad ekranining haqiqiy `pxPerMm` qiymati **kiosk sozlamasida bir marta** saqlanadi. Bemor har safar ekran o‘lchab o‘tirmaydi.

---

## 2. Ikki Serverli Arxitektura (Separate Deploy Topology)

Sayt + Telegram Bot asosiy serverda, iPad Kiosk ilovasi esa alohida serverda (yoki alohida subdomenda) joylashadi:

```text
┌─────────────────────────────────────────────┐
│        SERVER 2 (Kiosk Frontend Server)     │
│        Domen: https://kiosk.okulistai.uz    │
│                                             │
│  • Kiosk PWA (iPad Guided Access rejimi)    │
│  • Menyu/Chat/Profilsiz toza test oqimi     │
│  • Device Key (X-Kiosk-Id / X-Kiosk-Key)    │
│  • Yakunda QR kod generatsiyasi             │
└──────────────────────┬──────────────────────┘
                       │ HTTPS (CORS + Device Auth)
                       │ Audio (STT), Test natijasi, QR token
                       ▼
┌─────────────────────────────────────────────┐
│     SERVER 1 (Asosiy Sayt, API, AI, Bot)    │
│     Domenlar:                               │
│       • https://app.okulistai.uz (Mini App) │
│       • https://api.okulistai.uz (FastAPI)  │
│                                             │
│  1. FastAPI Backend (api/)                  │
│     - /api/kiosk/* (qurilma sessiyalari)    │
│     - /api/stt/command (faster-whisper)     │
│     - Gemini 2.5 Flash AI                   │
│     - PDF generator (fpdf2 Unicode)         │
│  2. PostgreSQL 16 (yagona markaziy baza)    │
│  3. Telegram Bot (@okulistAI_bot - bot/)    │
│     - /start claim_<token> -> PDF yuborish  │
└──────────────────────▲──────────────────────┘
                       │ QR Skaner (Telefon kamerasi)
                       │ https://t.me/okulistAI_bot?start=claim_<token>
                 ┌─────┴─────┐
                 │  Bemor    │
                 │ Telefoni  │
                 └───────────┘
```

### Nima uchun bu arxitektura eng to‘g‘ri?
- **Bitta yagona haqiqat manbai (PostgreSQL — Server 1):** Kioskda o‘tilgan test natijasi ham, bemor telefoni orqali Mini App’da ko‘radigan tarixi ham bitta bazada turadi.
- **Server 2 juda yengil va tez:** Server 2 da ma’lumotlar bazasi saqlanmaydi; iPadda faqat statik Kiosk ilovasi (`Nginx` + SSL) ishlaydi. Agar bitta shifoxonadagi iPad ishdan chiqsa yoki qayta yuklansa ham, barcha natijalar Server 1 da xavfsiz saqlanadi.
- **Xavfsizlik:** Server 2 oddiy foydalanuvchi JWT’sidan emas, faqat klinikaga biriktirilgan **`X-Kiosk-Id` + `X-Kiosk-Secret`** orqali `/api/kiosk/*` yo‘llariga murojaat qiladi va boshqa bemorlar tarixini o‘qiy olmaydi (faqat yangi test yaratish va QR olish huquqiga ega).

---

## 3. Bemorning iPad Kioskdagi Qadamma-qadam Oqimi (UX)

1. **Kutish ekrani (Idle Screen):**
   - Katta logo (**Okulist AI**), til tanlovi (`O‘zbekcha` | `Русский`).
   - Bitta yirik tugma: **"Ko‘rishni tekshirishni boshlash"**.
   - Qisqa yo‘riqnoma: *"Test yakunida QR kod chiqadi — telefoningizda skaner qilib PDF natijani Telegramdan oling."*
2. **Tezkor kirish (10 soniya):**
   - **Ism-familiya** (PDF hisobot ustida ko‘rinishi uchun) + **Ko‘zoynak taqasizmi?** (`Ha / Yo‘q`).
   - Xavfsizlik savoli: *"Hozir keskin og‘riq yoki to‘satdan ko‘rish pasayishi bormi?"* → Ha bo‘lsa, test to‘xtatilib shifokor ko‘rigiga yo‘naltiriladi.
3. **Harf testi (O‘ng ko‘z OD → Chap ko‘z OS, faqat og‘zaki):**
   - Bemor stend belgisida (**60 sm**) turib avval chap ko‘zini kafti bilan yopadi.
   - Ekranda bitta tik harf (`A, O, U, K, L, T, Z, R, N, D`), pastda mikrofon to‘lqini va holat (`Tinglanyapti...`). Klaviatura/harf tugmasi yo‘q.
   - O‘ng ko‘z yakunlangach, chap ko‘z tekshiriladi.
4. **Rang testi (Faqat bosish, mikrofonsiz):**
   - Rangli doira plastinkasi, yonida 4 ta yirik son tugmasi va `"Ko‘rinmayapti"` tugmasi.
5. **Yakuniy Natija + QR Kod Ekrani (2 ustunli Split Ekran):**
   - **Chap ustun (Natija):** Katta tushunarli ko‘rsatkichlar (`O‘ng ko‘z OD`, `Chap ko‘z OS`, `Rang testi` holati), rangli natija halqasi (`Yashil / Sariq / Qizil`), qisqa xavfsiz tavsiya va `"Bu tibbiy tashxis emas"` ogohlantirishi.
   - **O‘ng ustun (QR Skaner bloki):** Markazda yirik **QR Kod** (`https://t.me/okulistAI_bot?start=claim_<token>`) + zaxira kod (`K-482915`).
   - **Jonli Skaner Statusi:** iPad ekrani har 2 soniyada token holatini tekshirib turadi — bemor telefoni bilan QRni skaner qilib Telegramda `START` bosgan zahoti iPadda yashil **"✅ Hisobot telefoningizga yuborildi!"** belgisi chiqadi va **5 soniyada** ekran keyingi bemor uchun tozalanadi (skaner qilmasa, **45 soniyada** avto-tozalanadi).

---

## 3.1. Qurilma (iPad Stend) Uchun Qo‘shimcha Kuchli G‘oyalar

1. **Jonli Masofa Nazorati (iPad old kamerasi orqali, rasm saqlamasdan):**
   - Harf testidan oldin iPad old kamerasi faqat mahalliy brauzerda ko‘zlar orasidagi masofani (IPD ~63 mm) hisoblab, bemorga jonli ko‘rsatadi: *"Yarim qadam orqaga suriling"* → *"✅ Masofa a’lo (~60 sm)"*. Hech qanday foto/video serverga yuborilmaydi (100% maxfiy).
2. **3 Soniyali Tezkor Kirish ("Ismsiz boshlash" + Telegramdan avtomatik ism):**
   - Kasalxonada navbat cho‘zilmasligi uchun bemor iPadda uzun ism yozib o‘tirishi shart emas: `"Tez boshlash"` tugmasi bilan darhol testga kiradi, yakunda QRni skaner qilganda **@okulistAI_bot** PDF hisobotga bemorning Telegram ismini avtomatik yozib beradi (xohlasa iPadda ham ism yozishi mumkin).
3. **Ovozli Yo‘riqnoma (Keksalar va ko‘zi xiralar uchun):**
   - Har bir bosqichda yumshoq o‘zbek/rus ovozli yo‘riqnoma (*"Chap ko‘zingizni yoping, harflarni ovoz chiqarib o‘qing"*) yangrab turadi — keksalar ham yordamsiz topshira oladi.
4. **Qizil belgi chiqqanda avtomatik shifokorga yo‘naltirish:**
   - Agar test natijasi `Qizil` yoki shoshilinch chiqsa, iPad ekranida xotirjam tavsiya chiqadi, Telegramga borgan PDF yonida esa darhol **"👨‍⚕️ Shifokor bilan bog‘lanish / Klinikaga yozilish"** tugmasi beriladi.
5. **Yashirin Klinika Admin Paneli (Logotipni 5 soniya bosib turish + PIN):**
   - Stenddagi hamshira/administrator bugungi tekshiruvlar sonini ko‘rishi, bir marta ekran kalibrovkasini (`pxPerMm`) sozlashi va mikrofonni tekshirishi mumkin.
6. **Fizik Stend Dizayni (Suratlaringiz bo‘yicha):**
   - Stend korpusini toza **Okulist AI** tibbiy brendingi bilan qoplash, polga **60 sm oyoq izi belgisi** yopishtirish, iPadga **mat (anti-glare)** plyonka va yuqori teshikka **tashqi mikrofon** o‘rnatish.

---

## 4. QR Kod Skaner Qilinganda Telegram Botda PDF Chiqishi (Texnik Mexanizm)

### Ma’lumotlar bazasiga qo‘shiladigan yangi jadvallar (`api/app/models.py` + Alembic migratsiya):
1. `kiosk_devices`:
   - `id` (UUID), `clinic_name`, `location_id`, `secret_hash`, `px_per_mm`, `distance_mm`, `is_active`, `created_at`.
2. `kiosk_claim_tokens`:
   - `id`, `token` (noyob URL-safe 32 belgi), `short_code` (`K-XXXXXX`), `session_id` (FK -> `sessions.id`), `kiosk_device_id`, `expires_at` (24 soat), `claimed_by_user_id` (nullable FK -> `users.id`), `claimed_at`.

### API va Bot oqimi:
1. Kiosk testi tugaganda Server 1 (`POST /api/kiosk/sessions/{id}/finish`) natijani hisoblaydi va `kiosk_claim_tokens` ichida bir martalik token yaratib, `qr_url` qaytaradi.
2. Bemor o‘z telefoni kamerasi bilan QR kodni skaner qiladi → Telefon avtomatik Telegramda `@okulistAI_bot` ni `?start=claim_<token>` bilan ochadi.
3. Bemor **`START` (Boshlash)** tugmasini bosadi (`bot/app/main.py`):
   - Bot `ensure_user_and_profile(...)` orqali bemorning Telegram hisobini topadi/yaratadi.
   - `kiosk_claim_tokens` dan tokenni tekshiradi (`expires_at > now`).
   - Agar token hali egasiz bo‘lsa:
     - Tokenni `claimed_by_user_id = user.id` qilib qulflaydi (boshqa odam qayta o‘g‘irlay olmaydi).
     - Kiosk seansi va test natijalarini shu bemorning `Profile`iga bog‘laydi (shunda Mini App’da ham tarixda chiqadi).
     - Agar kioskda bemor ismi kiritilgan bo‘lsa va foydalanuvchi profilida hali haqiqiy ism bo‘lmasa, profil nomini yangilaydi.
   - `generate_session_pdf(...)` yordamida PDF faylni generatsiya qiladi va **darhol Telegram chatga `answer_document` qilib yuboradi**, tagida qisqa xulosa va `👁 Okulist AI (Mini App)` tugmasini chiqaradi.

---

## 5. Bosqichma-bosqich Amalga Oshirish Rejasi (Roadmap)

### 1-bosqich: Backend & Baza (Server 1 — `api/`)
- [ ] SQLite’dan **PostgreSQL 16** ga moslash (yoki `alembic` migratsiya `0002_kiosk_qr_claim.py` qo‘shish).
- [ ] `kiosk_devices` va `kiosk_claim_tokens` modellarini qo‘shish.
- [ ] Kiosk autentifikatsiyasi (`X-Kiosk-Id`, `X-Kiosk-Key`) va `/api/kiosk/bootstrap`, `/api/kiosk/sessions`, `/api/kiosk/sessions/{id}/results`, `/api/kiosk/sessions/{id}/finish` endpointlarini yaratish.
- [ ] Kiosk seanslari va bir martalik claim token xavfsizligi uchun `pytest` testlarini yozish.

### 2-bosqich: Telegram Bot Deep-Link va PDF (`bot/`)
- [ ] `bot/app/main.py` dagi `/start` buyrug‘ida `claim_<token>` parametrini qayta ishlash.
- [ ] Zaxira `/claim K-XXXXXX` buyrug‘ini ham qo‘shish (agar kamera QRni o‘qiy olmasa).
- [ ] Kiosk seansini bemor profiliga biriktirish va PDF hujjatni darhol Telegramga yuborish.

### 3-bosqich: Alohida iPad Kiosk Ilovasi (`kiosk/` yoki `VITE_APP_MODE=kiosk`)
- [ ] `web/` kod bazasidan foydalangan holda alohida Kiosk entrypoint (`kiosk.html` / `KioskApp.tsx`) yaratish — `VisionTestView` va `ColorTestView` qayta ishlatiladi, lekin menyu, chat, profil va sozlamalar bo‘lmaydi.
- [ ] iPad Landscape o‘lchamiga (`1024×768` / `1180×820`) mos katta shriftli, markazlashtirilgan Kiosk UI.
- [ ] Yakuniy ekranda `qrcode.react` (yoki `qrcode`) orqali QR kod + 45 soniyalik avto-reset taymeri + `"Keyingi bemor"` tugmasi.
- [ ] iPadda `audio/mp4` (`MediaRecorder`) bilan Safari Whisper STT mosligini real iPadda tekshirish! (Eslatma: iOS Safari ba’zan `audio/webm` o‘rniga `audio/mp4` yozadi — `useVoiceCommand.ts` da `audio/mp4` fallback bor, `api/app/services/stt.py` (`av.open`) bilan real iPadda sinab tasdiqlash shart).

### 4-bosqich: Ikki Serverga Joylash (Deploy)
- **Server 1 (`app.okulistai.uz` + `api.okulistai.uz` + Bot):**
  - Docker Compose: `postgres`, `api` (FastAPI + faster-whisper base modeli pre-loaded), `bot` (`aiogram 3`), `web-miniapp` (Nginx), reverse proxy (Caddy/Nginx + Let's Encrypt HTTPS).
  - `.env`: `ALLOWED_ORIGINS` ichiga `https://kiosk.okulistai.uz` va `https://app.okulistai.uz` qo‘shiladi.
- **Server 2 (`kiosk.okulistai.uz`):**
  - Alohida VPS / Cloudflare Pages / Vercel / Nginx serveri.
  - Build env: `VITE_API_BASE_URL=https://api.okulistai.uz`, `VITE_KIOSK_DEVICE_ID=...`, `VITE_KIOSK_DEVICE_KEY=...` (yoki iPadga bir marta Admin Setup ekranida kiritilib `localStorage`ga muhrlanadi — eng xavfsiz usul, shunda har bir shifoxona iPadi o‘z kalitiga ega bo‘ladi!).

### 5-bosqich: Shifoxona iPad Stendi Tayyorlovi va Sinov
- [ ] iPad Safari’da `https://kiosk.okulistai.uz` ni ochib **Add to Home Screen** (to‘liq ekranli PWA) qilish.
- [ ] iPadOS **Settings → Accessibility → Guided Access** ni yoqib, ilovani qulflash (bemor chiqib keta olmasligi uchun).
- [ ] iPad ekranining haqiqiy `pxPerMm` qiymatini bank karta bilan bir marta Admin menyusida kalibrlab saqlash.
- [ ] Stendga mat plyonka, tepadan soya va tashqi mikrofon o‘rnatish.
- [ ] End-to-end sinov: Bemor iPadda test topshiradi → QR chiqadi → Telefon kamerasi bilan skaner qiladi → `@okulistAI_bot` da 2 soniyada PDF ochiladi.
