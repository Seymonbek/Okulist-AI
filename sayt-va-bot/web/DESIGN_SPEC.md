# Okulist AI — "Qanday ishlaydi" Dizayn Spetsifikatsiyasi (`DESIGN_SPEC.md`)

**Dizayn manbasi:** 6 ta desktop PNG maket (2026-11-29; Git tarixida `OKULIST_AI_QANDAY_ISHLAYDI_DESIGN_2026-11-29/`).

---

## 1. Rasmlar inventarizatsiyasi

| Tartib | Fayl | Qurilma | Sahifadagi bo‘lim |
| --- | --- | --- | --- |
| 01 | `01_bosh_jarayon.png` | Desktop (1440px) | Header, Hero (`Ko‘z tekshiruvi qanday ishlaydi?`), 4 bosqichli qator, `Saytda / Qurilmada` tanlovi |
| 02 | `02_saytda_testlar.png` | Desktop (1440px) | `Saytda testlardan qanday o‘tiladi?` — 3 ustunli karta (`Tayyorlaning`, `Harf testi`, `Rang testi`) + eslatma |
| 03 | `03_qurilmada_qr_bot.png` | Desktop (1440px) | `Qurilmada tekshiruv qanday ishlaydi?` — 4 ustunli oqim (`Ism kiriting` → `Testlardan o‘ting` → `Natija + QR` → `Bot va PDF`) + QR eslatmasi |
| 04 | `04_natijadan_keyin.png` | Desktop (1440px) | `Natijadan keyin nima qilasiz?` — 4 ustunli karta (`Profil va PDF`, `AI yordamchi`, `Okulist bilan aloqa`, `Ko‘zga dam`) + maxfiylik qatori |
| 05 | `05_shifokor_uchun.png` | Desktop (1440px) | `Shifokor uchun qanday ishlaydi?` — chapda 3 qadam, o‘ngda `Bemorlar / Xabarlar` paneli + rozilik eslatmasi |
| 06 | `06_savollar_va_cta.png` | Desktop (1440px) | `Ko‘p beriladigan savollar` (5 ta akkordeon), yakuniy CTA banneri, Footer |

> **Mobil moslashtirish:** Dizayn papkasida faqat desktop rasmlar bor. Mobil (`360px–767px`) uchun `README.md` ko‘rsatmasiga muvofiq barcha gridlar 1 ustunga tushadi, header menyusi hamburger tugmaga yig‘iladi, touch tugmalar kamida `44px` balandlikda bo‘ladi.

---

## 2. Dizayn tokenlari

### Ranglar
- `--how-bg`: `#F4FAF9` (och yalpiz-oq fon, yuqori o‘ng va pastki chapda yumshoq `#DFF3EF` radial/yoy nur bilan)
- `--how-surface`: `#FFFFFF` (asosiy karta va oyna foni)
- `--how-soft`: `#E7F6F3` (ikonka kvadratlari, aktiv pill foni, eslatma qatorlari)
- `--how-soft-strong`: `#D8F0EB` (ochiq FAQ savol foni, yakuniy CTA banner foni)
- `--how-primary`: `#0B7A6E` (asosiy CTA tugma, aktiv tab, ko‘k-yashil aksent sarlavha)
- `--how-primary-hover`: `#08655B`
- `--how-ink`: `#0F2430` (asosiy sarlavha va matnlar)
- `--how-muted`: `#4E646E` (izoh va ikkilamchi matnlar)
- `--how-border`: `#DDEAE7` (kartalar va tugmalar chegarasi, 1px)
- `--how-shadow`: `0 12px 32px -14px rgba(15, 36, 48, 0.08)`

### Tipografiya
- **Asosiy shrift:** `'Plus Jakarta Sans', 'Manrope', 'Inter', system-ui, sans-serif` (`font-display: swap`)
- **Hero H1:** `48px–54px` (`clamp(2rem, 4vw, 3.25rem)`), `font-weight: 800`, `line-height: 1.12`, `letter-spacing: -0.03em`
- **Bo‘lim H2:** `34px–40px` (`clamp(1.75rem, 3vw, 2.5rem)`), `font-weight: 800`
- **Karta sarlavhasi H3:** `18px–20px`, `font-weight: 800`
- **Oddiy matn:** `16px`, `line-height: 1.55`

### Radius va masofalar
- Karta radiusi: `22px` (`--how-radius-lg`)
- Kichik ichki karta / tugma radiusi: `14px` (`--how-radius-md`)
- Pill (Saytda/Qurilmada, eslatmalar): `999px`
- Konteyner kengligi: `min(100% - 32px, 1200px)`

---

## 3. Bo‘limlar va AYNAN matnlar (harfma-harf)

### Global Header
- Logo: `Okulist AI` (ko‘z ikonka + matn)
- Menyu: `Bosh sahifa`, `Qanday ishlaydi` (aktiv, tagida `#0B7A6E` chiziq), `Imkoniyatlar`, `Shifokorlar`
- Tugmalar: `Kirish`, `Ro‘yxatdan o‘tish`

### 1-bo‘lim (`01_bosh_jarayon.png`)
- **H1:** `Ko‘z tekshiruvi qanday ishlaydi?` (`qanday ishlaydi?` `#0B7A6E` rangda)
- **Izoh:** `Hisob yarating, harf va rang testlarini bajaring, natijani profilingizda saqlang.`
- **CTA:** `Boshlash`
- **Mockup oyna:** `Ko‘z tekshiruvi jarayoni` / `Oddiy va qulay 3 bosqichda tekshiruvdan o‘ting.` / `1 Profil yarating` → `2 Testlardan o‘ting` → `3 Natijani saqlang` / `Harf testi` (`A`), `Rang testi`
- **4 qadamli qator:**
  1. `1. Profil yarating` — `Hisob oching va asosiy ma’lumotlaringizni kiriting.`
  2. `2. Testlardan o‘ting` — `Harf va rang testlarini oson va qulay tarzda bajaring.`
  3. `3. Natijani oling` — `Test natijangizni profilingizda saqlang va istalgan paytda ko‘rib chiqing.`
  4. `4. Okulistga murojaat qiling` — `Natijangizni okulist bilan ulashing va kerak bo‘lsa, maslahat oling.`
- **Tanlash tugmalari:** `Saytda` | `Qurilmada`

### 2-bo‘lim (`02_saytda_testlar.png`)
- **Sarlavha:** `Saytda testlardan qanday o‘tiladi?`
- **Izoh:** `Qulay joyga o‘tiring, ko‘rsatmalarga amal qiling va javob bering.`
- **1-karta:** `1` `Tayyorlaning` + kompyuter/foydalanuvchi SVG illyustratsiyasi + `Yorug‘likni tekshiring`, `Ekran ko‘rsatgan masofani saqlang`, `Ko‘zoynak holatini belgilang`
- **2-karta:** `2` `Harf testi` + `E` optotipi + mikrofon ikonkasi + `Harfni ovoz bilan ayting`
- **3-karta:** `3` `Rang testi` + `8` rangli plastinka SVG + `Ko‘rgan raqamingizni bosing` + `8`, `3`, `6`, `Ko‘rmadim`
- **Ostki izoh:** `Testlar dastlabki skrining uchun; tashxisni okulist tasdiqlaydi.`

### 3-bo‘lim (`03_qurilmada_qr_bot.png`)
- **Sarlavha:** `Qurilmada tekshiruv qanday ishlaydi?`
- **Izoh:** `Ismingizni kiriting, testlarni bajaring, xulosani qurilmada ko‘ring va QR orqali telefoningizga oling.`
- **4 karta:**
  1. `1` `Ism kiriting` — Kiosk maketi (`Ismingizni kiriting`, `Ism`, `Davom etish`)
  2. `2` `Testlardan o‘ting` — `Harf testi` (`Ovoz orqali javob bering`), `Rang testi` (`Raqamni ekranda bosing`)
  3. `3` `Natija + QR` — Kiosk ekrani (`Tekshiruv natijasi`, `Dastlabki xulosa`, `Okulist ko‘rigi tavsiya etiladi`, `Natijani telefoningizga oling`, QR kodi)
  4. `4` `Bot va PDF` — Smartfon Telegram (`Okulist AI bot`, `Natija saqlandi. Xulosa faylini (PDF) yuklab olishingiz mumkin.`, `Okulist_AI_xulosa.pdf`)
- **Ostki izoh:** `QR ichida shaxsiy ma’lumot emas, bir martalik kod bo‘ladi.`

### 4-bo‘lim (`04_natijadan_keyin.png`)
- **Sarlavha:** `Natijadan keyin nima qilasiz?`
- **Izoh:** `Xulosani saqlang, tushunib oling va kerak bo‘lsa okulistga murojaat qiling.`
- **4 karta:**
  1. `Profil va PDF` — `Skrining natijalaringizni profilingizda saqlang va PDF ko‘rinishida yuklab oling.` (`Natijalar tarixi`, `PDF yuklab olish`)
  2. `AI yordamchi` — `Skrining natijangizni oddiy tilda tushuntiradi va savol-javobda yordam beradi.` (`Natijam nimani anglatadi?`, `Tashxis qo‘ymaydi`)
  3. `Okulist bilan aloqa` — `Natija bo‘yicha savol bering va qulay vaqtda qabulga yoziling.` (`Hududingizdagi okulist`, `Qabulga yozilish`, `Xabar yuborish`)
  4. `Ko‘zga dam` — `Ko‘z charchog‘ini kamaytirish uchun qisqa tanaffus taymeri va oddiy mashqlar.` (`Qisqa tanaffus vaqti`, `Oddiy mashqlar`: `Yumish-ochish`, `Yon tomonlarga qarash`, `Aylantirish`)
- **Ostki izoh:** `Natijalar profilingizda saqlanadi; ulashish sizning roziligingiz bilan.`

### 5-bo‘lim (`05_shifokor_uchun.png`)
- **Sarlavha:** `Shifokor uchun qanday ishlaydi?`
- **3 qadam:**
  1. `1. Hududni biriktirish` — `Mahalla yoki tuman bo‘yicha xizmat hududi tanlanadi.`
  2. `2. Natijani ko‘rish` — `Faqat bemor rozilik bergan natijalar ko‘rsatiladi.`
  3. `3. Aloqa va yo‘naltirish` — `Xabarga javob bering va kerak bo‘lsa ko‘rikka chaqiring.`
- **O‘ng panel maketi:** `Bemorlar`, `Hudud`, `Xabarlar`
- **Ostki izoh:** `Bemor roziligisiz natija shifokorga ochilmaydi.` *(README eslatmasi: rejalashtirilgan panel maketi sifatida ko‘rsatiladi)*

### 6-bo‘lim (`06_savollar_va_cta.png`)
- **Sarlavha:** `Ko‘p beriladigan savollar`
- **5 savol:** `Test tashxis qo‘yadimi?` (ochiq), `Natijani qayerdan olaman?`, `Qurilmadagi QR qanday ishlaydi?`, `Natijamni kim ko‘ra oladi?`, `Okulistga qanday yozaman?`
- **Yakuniy CTA:** `Ko‘rish salomatligini kuzatishni boshlang` — `Profil yarating va test jarayonini boshlang.` + `Ro‘yxatdan o‘tish` + `Shifokor bilan bog‘lanish`
- **Footer:** `Okulist AI` | `Maxfiylik`, `Yordam`, `Aloqa` (Mansur Durdimatov: `+998-95-105-39-09`, `durdimatovm3909@gmail.com`, `@durdimatov_mansur`)
