# KO'ZIM — Telegram Mini App: ovozli ko'rish skrining va maslahatchi

> **Bu hujjat kodlovchi agent (AI agent) uchun to'liq texnik topshiriq (spec).**
> Agent bu hujjatni boshidan oxirigacha o'qib, bosqichma-bosqich quradi.
> Til: interfeys o'zbekcha (lotin, keyin kirill va rus). Kod, o'zgaruvchi va API nomlari inglizcha.

---

## 0. Agent uchun qoidalar (avval o'qing)

1. **Bu tashxis emas, skrining.** Har bir natija ekranida va PDF'da shu ogohlantirish bo'lishi shart. Hech qachon "sizda miopiya bor" demang. "Ko'rish o'tkirligi pasaygan bo'lishi mumkin, optometrist/oftalmolog ko'rigidan o'ting" deng.
2. **Dori, tomchi, davolash usuli tavsiya qilmang.** Faqat odatlar, tekshiruv va shifokorga yo'naltirish.
3. **Test hech qachon to'xtab qolmasin.** Ovoz ishlamasa, tugmalar chiqadi (fallback).
4. **Hech narsani to'qib chiqarmang.** Model aniqligi, tezlik, ma'lumot hajmi haqida raqamni faqat o'lchab bo'lgandan keyin yozing. Aniq bilmagan kutubxona/model nomini ishlatishdan oldin mavjudligini tekshiring.
5. **Mualliflik huquqi:** Ishihara, Snellen/Sloan rasmiy plastinalari va chizma-fayllarini nusxalamang. Rang plastinalarini kod bilan generatsiya qiling, optotiplarni SVG sifatida o'zingiz chizing yoki erkin litsenziyali shriftdan foydalaning.
6. **Maxfiylik:** sog'liq ma'lumoti sezgir. Minimal ma'lumot yig'ing, rozilik so'rang, ovoz yozuvlarini test tugagach o'chiring (foydalanuvchi alohida ruxsat bermasa).
7. Har bir bosqich oxirida **qabul mezonlari** (acceptance criteria) bo'yicha o'zingizni tekshiring va nima ishlamayotganini ochiq yozing.

---

## 1. Loyiha qisqacha

| | |
|---|---|
| **Nom** | KO'ZIM |
| **Format** | Telegram bot + Telegram Mini App (WebApp) |
| **Foydalanuvchi** | Hamma yoshdagilar: 6+ yosh bolalar (ota-ona yordamida), talabalar, ofis xodimlari, haydovchilar, 40+ yoshlilar, qariyalar |
| **Muammo** | Ko'rish muammosi kech aniqlanadi, ayniqsa qishloqlarda shifokor kam; odamlar o'zini tekshirishning oddiy yo'lini bilmaydi |
| **Yechim** | 2-3 daqiqalik ovozli test → rangli natija → shaxsiy maslahat → PDF hisobot → shifokorga yo'naltirish → takroriy eslatma |
| **Asosiy farq** | Foydalanuvchi telefonni uzoqroqqa qo'yib, **ovoz bilan javob beradi**. Ekranga tegmaydi (shu sabab masofadan test mumkin). Bot natijani va PDF'ni chatga yuboradi |
| **Yo'nalish** | 1. Sog'liq va farovonlik (qo'shimcha: 3. Inklyuziv jamiyat) |

---

## 2. Foydalanuvchi oqimi (user flow)

```
/start (bot) → "Testni boshlash" tugmasi → Mini App ochiladi
   ↓
[1] Kirish ekrani: til tanlash, yosh, "bu tashxis emas" roziligi
   ↓
[2] Tayyorgarlik:
      a) Ekran kalibrovkasi (bank karta bilan)
      b) Masofa (1 metr) ko'rsatmasi
      c) Mikrofon ruxsati va mikrofon sinovi ("Ayting: tepa")
      d) Yorug'lik tekshiruvi (kamera orqali yoki foydalanuvchi tasdig'i)
   ↓
[3] Testlar (har bir ko'z alohida: avval o'ng, keyin chap, so'ng ikkalasi):
      T1 Ko'rish o'tkirligi (E testi, ovoz: tepa/past/o'ng/chap)
      T2 Rang testi (raqamli doira, ovoz: raqam)
      T3 Astigmatizm (radial chiziqlar)
      T4 Amsler to'ri (markaziy ko'rish)
      T5 Yaqinni ko'rish (40+ uchun, matn o'qish)
      T6 Anketa (ekran vaqti, simptomlar, oilaviy anamnez)
   ↓
[4] Natija: Yashil / Sariq / Qizil + oddiy so'zlar bilan xulosa
   ↓
[5] Maslahatlar kartochkalari (nima qilish kerak, qanday kamchiliklar bor)
   ↓
[6] PDF hisobot → bot orqali chatga yuboriladi
   ↓
[7] Eslatma: "6 oydan keyin qayta tekshiring" (bot xabari)
```

Test davomiyligi: asosiy rejim ~2-3 daqiqa (T1 + T2), to'liq rejim ~8-10 daqiqa (hammasi).

---

## 3. Arxitektura

```
┌───────────────────────┐        ┌──────────────────────────────┐
│ Telegram Mini App     │ HTTPS  │ Backend (FastAPI, Python)    │
│ (React/Vite + TS)     │◄──────►│  /api/auth   (initData tekshiruv)
│  - Test dvigateli     │        │  /api/stt    (ovoz → buyruq)
│  - Ovoz yozish        │        │  /api/results
│  - Brauzerda          │        │  /api/report (PDF)           │
│    keyword model      │        │  Bot (aiogram) webhook       │
│    (onnxruntime-web)  │        └───────┬───────────┬──────────┘
└───────────────────────┘                │           │
                                  ┌──────▼─────┐ ┌───▼──────────────┐
                                  │ PostgreSQL │ │ STT worker       │
                                  │ (Supabase) │ │ (Whisper/MMS/    │
                                  └────────────┘ │  tashqi API)     │
                                                 └──────────────────┘
```

**Texnologiyalar**

| Qatlam | Tanlov | Izoh |
|---|---|---|
| Frontend | React + Vite + TypeScript, Tailwind, Framer Motion | Telegram WebApp SDK: `@twa-dev/sdk` yoki `telegram-web-app.js` |
| Backend | Python 3.11 + FastAPI | STT/PDF Python ekotizimida qulay |
| Bot | aiogram 3 | Webhook rejimi |
| Baza | PostgreSQL (Supabase) | Row Level Security yoqilgan |
| STT (server) | faster-whisper (fine-tuned) / MMS / tashqi uz STT API | 5-bo'limga qarang |
| STT (brauzer) | Kichik keyword-classifier (ONNX) | Yopiq lug'at uchun eng tez va maxfiy |
| TTS | Oldindan generatsiya qilingan audio fayllar | 6-bo'lim |
| PDF | WeasyPrint (HTML → PDF) yoki ReportLab | Unicode shrift bilan |
| Deploy | Frontend: Vercel/Netlify/Cloudflare Pages; Backend: Render/Railway/VPS | HTTPS shart |

**Telegram Mini App bo'yicha muhim texnik eslatmalar (agent tekshirsin):**
- Mini App faqat **HTTPS** manzilda ishlaydi. BotFather orqali `/newapp` yoki menyu tugmasiga URL bog'lanadi.
- Foydalanuvchini faqat `initData`ni **serverda HMAC bilan tekshirib** tan oling (bot token bilan). Klient yuborgan `user.id`ga ishonmang.
- Mikrofon: `navigator.mediaDevices.getUserMedia({audio:true})`. Android Telegram'da odatda ishlaydi. iOS'da Telegram WebView'da mikrofon ruxsati versiyaga bog'liq. Haqiqiy qurilmalarda sinab ko'ring.
- **`SpeechRecognition` (Web Speech API) iOS WebView va ko'p Telegram muhitlarida ishonchsiz.** Shuning uchun asosiy yo'l sifatida `MediaRecorder`/Web Audio ishlating, Web Speech'ni faqat qo'shimcha sifatida.
- `MediaRecorder` formati qurilmaga qarab farq qiladi (Android: webm/opus; iOS: mp4/aac). Serverda `ffmpeg` bilan 16 kHz mono WAV'ga o'giring.
- Fayl yuklab olishga ishonmang. PDF'ni **bot orqali `sendDocument`** bilan yuboring.
- Mavzu: `Telegram.WebApp.themeParams` va `colorScheme` bilan qorong'u/yorug' rejimni moslang. `Telegram.WebApp.expand()`, `HapticFeedback` ishlating.

---

## 4. Testlar: aniq spetsifikatsiya

### 4.0 Ekran kalibrovkasi va o'lcham hisobi (hamma testning asosi)

Telefon ekranidagi CSS piksel jismoniy mm emas. Shuning uchun:

1. Foydalanuvchi bank kartasini (standart kenglik **85.60 mm**) ekranga qo'yadi va ekrandagi to'rtburchak kartaning eniga to'g'ri kelguncha slayderni suradi.
2. `pxPerMm = rectWidthCssPx / 85.6` ni saqlang.

**Optotip o'lchami formulasi.** 1.0 (6/6 yoki 20/20) satr optotipi **5 yoy daqiqasi** (5 arcmin) burchakda ko'rinadi. logMAR satri uchun:

```
theta_arcmin = 5 * 10^(logMAR)
heightMm     = 2 * distanceMm * tan( (theta_arcmin / 60) * (π/180) / 2 )
heightPx     = heightMm * pxPerMm
```

Misol: masofa 1000 mm, logMAR 0.0 → ~1.45 mm; logMAR 1.0 → ~14.5 mm.

Agar `heightPx` < 4 CSS px bo'lsa, ekran/masofa bu satr uchun yaroqsiz: foydalanuvchiga "telefonni yaqinroq qo'ying" deng yoki shu satrni o'tkazib yuboring. `devicePixelRatio` hisobga olinsin.

**Masofa:** standart **1 metr** (telefonni stolga/shtativga qo'yib, kursiyni 1 m uzoqlikda qo'yish; "qadam" yoki ruchka/lenta bilan o'lchash). Natija PDF'da masofa ko'rsatiladi.
Keyingi bosqich: kamera orqali masofa baholash (MediaPipe Face Mesh, ko'z qorachig'i/iris diametri ~11.7 mm doimiy deb olinadi, bir marta ma'lum masofada kalibrovka kerak). MVPda qo'lda o'lchash yetarli.

Ko'zni yopish: "Chap ko'zingizni kaftingiz bilan yoping (bosmang)". Ko'zoynak taqadigan bo'lsa, qo'yib o'tsin; natijada "ko'zoynak bilan / ko'zoynaksiz" belgisi saqlansin.

### 4.1 T1 — Ko'rish o'tkirligi (Tumbling E, ovozli)

- Optotip: **E harfi 4 yo'nalishda** (tepaga, pastga, o'ngga, chapga ochiq). Foydalanuvchi **yo'nalishni so'z bilan aytadi**: `tepa`, `past`, `o'ng`, `chap`; `bilmayman` ham bo'ladi.
- logMAR satrlari: `1.0, 0.8, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0.0, -0.1`
- Har satrda 5 ta optotip (yo'nalish tasodifiy, ketma-ket 2 martadan ko'p takrorlanmasin).
- Satr o'tdi: **≥ 3/5 to'g'ri**.
- Boshlanish: logMAR 0.8 dan; xato bo'lsa kattaroqqa, to'g'ri bo'lsa kichikka (oddiy ketma-ket tushish). Eng kichik o'tilgan satr = ko'rish o'tkirligi.
- Har optotipga **6 soniya** kutish; javob bo'lmasa "bilmayman".
- Natija formatlari: `logMAR`, o'nlik (decimal = 10^(-logMAR)), 6/x Snellen ekvivalenti.
- Har bir ko'z alohida: O'ng (OD), Chap (OS).

**Skrining chegaralari** (konservativ, shifokor bilan tasdiqlansin):

| Holat | Ko'rish o'tkirligi (har bir ko'z, o'nlik) | logMAR | Rang |
|---|---|---|---|
| Yaxshi | ≥ 0.8 | ≤ 0.1 | Yashil |
| Kuzating | 0.5 – 0.8 dan past | 0.1 < x ≤ 0.3 | Sariq |
| Shifokorga | < 0.5 yoki ko'zlar orasida ≥ 2 satr farq | > 0.3 yoki farq ≥ 0.2 | Qizil |

Bolalar (6-12 yosh) uchun ham shu chegara boshlang'ich; oftalmolog bilan aniqlashtirilsin. **6 yoshgacha** bu test mos emas: "Kichik yoshdagi bola uchun shifokor ko'rigi kerak" xabari ko'rsatilsin.

### 4.2 T1b — Harf rejimi (ixtiyoriy, "Tajriba" belgisi bilan)

Foydalanuvchi talabi: harflarni ovoz bilan aytish. Yakka harflarni tanish o'zbek tilida qiyin (b/p, m/n, s/sh, d/t aralashadi). Shuning uchun:

- Faqat **ovozi bir-biridan keskin farq qiladigan to'plam**: boshlang'ich nomzodlar: `A, O, U, K, L, T, Z, R, N, D` (o'zbekcha talaffuz: "a, o, u, ka, el, te, zet, er, en, de").
- Bu to'plamni **haqiqiy ovoz yozuvlarida konfuziya matritsasi bilan tekshirib**, eng ko'p adashadigan 2-3 harfni almashtiring.
- Optotip shakli: o'zingiz SVG sifatida chizgan geometrik sans-serif harflar (yoki erkin litsenziyali optotip shrifti, litsenziyasini tekshiring).
- Harf rejimi sifati E rejimidan past bo'lsa, buni UI'da ochiq yozing.

### 4.3 T2 — Rang testi (daltonizm skrining)

- Plastinalar **kod bilan generatsiya qilinadi** (Ishihara nusxalanmaydi):
  - Canvas'da tasodifiy o'lchamli doiralar bilan "circle packing" qiling.
  - Doiralar orasida 1 xonali raqam (0-9) shakli bir rangda, fon boshqa rangda (qizil-yashil kuzatuvchi uchun adashadigan juftliklar).
  - Har doiraga yorug'lik/to'yinganlik shovqini qo'shing (faqat rangdan emas, yorqinlikdan topib bo'lmasin).
- Kamida 8 plastina + 1 nazorat (hamma ko'ra oladigan).
- Foydalanuvchi raqamni **ovoz bilan** aytadi: `nol, bir, ikki, uch, to'rt, besh, olti, yetti, sakkiz, to'qqiz` (+ raqam bilan ham, "bilmayman").
- 6+ xato (yoki aniq naqsh) → "Rang ajratishda qiyinchilik belgisi" (Sariq/Qizil emas, **ma'lumot** darajasida; rasmiy tashxis oftalmologda).
- **Cheklov:** o'z plastinalaringiz klinik tasdiqlanmagan va ekran ranglari qurilmaga bog'liq. Buni natijada ochiq yozing.

### 4.4 T3 — Astigmatizm (radial chiziqlar)

- 12-24 ta radial chiziq (soat siferblati kabi), qora fonda oq yoki aksincha.
- Savol: "Chiziqlar bir xil qoramtirmi yoki ba'zilari ravshanroq/qoraroqmi?" Javob: `bir xil` / `ba'zilari qorayroq`.
- Agar "ba'zilari" bo'lsa, qaysi yo'nalish (soat raqami) tanlanadi (tugmalar bilan, bu yerda ovoz shart emas).
- Natija: "Astigmatizm belgisi bo'lishi mumkin" (Sariq). Ko'zoynak bilan o'tilsa, belgilang.

### 4.5 T4 — Amsler to'ri (markaziy ko'rish)

- 20×20 to'r, markazda nuqta. Savollar: "Chiziqlar egilganmi/to'lqinsimonmi?", "Yetishmayotgan, xira yoki qora joy bormi?"
- Foydalanuvchi buzilgan hududni bosib belgilaydi.
- Har qanday "ha" → **Qizil: tezroq oftalmologga** (markaziy to'r parda kasalliklari belgisi bo'lishi mumkin). Ehtiyotkor, lekin vahima qilmaydigan matn.

### 4.6 T5 — Yaqinni ko'rish (40+ yosh uchun taklif qilinadi)

- Telefon 40 sm da (qo'l uzunligidan qisqaroq), ko'zoynak taqqan holda.
- Kichikdan kattaga paragraflar (N-shkala/Jaeger o'xshash o'lchamlar, mm da hisoblangan). Foydalanuvchi qaysi satrgacha qiynalmay o'qishini bosadi.
- Natija: "Yaqin o'qishda qiyinchilik belgisi", maslahat: optometristga murojaat.

### 4.7 T6 — Anketa (xavf omillari va simptomlar)

Savollar (hammasi ixtiyoriy):
1. Yosh, jins (ixtiyoriy), ko'zoynak/linza taqasizmi
2. Kuniga ekran vaqti (soat)
3. Ko'z qurishi/charchashi, bosh og'rig'i, xiralashish, qorong'uda ko'rishning yomonligi
4. Oilada ko'z kasalligi (glaukoma, miopiya), diabet, gipertoniya
5. Oxirgi marta shifokor ko'rigi qachon bo'lgan
6. **Favqulodda belgilar** (9-bo'limga qarang): bor bo'lsa, test to'xtatilib darhol ogohlantirish chiqadi

---

## 5. Ovoz orqali javob (STT): to'liq yechim

### 5.1 Muammo haqida halol xulosa

- O'zbek tili past resursli til; umumiy STT modellarda xatolik yuqori.
- Biz **erkin nutq** emas, **yopiq lug'at** (10-20 ta so'z) tanishimiz kerak. Bu masalani ancha osonlashtiradi.
- Shuning uchun asosiy qaror: **uchta qatlam** (pastdan yuqoriga ishonchlilik).

### 5.2 Qatlamlar

| Qatlam | Nima | Qachon ishlatiladi |
|---|---|---|
| **A. Brauzerdagi keyword-classifier** (o'zimiz o'qitamiz, ONNX) | 14-30 buyruq so'zini tanish, brauzerda, 50-150 ms | Asosiy yo'l (yopiq lug'at) |
| **B. Server STT + lug'atga moslash** | Whisper/MMS/tashqi API; natija lug'atga fuzzy-moslashtiriladi | A past ishonch bersa yoki model yuklanmasa |
| **C. Tugmalar** | Ekranda katta tugmalar | Ovoz ishlamasa / foydalanuvchi xohlasa |

Qaror daraxti (har optotip uchun):

```
audio yozildi → A: confidence ≥ 0.85 ? → qabul
                  yo'q → B: lug'atga moslash score ≥ 0.75 ? → qabul
                           yo'q → "Qaytaring" (1 marta) → yana yo'q → tugmalar (C)
```

Ketma-ket 2 ta tanimaslikdan keyin avtomatik tugmalar rejimiga o'tilsin va foydalanuvchiga ayting.

### 5.3 Lug'at (yopiq to'plam) va fonetik sinonimlar

```json
{
  "directions": {
    "up":    ["tepa", "tepaga", "yuqori", "yuqoriga"],
    "down":  ["past", "pastga", "quyi"],
    "right": ["o'ng", "ong", "o'ngga", "ongga"],
    "left":  ["chap", "chapga"],
    "unknown": ["bilmayman", "ko'rmayman", "korolmayman"]
  },
  "digits": {
    "0": ["nol", "no'l"], "1": ["bir"], "2": ["ikki", "iki"], "3": ["uch"],
    "4": ["to'rt", "tort"], "5": ["besh"], "6": ["olti"], "7": ["yetti"],
    "8": ["sakkiz"], "9": ["to'qqiz", "toqqiz"]
  }
}
```

- Hamma matnni normalizatsiya qiling: kichik harf, `‘ ’ ʻ ʼ ` `'` ga birlashtirish, kirill → lotin transliteratsiyasi, ortiqcha belgilarni olib tashlash.
- Kirill ("тепа", "паст", "ўнг", "чап") va rus ("вверх", "вниз", "право", "лево") sinonimlari ham qo'shilsin.
- Moslash: aniq moslik → Levenshtein masofasi ≤ 1 (qisqa so'zlar uchun) → fonetik kalit (masalan, o'zbekcha uchun oddiy qoidalar: `o'`/`o`, `g'`/`g`, `q`/`k` yaqinligi). Hamma mos kelmasa, `null`.

### 5.4 Whisper bilan yopiq lug'atni qo'llash (B qatlami uchun)

Erkin transkripsiya o'rniga **nomzodlar qayta baholash** (candidate rescoring):
1. Har bir nomzod so'z uchun (masalan, 4 ta yo'nalish) Whisper dekoderi shu matnni berilgan audio uchun qanchalik ehtimolli deb hisoblashini (log-probability) hisoblang.
2. Eng yuqori ehtimolli nomzodni oling, ehtimollar farqi kichik bo'lsa "ishonchsiz" deb belgilang.
Bu erkin transkripsiyadan ancha barqaror, chunki model "o'ylab topishi" mumkin bo'lgan so'zlar chiqarib tashlanadi.
Oddiyroq variant: `initial_prompt` ga lug'atni berish + natijani 5.3 bo'yicha moslash.

### 5.5 Server STT endpoint

```
POST /api/stt/command
Headers: X-Telegram-Init-Data: <initData>
Body (multipart): audio (webm/mp4), vocab ("directions"|"digits"|"letters"), session_id, trial_id
Response: {
  "label": "left" | null,
  "confidence": 0.93,
  "alternatives": [{"label":"right","score":0.04}],
  "engine": "kw-onnx" | "whisper-ft" | "api",
  "latency_ms": 640
}
```

Server qadamlari: `ffmpeg` → 16 kHz mono WAV → VAD (silero-vad yoki oddiy energiya) bilan jimlikni kesish → model → 5.3 moslashtirish. Maqsad: **< 1.5 s** to'liq javob.

**Brauzerda yozish:**
- Optotip ko'rsatilgach mikrofon yoqiladi (vizual to'lqin).
- Oddiy energiya-VAD bilan gap boshi/oxiri aniqlanadi (maks. 3 s), 16 kHz'ga resample (AudioWorklet).
- Atrof shovqini balandligi tekshiruvi: tayyorgarlikda 2 soniya jimlik o'lchanadi; shovqin yuqori bo'lsa ogohlantirish.

### 5.6 Mavjud o'zbekcha STT variantlarini baholash (qaror qilishdan oldin sinab ko'ring)

Quyidagilar nomzod, **har birini siz yig'gan test to'plamida o'lchab**, eng yaxshisini tanlang (mavjudligi, narxi, litsenziyasi o'zgargan bo'lishi mumkin, tekshiring):

| Variant | Turi | Izoh |
|---|---|---|
| OpenAI Whisper (small/medium/large-v3), `faster-whisper` orqali | Ochiq model | O'zbekcha qo'llab-quvvatlanadi, sifati o'rtacha, fine-tune bilan yaxshilanadi |
| Meta MMS (`facebook/mms-1b-all`, o'zbek adapteri) | Ochiq model | Past resursli tillar uchun, lotin/kirill |
| Microsoft Azure Speech (`uz-UZ`) | Bulut API | Barqaror, pullik, internet shart |
| Google Cloud Speech-to-Text (`uz-UZ`) | Bulut API | Pullik, internet shart |
| Mahalliy provayderlar (masalan, MohirAI/Muxlisa, UzbekVoice) | API | O'zbek tiliga ixtisoslashgan, shartlarini o'zingiz tekshiring |

Baholash: 14 ta buyruq × kamida 20 ta ovoz egasi × 3 takror. Metrika: **accuracy**, **konfuziya matritsasi**, **latency**, **narx**. Jadvalni "O'z-o'zini tahlil" bo'limiga qo'ying.

---

## 6. Ovozli ko'rsatmalar (TTS)

Ilova gapirishi kerak ("Telefonni 1 metr uzoqlikka qo'ying", "Chap ko'zingizni yoping", "Tayyor bo'lsangiz, ayting: boshlash").

**Qaror: real vaqtli TTS kerak emas. Hamma ko'rsatmalar oldindan generatsiya qilinadi** (matnlar qat'iy va ma'lum). Afzalliklari: tez, internetsiz ishlaydi, narx yo'q, sifat nazorat qilinadi.

Jarayon:
1. `tts/script_uz.json` ichida barcha ko'rsatma matnlari (kalit → matn), lotin, kirill va rus.
2. TTS vositasi bilan fayllarga o'tkazing. Nomzodlar (sifatini quloq bilan baholang, litsenziya/narxni tekshiring): Azure Neural TTS o'zbek ovozlari (`uz-UZ`), Meta MMS-TTS o'zbek modeli (ochiq), mahalliy provayderlar.
3. Fayllarni `/public/audio/{lang}/{key}.mp3` (Opus/MP3, ~32-48 kbps) ga joylang.
4. Ilova ishga tushganda ko'rsatma audiolarini oldindan yuklab oladi (preload), Service Worker bilan keshlaydi.
5. Foydalanuvchi ovozni o'chirib, faqat matn bilan ishlata oladi (sozlamalar).
6. **Ovoz yozish vaqtida TTS o'ynamasin** (aks-sado STT'ni buzadi). Tartib: ko'rsatma → pauza → mikrofon.

Matnlarni o'zbek tilida **ona tilida so'zlashuvchi tekshirib chiqsin** (talaffuz va grammatika).

---

## 7. Modellarni o'qitish (training) rejasi

### 7.1 Maqsad va ustuvorlik

| Ustuvorlik | Model | Maqsad |
|---|---|---|
| **P0** | Keyword-classifier (kichik CNN yoki Wav2Vec2 bosh qismi) | 14-30 buyruq, brauzerda ishlaydi |
| **P1** | Whisper (small) LoRA fine-tune | Server fallback, raqamlar va yo'nalishlarda aniqlik |
| **P2** | Harf klassifikatori | Harf rejimi uchun |

Birinchi versiya uchun **P0 yetarli va eng amaliy**. P1 vaqt qolsa.

### 7.2 Ma'lumot yig'ish (eng muhim ish)

**Yig'ish uchun alohida kichik Mini App sahifasi** (`/collect`) quriladi: tasodifiy so'z ko'rsatadi, foydalanuvchi aytadi, 1.5 s yozadi, saqlaydi.

- **Rozilik shart:** "Ovozim model o'qitish uchun ishlatilishiga roziman". Rozilik bayonnomasini saqlang. 18 yoshgacha bo'lganlar uchun ota-ona roziligi.
- Metadata (anonim): yosh guruhi, jins, viloyat/shahar, qurilma turi, muhit (jim/shovqinli). Ism va telefon saqlanmasin.
- Maqsad: **kamida 60-100 ta turli odam**, har biri har so'zni 3-5 marta. Turli yosh (bola, kattalar, qariyalar), turli viloyat lahjalari, turli telefonlar, shovqinli/jim joylar.
- Sinflar: yo'nalishlar (4), raqamlar (10), `bilmayman`, `tayyor/boshlash`, `ha`, `yo'q` + `_unknown_` (boshqa so'zlar, jumlalar) + `_silence_` (jimlik/shovqin).
- Qo'shimcha ochiq ma'lumot (**litsenziyasini tekshirib**): Mozilla Common Voice (o'zbek), Google FLEURS (o'zbek). Ular `_unknown_` va umumiy nutq uchun yaxshi.
- Saqlash: 16 kHz mono WAV, `data/raw/{speaker_id}/{label}_{n}.wav`.
- Bo'lish: **train/val/test ni gapiruvchi bo'yicha** ajrating (bir odam turli to'plamlarda bo'lmasin), aks holda aniqlik soxta oshadi.

### 7.3 Augmentatsiya

Tezlik ±10%, ovoz balandligi, shovqin qo'shish (xona, ko'cha, shamol; shovqin fayllarini erkin litsenziyali manbadan), reverberatsiya (xona aks-sadosi), vaqt siljishi, SpecAugment (maska). Telefon mikrofonini simulyatsiya qilish uchun past chastotali filtr.

### 7.4 P0: keyword-classifier (PyTorch → ONNX)

Kirish: log-mel spektrogram (16 kHz, 40-64 mel, 1.5 s). Kichik CNN (DS-CNN yoki oddiy 4 qatlamli konv.) yetarli (< 1-3 MB).

```python
# train_kws.py  (boshlang'ich skelet; agent to'ldirib, ishga tushirib sinasin)
import torch, torch.nn as nn, torchaudio
from torch.utils.data import DataLoader

LABELS = ["tepa","past","ong","chap","bilmayman","nol","bir","ikki","uch","tort",
          "besh","olti","yetti","sakkiz","toqqiz","tayyor","ha","yoq","_unknown_","_silence_"]

mel = torchaudio.transforms.MelSpectrogram(sample_rate=16000, n_fft=512,
        win_length=400, hop_length=160, n_mels=64)
db  = torchaudio.transforms.AmplitudeToDB()

class KWS(nn.Module):
    def __init__(self, n_classes):
        super().__init__()
        def blk(i,o): return nn.Sequential(nn.Conv2d(i,o,3,padding=1), nn.BatchNorm2d(o),
                                           nn.ReLU(), nn.MaxPool2d(2))
        self.f = nn.Sequential(blk(1,32), blk(32,64), blk(64,96), blk(96,128))
        self.head = nn.Sequential(nn.AdaptiveAvgPool2d(1), nn.Flatten(),
                                  nn.Dropout(0.3), nn.Linear(128, n_classes))
    def forward(self, wav):                 # wav: [B, 24000]
        x = db(mel(wav)).unsqueeze(1)       # [B,1,64,T]
        return self.head(self.f(x))

# Dataset: wav yuklash, 1.5 s ga kesish/to'ldirish, augmentatsiya, label indeksi.
# Optimizer: AdamW, lr 1e-3 → cosine, 30-60 epoch, label smoothing 0.05.
# Metrika: val accuracy, har sinf recall, konfuziya matritsasi.
# Eksport: torch.onnx.export(model, torch.randn(1,24000), "kws.onnx", opset_version=17)
# Brauzer: onnxruntime-web (WASM). Log-mel'ni JS'da ham xuddi shunday hisoblash kerak,
#          yoki mel-qatlamni ONNX grafigiga qo'shib eksport qiling (afzal).
```

**Muhim:** treningda va brauzerda **bir xil** audio oldindan ishlov (resample, normalizatsiya, mel parametrlari) bo'lsin. Eng ko'p uchraydigan xato shu.

**Ishonchlilik uchun:** `softmax` ishonchi + ikkinchi eng yuqori ball farqi (margin) bilan "rad etish" (reject) mantiqi qo'shing; ishonch past bo'lsa, B qatlamiga o'ting.

**Maqsad (qabul mezoni):** test to'plamida (yangi gapiruvchilar) **≥ 95% accuracy** yo'nalish va raqam sinflarida. Erishilmasa, qaysi sinflar adashayotganini ko'rsating va ma'lumot qo'shing. **Raqamni oldindan va'da qilmang; faqat o'lchangan natijani yozing.**

### 7.5 P1: Whisper LoRA fine-tune (server uchun)

- Asos: `openai/whisper-small` (GPU bo'lsa medium). Kutubxonalar: `transformers`, `peft`, `datasets`, `accelerate`, `evaluate`.
- Ma'lumot: (a) o'zimiz yig'gan buyruq yozuvlari (matn = lug'atdagi so'z), (b) Common Voice/FLEURS o'zbek qismidan tanlama (umumiy o'zbek nutqini yo'qotmaslik uchun aralashtiring).
- Til: `language="uz"`, `task="transcribe"`.
- Metrika: WER va **buyruq-accuracy** (bizga aynan shu kerak).
- LoRA: `r=16, alpha=32, target_modules=["q_proj","v_proj"]`, 8-bit/fp16, lr ~1e-4…1e-3 (LoRA uchun), 3-5 epoch. Tekshiruvga ko'ra sozlang.
- Eksport: `faster-whisper` uchun CTranslate2 formatiga konvertatsiya (`ct2-transformers-converter`), int8 kvantlash. CPU'da tezlikni o'lchang.
- Hisoblash resursi: Google Colab, Kaggle yoki Hugging Face; bepul GPU bilan small model uchun yetarli bo'lishi mumkin.

### 7.6 P2: Harf klassifikatori

P0 bilan bir xil arxitektura, sinflar = tanlangan 10 harf ovozi. Harf yozuvlarini ham yig'ing (har harf 5+ marta, ko'p odamdan). Konfuziya matritsasiga qarab to'plamni yangilang.

### 7.7 Modelni boshqarish (MLOps minimal)

- Model versiyalari: `models/kws/v1/…`, `metrics.json` (accuracy, sinf bo'yicha recall, test to'plami hajmi, sana).
- Saqlashga ma'lumot nusxasi (anonim) va trening skriptlari (reproducible: seed, konfiguratsiya).
- Ilova ichida: foydalanuvchi "Javob noto'g'ri tanildi" tugmasi → tuzatish → (ruxsat bilan) yangi ma'lumot sifatida saqlanadi. Bu modelni keyin yaxshilaydi.

---

## 8. Maslahat dvigateli (deterministik, qoidaga asoslangan)

Maslahatlar **qoidalar jadvalidan** olinadi (LLM'ga ishonmang: tibbiy mavzuda "to'qib chiqarish" xavfli). Matnlar `advice.json` da, har biri `id`, `severity`, `title`, `text`, `when` shartlari bilan. **Hamma matnni ko'z shifokori ko'rib chiqishi shart** (bu intervyuning ham bir qismi).

### 8.1 Natija darajalari

| Daraja | Ma'no | Tugma |
|---|---|---|
| 🟢 Yashil | Skrining bo'yicha muammo ko'rinmadi | "Yiliga 1 marta qayta tekshiring" + eslatma |
| 🟡 Sariq | Kuzatish/optometrist ko'rigi tavsiya | "Optometrist/optika topish", eslatma 1-2 oyga |
| 🔴 Qizil | Tezroq oftalmolog ko'rigi tavsiya | "Shifokorga yoziling", PDF yuborish |
| 🚨 Favqulodda | Darhol tibbiy yordam | Tez yordam (103) / eng yaqin ko'z shifoxonasi ko'rsatmasi |

### 8.2 Qoidalar jadvali (boshlang'ich; shifokor tasdiqlasin)

| Shart | Daraja | Maslahat mohiyati |
|---|---|---|
| Ko'rish o'tkirligi OD/OS ≥ 0.8 | 🟢 | Hozircha muammo ko'rinmadi, yiliga bir marta tekshiring |
| Ko'rish o'tkirligi 0.5-0.8 dan past | 🟡 | Uzoqni ko'rishda pasayish belgisi; optometrist ko'rigi, ko'zoynak kerak bo'lishi mumkin. Shu paytgacha yaxshi yoritilgan joyda o'qing, doskaga/ekranga yaqinroq o'tiring |
| Ko'rish o'tkirligi < 0.5 | 🔴 | Oftalmolog/optometristga tezroq murojaat |
| Ko'zlar orasida sezilarli farq (≥ 0.2 logMAR) | 🔴 | Ko'zlardan biri sustroq: bolalarda muhim (ambliopiya xavfi), tezroq tekshiruv |
| Astigmatizm belgisi | 🟡 | Tasvir xiraligi/buzilishi belgisi; oftalmolog ko'rigi; ko'zoynak/linzani faqat shifokor tanlaydi |
| Amsler anomaliyasi | 🔴 | Markaziy ko'rishda o'zgarish belgisi: yaqin kunlarda oftalmolog ko'rigi |
| Rang testida ko'p xato | 🟡 (ma'lumot) | Rang farqlashda qiyinchilik belgisi; tug'ma bo'lishi mumkin; rasmiy test oftalmologda; kasb tanlashda (haydovchilik, elektr, dizayn) e'tiborga oling |
| Yaqinni ko'rish qiyin (40+) | 🟡 | Yoshga bog'liq yaqin ko'rish o'zgarishi bo'lishi mumkin; optometrist |
| Ekran ≥ 6 soat + ko'z qurishi/charchashi | 🟡 (odat) | 20-20-20 qoidasi (har 20 daqiqada 20 soniya, ~6 m uzoqqa qarang), ko'proq ko'z qovog'ini yumib-oching, ekran ko'zdan 50-70 sm, xona yorug'ligi mos bo'lsin, ekran porloqligini muhitga moslang |
| Oilada glaukoma/diabet + 40+ yosh | 🟡 | Yiliga profilaktik ko'z ko'rigi (bosim, ko'z tubi) |
| Hammasi yaxshi | 🟢 | Ochiq havoda ko'proq vaqt (ayniqsa bolalarga), yetarli uyqu, ko'zni ishqalamaslik, quyosh nurida UV-himoyali ko'zoynak, ratsionda A vitaminli va yashil bargli sabzavotlar |

### 8.3 Favqulodda belgilar (ilovaning istalgan joyida, anketadan)

Quyidagilar tanlansa, **test to'xtatiladi** va katta qizil ekran chiqadi: *"Bu belgilar shoshilinch tibbiy yordam talab qilishi mumkin. Darhol shifokorga yoki 103 ga murojaat qiling."*
- To'satdan ko'rish yo'qolishi yoki keskin pasayishi
- Ko'z oldida chaqnashlar, "uchayotgan dog'lar" ko'payishi, "parda" tushishi
- Kuchli ko'z og'rig'i, ko'ngil aynishi bilan
- Ko'z shikastlanishi, kimyoviy modda tushishi
- Qo'sh ko'rinish (to'satdan), yuz/qo'l bo'shashishi bilan birga

### 8.4 Shaxsiy "Kamchiliklar va nima qilish kerak" kartochkalari

Natija sahifasida har bir topilma uchun alohida kartochka:
- **Nima aniqlandi** (oddiy tilda, 1 jumla)
- **Bu nimani anglatishi mumkin** (qat'iy "bo'lishi mumkin" tilida)
- **Nima qilish kerak** (3 ta qisqa qadam)
- **Qachongacha** (muddat: "1 hafta ichida", "1 oy ichida", "yiliga bir marta")
- **Qaysi mutaxassis** (optometrist / oftalmolog)

Ixtiyoriy keyingi bosqich: LLM faqat **matnni soddalashtirish/tarjima** uchun (ma'lumot bermaydi, faqat qoidadagi matnni qayta aytadi), natija shifokor tasdiqlagan matn bilan solishtiriladi.

---

## 9. PDF hisobot

**Maqsad:** natijani foydalanuvchi saqlab, shifokorga ko'rsata olsin. Bot orqali chatga yuboriladi.

**Yaratish:** serverda HTML shablon → WeasyPrint (yoki ReportLab) → PDF. Shrift: **Noto Sans / Inter** (o'zbek `o'`, `g'` va kirill belgilari uchun Unicode to'liq bo'lishi shart; PDF ichiga embed qilinadi).

**Tarkib (1-2 sahifa):**
1. Sarlavha: logo, "KO'ZIM — ko'rish skrining hisoboti", sana/vaqt, hisobot ID
2. Foydalanuvchi: ism (ixtiyoriy), yosh, ko'zoynak holati
3. Shartlar: masofa (1 m), ekran kalibrovkasi bajarilgani, ovoz/tugma rejimi
4. **Umumiy natija:** 🟢/🟡/🔴 halqa va 2-3 jumlali xulosa
5. Test jadvali: har bir test, O'ng/Chap ko'z natijalari (logMAR, o'nlik, Snellen ekvivalenti), rang testi, astigmatizm, Amsler, yaqin ko'rish
6. Kamchiliklar va maslahatlar (8.4 kartochkalar qisqa shaklda)
7. Oldingi natijalar bilan solishtirish grafigi (agar bo'lsa)
8. **Ogohlantirish:** "Ushbu hisobot tibbiy tashxis emas, dastlabki skrining. Aniq tashxis va davolash uchun mutaxassisga murojaat qiling."
9. QR-kod (hisobotni tekshirish uchun, ixtiyoriy)

**Yuborish:**
```
POST /api/report/{session_id}  → PDF yaratadi
Bot: bot.send_document(chat_id=user.telegram_id, document=pdf_bytes, filename="kozim_hisobot_2026-..pdf",
                        caption="Natijangiz tayyor. Tashxis emas, skrining.")
```
Mini App'da tugma: "PDF'ni chatga yuborish". PDF serverda **saqlanmaydi** (yoki 24 soatdan keyin o'chiriladi), foydalanuvchi o'zida Telegram chatda saqlaydi.

---

## 10. Dizayn tizimi

**Kayfiyat:** toza, tinch, ishonchli tibbiy. Quruq emas, qo'rqituvchi emas. Telegram mavzusiga moslashadi.

### 10.1 Ranglar (CSS o'zgaruvchilari)

```css
:root {
  --primary:   #0F766E;  /* chuqur ko'k-yashil */
  --primary-2: #14B8A6;
  --bg:        #F7FAFA;  --surface: #FFFFFF;  --text: #0F1F22;  --muted: #5B7377;
  --ok: #16A34A;  --warn: #F59E0B;  --bad: #DC2626;  --emergency: #991B1B;
  --radius: 20px; --radius-lg: 28px;
}
[data-theme="dark"] {
  --bg: #0B1517; --surface: #122326; --text: #E8F2F3; --muted: #8DA6AA;
}
```
Telegram `themeParams` bo'lsa, ulardan foydalaning; bo'lmasa yuqoridagilar.

**Test ekranlari uchun alohida qoida:** testda optotip **sof qora oq fonda** (yoki sof oq qora fonda, ikkala variant ham ko'rsatiladi), yuqori kontrast. Dizayn bezaklari test vaqtida yo'q: faqat optotip va mikrofon indikatori. Yorqinlik/kontrastni ilova o'zgartirmaydi, faqat foydalanuvchiga "ekran porloqligini 70-100% qiling" maslahati beriladi.

### 10.2 Tipografiya
Manrope yoki Inter (o'zbek lotin va kirill belgilari to'g'ri chiqishini tekshiring). Asosiy matn 16-18 px, sarlavha 24-32 px. **Katta shrift rejimi** (qariyalar): 22-26 px.

### 10.3 Komponentlar va harakat
- Tugmalar katta: balandligi **≥ 56 px**, to'liq kenglik, yumaloq burchak.
- Mikrofon tugmasi markazda katta; tinglayotganda to'lqin (waveform) animatsiyasi; tanilganda tasdiq belgisi + yengil `HapticFeedback`.
- Natija halqasi (ring) 0 dan silliq to'ladi (600-900 ms).
- To'g'ri javobda yengil yashil yonish; xato bo'lsa jazolovchi emas, neytral.
- Sahifa o'tishlari: yengil slide/fade (200-300 ms), `prefers-reduced-motion` hurmat qilinsin.
- Progress: yuqorida ingichka chiziq (test bosqichlari).

### 10.4 Qulaylik (accessibility)
Kontrast WCAG AA+, katta shrift, ovozli ko'rsatma, ranglarga bog'liq bo'lmagan belgilar (ikonka + matn + rang), `aria-label`lar, bitta ekranda bitta vazifa.

### 10.5 Ekranlar ro'yxati

| № | Ekran | Asosiy element |
|---|---|---|
| 1 | Kirish | Slogan, til (O'zbek lotin/Кирилл/Русский), "Boshlash" |
| 2 | Rozilik | "Tashxis emas, skrining", ma'lumotlarga rozilik |
| 3 | Profil (qisqa) | Yosh guruhi, ko'zoynak (ha/yo'q), oila a'zosi tanlash |
| 4 | Kalibrovka | Bank karta, slayder, masofa ko'rsatmasi |
| 5 | Mikrofon sinovi | "Ayting: tepa", to'lqin, ruxsat so'rash |
| 6 | Test (har xil) | Optotip, mikrofon indikatori, "tugmalar" zaxira |
| 7 | Ko'zni almashtirish | "Endi chap ko'zni yoping" |
| 8 | Natija | Rangli halqa, xulosa, ko'z bo'yicha ko'rsatkichlar |
| 9 | Maslahatlar | Kartochkalar, "Shifokorga yozilish" |
| 10 | PDF | "Chatga yuborish" |
| 11 | Tarix | Grafik (logMAR vaqt bo'yicha), oldingi testlar |
| 12 | Oila | Bir akkauntda bir nechta a'zo |
| 13 | Sozlamalar | Til, katta shrift, ovoz, ma'lumotni o'chirish |

---

## 11. Ma'lumotlar bazasi va API

### 11.1 Jadvallar (PostgreSQL)

```sql
create table users (
  id uuid primary key default gen_random_uuid(),
  telegram_id bigint unique not null,
  lang text default 'uz',
  created_at timestamptz default now(),
  consent_at timestamptz,
  large_font boolean default false
);

create table profiles (               -- oila a'zolari
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  display_name text,                  -- ixtiyoriy
  birth_year int,                     -- aniq sana emas
  uses_glasses boolean
);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references profiles(id) on delete cascade,
  started_at timestamptz default now(),
  finished_at timestamptz,
  distance_mm int, px_per_mm numeric,
  input_mode text,                    -- 'voice' | 'buttons' | 'mixed'
  overall text,                       -- 'green'|'yellow'|'red'|'emergency'
  app_version text
);

create table test_results (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references sessions(id) on delete cascade,
  test_code text,                     -- 'va','color','astig','amsler','near','survey'
  eye text,                           -- 'OD','OS','OU'
  payload jsonb not null,             -- xom natija (satrlar, javoblar)
  score jsonb,                        -- logMAR, decimal, snellen
  severity text
);

create table voice_trials (            -- sifatni kuzatish (ovoz saqlanmaydi)
  id uuid primary key default gen_random_uuid(),
  session_id uuid references sessions(id) on delete cascade,
  expected text, recognized text, confidence numeric,
  engine text, latency_ms int, fallback_used boolean, user_corrected boolean
);

create table audio_samples (           -- FAQAT alohida rozilik bilan
  id uuid primary key default gen_random_uuid(),
  speaker_hash text, label text, storage_path text,
  age_group text, gender text, region text, device text, noise text,
  consent_version text, created_at timestamptz default now()
);
```

RLS: foydalanuvchi faqat o'z qatorlarini ko'radi (`telegram_id` JWT orqali). Admin/hakamlar demo paneli uchun alohida rol.

### 11.2 API

| Metod | Yo'l | Vazifa |
|---|---|---|
| POST | `/api/auth/telegram` | `initData` tekshirib sessiya tokeni berish |
| GET/POST | `/api/profiles` | oila a'zolari |
| POST | `/api/sessions` | yangi test sessiyasi |
| POST | `/api/sessions/{id}/results` | test natijasini saqlash |
| POST | `/api/stt/command` | ovoz → buyruq |
| POST | `/api/sessions/{id}/finish` | umumiy natija + maslahatlar hisoblash |
| POST | `/api/report/{id}` | PDF yaratish va botga yuborish |
| GET | `/api/history/{profile_id}` | tarix |
| DELETE | `/api/me` | barcha ma'lumotni o'chirish |
| POST | `/api/collect/sample` | ma'lumot yig'ish (alohida rozilik) |

---

## 12. Bot (aiogram)

- `/start` — salom, "Testni boshlash" (WebApp tugmasi), til tanlash
- `/history` — oxirgi natijalar qisqacha
- `/remind` — eslatmalarni yoqish/o'chirish
- `/delete` — ma'lumotlarimni o'chirish
- `/help` — "Tashxis emas, skrining", aloqa
- Test tugagach: PDF + qisqa xulosa xabari
- **Eslatmalar** (scheduler, masalan APScheduler/cron): yashil → 12 oyga, sariq → 1-2 oyga, qizil → 1 haftadan keyin "Shifokorga bordingizmi?"
- Maktab/tashkilot rejimi (keyingi bosqich): havola orqali guruhga qo'shilish, admin panelida **anonim agregat statistika** (individual natija faqat o'zining ruxsati bilan)

---

## 13. Xavfsizlik, maxfiylik, huquqiy jihatlar

- **Rozilik:** ma'lumot yig'ishdan oldin aniq, tushunarli o'zbekcha matn. Ovoz modelni o'qitish uchun ishlatilishi **alohida** va ixtiyoriy rozilik.
- **Minimal ma'lumot:** tug'ilgan yil (sana emas), ism ixtiyoriy.
- **Ovoz yozuvlari:** STT uchun vaqtincha ishlatiladi va test tugagach o'chiriladi.
- **Shifrlash:** HTTPS, bazada shifrlangan saqlash, maxfiy kalitlar faqat env o'zgaruvchilarida (kodda yo'q).
- **Foydalanuvchi huquqi:** "Hamma ma'lumotimni o'chirish" tugmasi ishlaydi (`DELETE /api/me`).
- **Bolalar:** 18 yoshgacha ota-ona/vasiy roziligi.
- **Huquq:** O'zbekistonning shaxsga doir ma'lumotlar to'g'risidagi qonunchiligi sog'liq ma'lumotiga qo'shimcha talablar qo'yishi mumkin. Jamoa buni tekshirib, maxfiylik siyosatini yozsin va (mumkin bo'lsa) yurist bilan ko'rib chiqsin.
- **Tibbiy javobgarlik:** hamma joyda "tashxis emas"; tibbiy qurilma sifatida sertifikatsiya talab qilinmasligi uchun da'volar cheklangan bo'lsin (jamoa buni tekshirsin).
- **Suiiste'mol:** API'da rate limit, audio hajmi chegarasi (maks. 5 s / 300 KB), bot token himoyasi.

---

## 14. Test va sifat nazorati

| Tur | Nima tekshiriladi |
|---|---|
| Unit | O'lcham formulasi, logMAR hisobi, qoida dvigateli (chegaralar), lug'at moslashtirish |
| Integratsiya | initData tekshiruvi, STT endpoint, PDF generatsiya, bot yuborishi |
| Qurilma | Android (past/o'rta/yuqori), iPhone, Telegram Desktop; mikrofon ruxsati, `MediaRecorder` formatlari |
| Ovoz | 5.6 va 7.4 dagi baholash; shovqinli muhit; bola va qariya ovozi |
| Foydalanuvchi | 10+ kishi bilan haqiqiy sinov: nimani tushunmadi, qayerda to'xtab qoldi |
| **Klinik taqqoslash (iloji bo'lsa)** | Optometrist/oftalmolog bilan 10-20 kishida standart tekshiruv natijasi bilan ilova natijasini taqqoslash. Mos kelish foizini o'lchang va **halol** yozing |
| Maxfiylik | Ovoz fayllari o'chirilishi, RLS, `DELETE /api/me` |

**Qabul mezonlari (MVP):**
- [ ] Yangi foydalanuvchi 3 daqiqada (T1+T2) test o'tib, natija va PDF oladi
- [ ] Ovoz ishlamasa, tugmalar bilan to'liq tugaydi
- [ ] Kamida 2 xil telefonda (Android + iOS) ishlaydi (yoki cheklov hujjatlashtirilgan)
- [ ] Qoida dvigateli unit testlardan o'tgan
- [ ] PDF'da o'zbekcha belgilar (`o'`, `g'`, `sh`, `ch`) to'g'ri
- [ ] Hamma natijada "tashxis emas" ogohlantirishi bor
- [ ] Ovoz aniqligi o'lchangan va hujjatlashtirilgan (raqamlar to'qilmagan)

---

## 15. Bosqichlar va vazifalar (agent uchun ish tartibi)

### Faza 0 — Poydevor (0.5-1 kun)
- Monorepo: `/web` (React), `/api` (FastAPI), `/bot`, `/ml`, `/docs`
- BotFather: bot yaratish, Mini App URL bog'lash
- `initData` tekshiruvi, sessiya, baza sxemasi
- ✅ Telegram'da Mini App ochilib, foydalanuvchi tanilsin

### Faza 1 — MVP yadro (2-3 kun)
- Dizayn tizimi, kirish/rozilik/tayyorgarlik ekranlari
- Kalibrovka + o'lcham hisobi + unit test
- T1 (E testi) **tugmalar bilan** (ovozsiz) to'liq ishlasin
- Natija ekrani + qoida dvigateli + maslahat kartochkalari
- ✅ Tugmalar bilan to'liq test → natija

### Faza 2 — Ovoz (2-3 kun)
- Audio yozish, VAD, `/api/stt/command`
- Boshlang'ich STT: tayyor model (Whisper/MMS/API) + lug'atga moslash (5.3-5.4)
- Fallback mantiqi (5.2 daraxti)
- Ovozli ko'rsatmalar (TTS audio fayllar) joylash
- ✅ T1 ovoz bilan ishlaydi; muvaffaqiyatsiz bo'lsa tugmalarga o'tadi

### Faza 3 — PDF va bot (1-2 kun)
- PDF generatsiya, botga yuborish, tarix, eslatmalar
- ✅ Test oxirida PDF chatga keladi

### Faza 4 — Qolgan testlar (2 kun)
- T2 rang (generatsiya), T3, T4, T5, T6 anketa, favqulodda ekran
- ✅ To'liq rejim ishlaydi

### Faza 5 — Model o'qitish (parallel, jamoa bilan, 3-5 kun)
- `/collect` sahifasi, ma'lumot yig'ish kampaniyasi (do'stlar, oila, talabalar, hamkasblar)
- P0 keyword-classifier o'qitish, ONNX eksport, brauzerga integratsiya
- Aniqlikni solishtirish: tayyor model vs o'zimiz o'qitgan
- P1 Whisper LoRA (vaqt bo'lsa)
- ✅ Hisobotda aniq raqamlar: accuracy, konfuziya matritsasi

### Faza 6 — Sayqal va topshirish (1-2 kun)
- UX sinovi, xatolarni tuzatish, animatsiyalar
- Demo rejim (hakamlar uchun: bir tugma bilan namunaviy sessiya, QR kod)
- Video, kanvas, MVP pasporti, intervyu jurnali (17-bo'lim)

**Vaqt kam bo'lsa (kesish tartibi):** T4/T5/T6 → Harf rejimi → Whisper LoRA → Oila rejimi → Maktab paneli. **Hech qachon kesmang:** T1 (ovoz + tugma), T2 rang, natija + maslahat, PDF, "tashxis emas" ogohlantirishi.

---

## 16. Deploy va muhit o'zgaruvchilari

```
TELEGRAM_BOT_TOKEN=
WEBAPP_URL=https://...
DATABASE_URL=
SUPABASE_URL= / SUPABASE_SERVICE_KEY=
STT_ENGINE=kw-onnx|whisper-ft|api
STT_API_KEY=            # tashqi provayder bo'lsa
JWT_SECRET=
ALLOWED_ORIGINS=
```

- Frontend: Vercel/Netlify/Cloudflare Pages (HTTPS avtomatik)
- Backend: Render/Railway/VPS (Docker). STT worker uchun CPU yetarli bo'lishi mumkin (faster-whisper int8), tezlikni o'lchang
- Bot: webhook rejimi (`/webhook/{secret}`)
- Monitoring: xatolar uchun Sentry (shaxsiy ma'lumotsiz), asosiy metrikalar (ovoz aniqligi, fallback foizi)
- `README.md`: ishga tushirish, env, modelni almashtirish, test buyruqlari

---

## 17. Topshirish uchun hujjatlar (agent ham yordam bersin, lekin intervyularni jamoa HAQIQATAN o'tkazadi)

> ⚠️ **Soxta intervyu va plagiat = diskvalifikatsiya.** Agent intervyu to'qib chiqarmasin. Faqat shablon va tahlilga yordam bersin.

### 17.1 Intervyu jurnali (kamida 3 ta haqiqiy, ideal 6+)

Kim bilan: ko'z shifokori/optometrist (eng muhimi), 40+ yoshli odam, ofis xodimi/talaba (ekran ko'p), ota-ona, haydovchi, maktab hamshirasi.

| № | Sana | Kim (ism, lavozim/rol) | Aloqa usuli | Asosiy topilma | Iqtibos | Bu g'oyani qanday o'zgartirdi |
|---|---|---|---|---|---|---|

Savollar (tinglang, taklif qilmang):
1. Ko'zingizni oxirgi marta qachon tekshirgansiz? Nima uchun/nima uchun emas?
2. Ko'rish muammosini qanday bildingiz? Qancha vaqt o'tgach?
3. Shifokorga borishga nima to'sqinlik qiladi (masofa, pul, vaqt, bilmaslik)?
4. Telefon orqali o'zingizni tekshira olsangiz, ishonarmidingiz? Nima sababdan ishonmasligingiz mumkin?
5. Ovoz bilan javob berish qulaymi? Ovozingiz qayerda xijolat qildiradi?
6. (Shifokorga) Qaysi testlarni telefonda skrining sifatida qilish mantiqli, qaysilari xavfli? Maslahat matnlarida nimani o'zgartirish kerak? Qaysi chegaralar mos?

### 17.2 Kanvas

- **Muammo:** ko'rish muammosi kech aniqlanadi; shifokorga borish qiyin; o'zini tekshirishning oddiy, ishonchli yo'li yo'q (+ intervyudan raqam/iqtibos)
- **Auditoriya:** birinchi: 18-45 yosh ekran ko'p ishlatadiganlar va ota-onalar; ikkinchi: 40+; keyin maktab/tashkilot
- **Yechim:** Telegram'da ovozli skrining → rangli natija → shaxsiy maslahat → PDF → shifokorga yo'naltirish → eslatma
- **Biznes-model:** bepul bazaviy; B2B/B2G (maktab, korxona, tuman sog'liqni saqlash bo'limi uchun agregat statistika); optika/klinikalar bilan hamkorlik (bemor yo'naltirish, shaffof va axloqiy); grantlar
- **Asosiy xavf:** ilova aniqligi shifokor tekshiruvidan past; noto'g'ri tinch qilish ("yashil") yoki ortiqcha vahima; ovoz aniqligi; ma'lumot maxfiyligi. Choralar: konservativ chegaralar, "tashxis emas", shifokor tekshiruvi, tugma zaxirasi, minimal ma'lumot

### 17.3 MVP pasporti
- **Nima qiladi:** (4-bo'lim testlari qisqacha)
- **Qanday ishlaydi:** (2-bo'lim oqimi)
- **AI vositalari — faqat HAQIQATAN ishlatilganlarini yozing:** STT/keyword model (o'zingiz o'qitgan, nomi/aniqligi), TTS (qaysi vosita), kod yozishda AI agent yordami, matn tarjimasi/tahririda AI yordami, (agar qilingan bo'lsa) MediaPipe va hokazo.

### 17.4 3 daqiqalik video (hamma kadrda)

| Vaqt | Mazmun |
|---|---|
| 0:00-0:20 | Jamoa tanishuvi (hamma kadrda) |
| 0:20-1:00 | Muammo + intervyudan haqiqiy raqam/iqtibos |
| 1:00-1:20 | Yechim g'oyasi |
| 1:20-2:20 | **Jonli demo:** telefon 1 m da, ovoz bilan "chap, tepa..." → natija → PDF |
| 2:20-2:45 | Biznes-model va ta'sir |
| 2:45-3:00 | Xavflar, o'z-o'zini tahlil, yakun |

### 17.5 Tanqidiy o'z-o'zini tahlil (10 ball)
Halol yozing: ovoz aniqligi (raqam bilan), ekran kalibrovkasi xatosi, o'z rang plastinalarimiz klinik tasdiqlanmagani, 1 m masofa o'lchash noaniqligi, iOS cheklovlari, shifokor bilan taqqoslash natijasi, nimani intervyudan keyin o'zgartirdik.

### 17.6 Topshirish
Hamma fayl «Havolaga ega har kim» ruxsati bilan (inkognito oynada tekshirish), muddatdan oldin topshirish.

---

## 18. Xavflar jadvali

| Xavf | Ehtimol | Ta'sir | Chora |
|---|---|---|---|
| O'zbekcha ovoz aniqligi past | Yuqori | Yuqori | Yopiq lug'at, o'z klassifikatorimiz, tugma zaxirasi |
| iOS'da mikrofon/Web Speech ishlamasligi | O'rta | Yuqori | `MediaRecorder` + server, tugmalar |
| Ekran o'lchami xato (kalibrovka) | O'rta | Yuqori | Karta kalibrovkasi, validatsiya, "taxminiy" belgisi |
| Noto'g'ri "yashil" natija | O'rta | Yuqori | Konservativ chegaralar, doim "tashxis emas", yillik ko'rik tavsiyasi |
| Ma'lumot yig'ishda rozilik muammosi | Past | Yuqori | Aniq rozilik, anonimlashtirish |
| Vaqt yetmasligi | Yuqori | O'rta | 15-bo'limdagi kesish tartibi |
| Rang plastinalari noaniq | O'rta | O'rta | "Skrining/ma'lumot" darajasi, klinik testni tavsiya qilish |

---

## 19. Agentga birinchi buyruq (nusxalab bering)

> Siz ushbu hujjatda (`KOZIM_MiniApp_Spec.md`) tasvirlangan "KO'ZIM" Telegram Mini App'ni quruvchi senior full-stack muhandissiz. Hujjatni to'liq o'qing. 0-bo'limdagi qoidalarga qat'iy rioya qiling (tashxis emas, dori tavsiya qilinmaydi, raqamlar to'qilmaydi, mualliflik huquqi). 15-bo'limdagi fazalar bo'yicha ketma-ket ishlang: har faza oxirida qabul mezonlarini tekshiring va nima ishlayotgani/ishlamayotganini ochiq yozing. Avval Faza 0 va Faza 1 ni bajaring (tugmalar bilan ishlaydigan to'liq test), keyin menga ko'rsating, so'ng ovoz (Faza 2) ga o'ting. Noaniq joyda taxmin qilib davom etmang, qisqa savol bering. Hamma foydalanuvchiga ko'rinadigan matnlar o'zbek tilida (lotin), `advice.json` va tibbiy chegaralar "shifokor tasdiqlashi kerak" deb belgilansin.

---

*Hujjat versiyasi: 1.0. Tibbiy chegaralar, maslahat matnlari va model aniqligi shifokor va haqiqiy o'lchovlar bilan tasdiqlanishi shart.*
