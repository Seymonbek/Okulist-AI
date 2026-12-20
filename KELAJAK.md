# Okulist AI · Kelajak rejasi

**Maqsad: O‘zbekistonda har bir odam ko‘rishini navbatsiz va arzon tekshira olsin. Muammosi bor odam esa okulistga vaqtida yetib borsin.**

Bu hujjatda nima qurilgani, keyin nima qilinishi, qanday tartibda va har bosqich qanday o‘lchanishi yozilgan. Narx, ulush va maqsadli raqamlar hozircha **gipoteza**, ular pilotda tekshiriladi. Haqiqiy natija sifatida faqat o‘lchab bo‘lingan raqamlar beriladi.

---

## Mundarija

1. [Hozir qayerdamiz](#hozir-qayerdamiz)
2. [Yo‘l xaritasi](#yol-xaritasi)
3. [1-bosqich · Pilot](#1-bosqich--pilot-03-oy)
4. [2-bosqich · Qurilma 2.0](#2-bosqich--qurilma-20-36-oy)
5. [3-bosqich · OneID, DMED va davlat tizimlari](#3-bosqich--oneid-dmed-va-davlat-tizimlari-612-oy)
   - [Okulistga yo‘naltirishni avtomatlashtirish](#okulistga-yonaltirishni-avtomatlashtirish)
6. [4-bosqich · Kengayish](#4-bosqich--kengayish-12-oydan-keyin)
7. [Texnik reja](#texnik-reja)
8. [Biznes model](#biznes-model)
9. [Xavflar va ularga javob](#xavflar-va-ularga-javob)
10. [Hozir nima qilmaymiz](#hozir-nima-qilmaymiz)

---

## Hozir qayerdamiz

### ✅ Tayyor va ishlab turibdi

| Yo‘nalish | Holat |
| --- | --- |
| **Sayt va Telegram Mini App** | 6 ta test, ko‘z surati tahlili, PDF, eslatma, okulist bilan chat |
| **Qurilma (iPad)** | Harf, halqa (ovoz), halqa (qo‘l ishorasi), rang testi, ko‘z skaneri, QR → Telegram PDF |
| **Ovozdan harfni tanish** | 58,5% → **90,5%** (306 ta sintetik ovoz), sozlashda ishlatilmagan 402 ta yangi ovozda 76,4% |
| **Haqiqiy ovozlar** | Jamoa va ishtirokchilarning **241 ta** ovozli javobi qurilma va saytda qayd etilgan (29-noyabr – 16-dekabr) |
| **Raspberry Pi stendi** | Qurilma dasturi Pi’da ishlashga tayyor: kiosk rejimi, kamera va mikrofon ruxsati, avtomatik ishga tushish — [`qurilma/raspberry/`](qurilma/raspberry/) |
| **Sifat** | 628 ta avtomatik test (API 210, sayt 206, qurilma 212) |
| **Infratuzilma** | Ikki server, avtomatik deploy, xatoda orqaga qaytarish, kunlik zaxira |
| **Foydalanuvchilar bilan ishlash** | Suhbatlar: Urganch (7 kishi, jurnal) va Toshkent (15-dekabr, 10 kishi, qurilmada sinov) |

### 🔜 Keyingi asosiy qadamlar

| Yo‘nalish | Nima qilinadi |
| --- | --- |
| **083 ma’lumotnoma** | Ko‘rish tekshiruvi qismi navbatsiz, natija shifokorga DMED orqali boradi ([3-bosqich](#3-bosqich--oneid-dmed-va-davlat-tizimlari-612-oy)) |
| **OneID** | Saytga va qurilmaga OneID orqali kirish, natija aniq shaxsga bog‘lanadi |
| **DMED** | Skrining natijasi elektron tibbiy kartaga to‘g‘ridan-to‘g‘ri tushadi |
| **Okulistga avtomatik yo‘naltirish** | Xarita → qabulga yozilish → PDF okulistga → bot kuzatadi ([batafsil](#okulistga-yonaltirishni-avtomatlashtirish)) |

Shular bilan birga pilotda: okulist tekshiruvi bilan klinik solishtirish (30–50 kishi), Pi stendini apparatda sinash, Click/Payme to‘lovi va hamkor bilan shartnoma.

**Suhbatlarda eshitganlarimiz va ularga javobimiz:**

| Odamlar aytdi | Reja |
| --- | --- |
| «Vaqtim yo‘q, navbatda turolmayman» | Qurilma navbat bo‘lgan joyga qo‘yiladi: dorixona, poliklinika |
| «Dorixonaga, klinikaga qo‘ying» | Pilot dorixonada o‘tadi |
| «Okulist fikri kerak» | Natijadan keyin okulistga yo‘llanma va chat. Keyingi qadam: [okulistga avtomatik yo‘naltirish](#okulistga-yonaltirishni-avtomatlashtirish) |
| «Stend bo‘yimga to‘g‘ri kelmaydi» | Balandligi o‘zgaradigan stend ([2-bosqich](#2-bosqich--qurilma-20-36-oy)) |
| «Shovqinda mikrofon eshitmaydi» | Yo‘naltirilgan mikrofon. Qo‘l ishorasi rejimi allaqachon bor |
| «Nogironlar uchun ham qulay bo‘lsin» | Nogironlar aravachasidagi odam uchun pastroq ekran, ovozli yo‘riqnoma, xodim yordami rejimi |
| «083 ma’lumotnoma uchun ham navbat» | Ko‘rish tekshiruvi qismini qurilmada bajarish ([3-bosqich](#3-bosqich--oneid-dmed-va-davlat-tizimlari-612-oy)) |

---

## Yo‘l xaritasi

```mermaid
timeline
  title Okulist AI · 2027
  0–3 oy : Pilot dorixonada (Urganch) : Okulist bilan solishtirish (30–50 kishi) : Haqiqiy ovozlarda aniqlik
  3–6 oy : Qurilma 2.0 — Raspberry Pi stendi : Bo‘yga moslashadigan stend, kamera, mikrofon : Xaritada eng yaqin okulist : Click/Payme
  6–12 oy : OneID orqali kirish : DMED — natija elektron tibbiy kartaga : my.gov.uz va 083 ma’lumotnoma : Okulistga avtomatik yo‘naltirish : Sertifikat
  12+ oy : Viloyatlar bo‘yicha qurilmalar : Maktab va korxona skriningi (B2B, B2G) : Bo‘y, vazn va boshqa o‘lchovlar
```

---

## 1-bosqich · Pilot (0–3 oy)

**Joy:** Urganch, dorixona. Suhbatlarda dorixona to‘g‘risida aytilgan: kuniga 500–600 kishi keladi.
**Shart:** talabalar uchun bepul, boshqalar uchun 10 000 so‘m. Narx gipoteza, pilotda tekshiriladi.

| Vazifa | Natija | Qanday o‘lchanadi |
| --- | --- | --- |
| Dorixona bilan niyat xati | Imzolangan xat | [Shablon](sayt-va-bot/docs/final/2_NIYAT_XATI_SHABLONI.md) |
| Qurilmani o‘rnatish va kalibrlash (iPad uchun **5,20 px/mm**) | Ishlayotgan qurilma | [`IPAD_TEST.md`](qurilma/docs/IPAD_TEST.md) bo‘yicha tekshiruv |
| **Klinik solishtirish:** 30–50 kishini qurilmada va okulistda tekshirish | Sezgirlik va o‘ziga xoslik (sensitivity / specificity) | [Validatsiya protokoli](sayt-va-bot/docs/final/1_VALIDATSIYA_PROTOKOLI.md) + [CSV shablon](sayt-va-bot/docs/final/validatsiya_shablon.csv) |
| Haqiqiy ovozlarda harf tanish | Shovqinli joyda % | Saytdagi «Aniqlikni o‘lchash» bo‘limi |
| Odam yo‘llanmadan keyin okulistga bordimi | Borganlar ulushi | Botdagi eslatmaga javob va hamkor tasdig‘i (`/confirm`) |

**Pilot muvaffaqiyatli hisoblanadi, agar** (maqsad, hali erishilmagan):
- qurilma qizil natija berganlarning ko‘pchiligida okulist ham muammo topsa;
- odamlar testni xodimsiz oxiriga yetkaza olsa;
- dorixona pilotni davom ettirishga rozi bo‘lsa.

**Pilotning hisob-kitobi** (gipoteza, 1 qurilma, oyiga 26 ish kuni, test 10 000 so‘m, 20% joy egasiga):

| Kuniga test | Sof foyda / oy | Qurilma (≈5,96 mln so‘m) o‘zini oqlaydi |
| --- | --- | --- |
| 5 | ~0,77 mln so‘m | ~7,7 oy |
| 10 | ~1,77 mln so‘m | ~3,4 oy |
| 40 | ~7,78 mln so‘m | ~1 oy |

Server xarajatini kuniga 1–2 test qoplaydi.

---

## 2-bosqich · Qurilma 2.0 (3–6 oy)

| Yo‘nalish | Nima qilinadi | Holat |
| --- | --- | --- |
| **Raspberry Pi stendi** | iPad o‘rniga Raspberry Pi 5, katta monitor, USB kamera va mikrofon. Arzonroq, ekran kattaroq, qismlari almashtiriladi | O‘rnatish skriptlari tayyor: [`qurilma/raspberry/`](qurilma/raspberry/). Apparatda sinov kerak |
| **Bo‘yga moslashadigan stend** | Ekran va kamera balandligi o‘zgaradi. Bola, katta odam va aravachadagi odam uchun | Loyiha |
| **Mikrofon** | Yo‘naltirilgan mikrofon va shovqinni filtrlash | Loyiha |
| **Avtomatik kalibrlash** | Monitor modeli bo‘yicha px/mm o‘zi aniqlanadi, karta bilan qo‘lda sozlash kerak bo‘lmaydi | G‘oya |
| **Oflayn rejim** | Internet uzilsa, test davom etadi, natija keyin yuboriladi | G‘oya |
| **Masofadan boshqarish** | Qurilmalar holati, xatolar va versiyasi admin panelda | Qisman bor (admin panelda qurilmalar ro‘yxati) |

Shu bosqichda saytga ham:
- **xaritada eng yaqin okulist** qo‘shiladi;
- **Click / Payme** orqali to‘lov qo‘shiladi (saytda, Telegram ichida emas).

---

## 3-bosqich · OneID, DMED va davlat tizimlari (6–12 oy)

| Integratsiya | Odamga foydasi | Shart |
| --- | --- | --- |
| **OneID** (yagona identifikatsiya tizimi) | Saytga va qurilmaga OneID orqali kirish. Natija aniq shaxsga bog‘lanadi, telefon raqami va SMS kod kerak bo‘lmaydi | OneID’ga ulanish uchun ariza va texnik kelishuv |
| **DMED** (elektron tibbiy karta) | Ko‘rish tekshiruvi natijasi odamning elektron tibbiy kartasiga **to‘g‘ridan-to‘g‘ri** tushadi. Oilaviy shifokor va okulist uni qog‘ozsiz ko‘radi | Sog‘liqni saqlash vazirligi ruxsati, odamning roziligi, ma’lumot almashish standarti |
| **my.gov.uz** | Natija shaxsiy kabinetda saqlanadi, qog‘oz kerak emas | Davlat xizmatlari bilan kelishuv, API ruxsati |
| **083 ma’lumotnoma** (haydovchilar tibbiy ko‘rigi) | Ma’lumotnomaning ko‘rish tekshiruvi qismi navbatsiz bajariladi, natija DMED orqali shifokorga boradi | Sog‘liqni saqlash vazirligi ruxsati. Yakuniy xulosani shifokor beradi |
| **Tibbiy sertifikat** | Klinika va davlat muassasalari qurilmani rasman ishlata oladi | Klinik solishtirish natijalari (1-bosqich) |

> Qurilma 083 ma’lumotnomani **bermaydi** va tashxis qo‘ymaydi. DMED’ga «skrining natijasi» sifatida yoziladi, xulosa va qaror shifokorda qoladi.

### Okulistga yo‘naltirishni avtomatlashtirish

Hozir natijadan keyin odam okulistni o‘zi qidiradi. Maqsad — natija chiqishi bilan okulistgacha bo‘lgan yo‘l o‘zi qurilsin:

```mermaid
flowchart LR
  A[Natija:<br/>sariq yoki qizil] --> B[Eng yaqin okulist<br/>xaritada]
  B --> C[Qabulga yozilish<br/>bir tugma bilan]
  C --> D[Okulistga PDF va<br/>natija — rozilik bilan]
  D --> E[DMED’ga yozuv]
  E --> F[Bot eslatadi va<br/>borgan-bormaganini so‘raydi]
```

| Qadam | Hozir bor | Qo‘shiladi |
| --- | --- | --- |
| Natijaga qarab muddat | Natija rangiga qarab tavsiya va bot eslatmasi: shoshilinch — 1 kun, qizil — 7 kun, sariq — 45 kun | — |
| Okulistni topish | Hudud bo‘yicha tasdiqlangan okulistlar ro‘yxati va chat | Xaritada eng yaqin okulist, ish vaqti va narxi |
| Qabulga yozilish | Yo‘q | Klinika bilan kelishilgan bo‘sh vaqtga bir tugma bilan yozilish |
| Natijani okulistga yuborish | Rozilik bilan okulist natijani saytda ko‘radi | PDF va natija qabuldan oldin okulistga avtomatik boradi, DMED orqali ham |
| Borganini tekshirish | Bot eslatadi, hamkor `/confirm` bilan tasdiqlaydi | Okulist xulosasi tizimga qaytadi, keyingi tekshiruv muddati o‘zi belgilanadi |

**O‘lchanadigan natija:** yo‘llanma olganlarning qanchasi haqiqatan okulistga bordi. Bu loyihaning asosiy ko‘rsatkichi.

---

## 4-bosqich · Kengayish (12 oydan keyin)

- **Joylar:** viloyatlardagi dorixonalar, poliklinikalar, savdo markazlari, universitetlar.
- **B2B:** korxona, bank va optika qurilmani xodimlari va mijozlari uchun oladi. Admin panelda tashkilot statistikasi va CSV eksport allaqachon bor.
- **B2G:** maktab va poliklinikalarda ommaviy skrining.
- **Umumiy salomatlik stendi:** ko‘rish testiga qo‘shimcha ravishda bo‘y (kamera orqali), vazn (tarozi) va boshqa oddiy o‘lchovlar. Oxirida bitta umumiy natija chiqadi.
- **Tillar:** hozir o‘zbek (lotin, kirill) va rus tillari bor. Keyin qoraqalpoq va ingliz tillari.

---

## Texnik reja

| Hozir | Keyin | Qachon kerak bo‘ladi |
| --- | --- | --- |
| SQLite, bitta server (`t3.micro`) | PostgreSQL. [`docker-compose.yml`](sayt-va-bot/docker-compose.yml) tayyor | Bir nechta qurilma bir vaqtda ishlaganda |
| Rate limit xotirada | Redis | API bir nechta jarayonda ishlaganda |
| Server Sidney’da (AWS `ap-southeast-2`) | O‘zbekistonga yaqinroq hudud yoki mahalliy hosting | Tezlik va qonun talabi (shaxsiy ma’lumot mamlakatda saqlanishi) |
| faster-whisper `base` | O‘zbekcha harflarga moslab o‘qitilgan model | Haqiqiy ovozlar to‘plangandan keyin |
| Gemini (tashqi AI) | Ko‘z surati uchun o‘zimizning model (haqiqiy, belgilangan suratlarda) | Okulist belgilagan suratlar yetarli bo‘lganda |
| Qo‘lda kalibrlash | Avtomatik kalibrlash | Qurilma 2.0 |

Har bir o‘zgarish hozirgidek avtomatik testlar va `deploy.sh` orqali o‘tadi: testlar o‘tmasa, serverga yuklanmaydi.

---

## Biznes model

| Kim to‘laydi | Nima uchun | Narx (gipoteza) |
| --- | --- | --- |
| **Odam (B2C)** | Qurilmada test, PDF, yo‘llanma | 10 000 so‘m / test |
| **Korxona, bank, optika (B2B)** | Xodim va mijozlar uchun o‘z qurilmasi | 8,5 mln so‘m + 1,2 mln so‘m / yil obuna |
| **Okulist, klinika** | Yo‘llanma bilan kelgan bemor | Qabul narxining 10% (~15 ming so‘m) |
| **Dorixona, savdo markazi** | Qurilmaga joy beradi | Tushumning 20% **ularga** to‘lanadi |
| **Davlat (B2G)** | Maktab va poliklinika skriningi | Kelishuv bo‘yicha |

**Sayt va Telegram bot odamlar uchun bepul qoladi.** Ular odamlarni qurilmaga va okulistga olib keladi.

**Pilot byudjeti (1 yil, gipoteza):** 35 mln so‘m.

| Xarajat | Summa |
| --- | --- |
| 3 ta qurilma × 6 mln | 18 mln |
| Server va SI (12 oy) | 4 mln |
| Sertifikat va yuridik ishlar | 5 mln |
| Marketing (talabalar orasida) | 5 mln |
| Zaxira | 3 mln |

---

## Xavflar va ularga javob

| Xavf | Javob |
| --- | --- |
| Natija okulist natijasiga mos kelmasa | Klinik solishtirish birinchi navbatda qilinadi. Natija ehtiyotkor: shubha bo‘lsa, odam okulistga yuboriladi |
| Shovqinda ovoz noto‘g‘ri taniladi | Xato javobdan keyin o‘sha qatorda yana bitta belgi beriladi. Qo‘l ishorasi va tugma rejimi ham bor |
| AI xizmati to‘xtasa yoki kvota tugasa | Tizim AI’siz ham ishlaydi. Kvota tugasa, AI 30 daqiqaga avtomatik o‘chiriladi |
| Shaxsiy ma’lumot | Ism ixtiyoriy, AI’ga ism va telefon yuborilmaydi, foydalanuvchi ma’lumotini o‘chira oladi. Okulist natijani faqat rozilik bilan ko‘radi |
| Odamlar pul to‘lamasa | Sayt bepul. Qurilmada narx pilotda tekshiriladi, B2B va hamkor ulushi qo‘shimcha daromad beradi |
| Davlat ruxsati cho‘zilsa | 1–2-bosqichlar ruxsatsiz ham ishlaydi, chunki bu skrining, tashxis emas |

---

## Hozir nima qilmaymiz

- **Tashxis qo‘ymaymiz va dori yozmaymiz.** Okulist AI — skrining vositasi, okulistning o‘rnini bosmaydi.
- **Ko‘zoynak raqamini (dioptriya) aniqlamaymiz.** Buning uchun okulist kerak.
- **Pilotdan oldin «aniqlik X%» demaymiz.** Klinik aniqlik faqat okulist bilan solishtirilgandan keyin e’lon qilinadi.

---

Batafsil: [Qurilma](qurilma/README.md) · [Sayt, bot va API](sayt-va-bot/README.md) · [Umumiy README](README.md)
