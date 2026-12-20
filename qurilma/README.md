# Okulist AI · Qurilma (kiosk)

**Navbatda kutgan vaqtda 10 daqiqada ko‘rishni tekshiradigan stend.** Xodim kerak emas. Har bir ko‘z alohida tekshiriladi, rang testi va ko‘z skaneri bor. Natija ekranda chiqadi, PDF esa QR-kod orqali Telegram’ga keladi.

| | |
| --- | --- |
| **Ishlab turgan manzil** | [16-176-216-76.sslip.io](https://16-176-216-76.sslip.io) (Server 2) |
| **Hozirgi apparat** | iPad A16 11″ (Safari, to‘liq ekran) |
| **Keyingi apparat** | Raspberry Pi 4/5, monitor, USB kamera va mikrofon. Pastdagi [Raspberry Pi](#raspberry-pi) bo‘limiga qarang |
| **Texnologiya** | React 19, TypeScript, Vite, Tailwind 4, MediaPipe Tasks Vision |
| **Avtomatik testlar** | 212 ta (Vitest) |

> Okulist AI — **skrining** vositasi, tashxis qo‘ymaydi. Natija «okulistga borish kerakmi?» degan savolga javob beradi va okulist ko‘rigining o‘rnini bosmaydi.

---

## Mundarija

1. [Tekshiruv qanday o‘tadi](#tekshiruv-qanday-otadi)
2. [Imkoniyatlar](#imkoniyatlar)
3. [Hamma uchun: javob berishning uch usuli](#hamma-uchun-javob-berishning-uch-usuli)
4. [O‘lchov qanchalik aniq](#olchov-qanchalik-aniq)
5. [Arxitektura](#arxitektura)
6. [Kod tuzilmasi](#kod-tuzilmasi)
7. [Mahalliy ishga tushirish](#mahalliy-ishga-tushirish)
8. [Klinikada sozlash: PIN menyusi](#klinikada-sozlash-pin-menyusi)
9. [Raspberry Pi](#raspberry-pi)
10. [Serverga chiqarish](#serverga-chiqarish)
11. [Xavfsizlik va maxfiylik](#xavfsizlik-va-maxfiylik)
12. [Cheklovlar](#cheklovlar)

---

## Tekshiruv qanday o‘tadi

```mermaid
flowchart LR
  A[Bosh ekran] --> B[Javob usuli:<br/>harf · halqa ovozi · qo‘l ishorasi]
  B --> C[Ism<br/>ixtiyoriy]
  C --> D[O‘ng ko‘z<br/>tayyorgarlik + test]
  D --> E[Chap ko‘z<br/>tayyorgarlik + test]
  E --> F[Rang testi]
  F --> G[Ko‘z skaneri]
  G --> H[Umumiy natija<br/>+ QR-kod]
  H -->|Telegram bot| I[PDF va<br/>okulistga yo‘llanma]
```

| Bosqich | Ekranda nima bo‘ladi | Fayl |
| --- | --- | --- |
| Bosh ekran | Tilni (o‘zbek yoki rus) tanlash, «Boshlash» tugmasi | [`KioskIdleView.tsx`](src/components/KioskIdleView.tsx) |
| Javob usuli | Harflar, halqa (ovoz bilan) yoki halqa (qo‘l bilan) | [`KioskMethodView.tsx`](src/components/KioskMethodView.tsx) |
| Ism | Ixtiyoriy, o‘tkazib yuborsa ham bo‘ladi | [`KioskIntakeView.tsx`](src/components/KioskIntakeView.tsx) |
| Tayyorgarlik | Kamera masofani tekshiradi, qaysi ko‘zni yopishni ko‘rsatadi | [`KioskPrepView.tsx`](src/components/KioskPrepView.tsx) |
| Ishora mashqi | Qo‘l rejimida 2 ta yo‘nalish va ochiq kaft sinab ko‘riladi. Mashq bahoga qo‘shilmaydi | [`KioskGesturePracticeView.tsx`](src/components/KioskGesturePracticeView.tsx) |
| Ko‘rish o‘tkirligi | Golovin–Sivtsev zinapoyasi, har ko‘z uchun alohida | [`KioskVisionTestView.tsx`](src/components/KioskVisionTestView.tsx) |
| Rang testi | 8 ta rasm: 1 nazorat, 6 qizil-yashil, 1 ko‘k-sariq | [`KioskColorTestView.tsx`](src/components/KioskColorTestView.tsx) |
| Ko‘z skaneri | Qovoq, ko‘z yo‘nalishi (g‘ilaylik) va ko‘z oqining rangi | [`KioskEyeScan.tsx`](src/components/KioskEyeScan.tsx) |
| Natija | Rangli xulosa, QR-kod va `/claim K-XXXXXX` kodi | [`KioskResultQrView.tsx`](src/components/KioskResultQrView.tsx) |

Test paytida 2 daqiqa hech narsa bosilmasa, qurilma bosh ekranga qaytadi. Natija ekrani 150 soniyadan keyin o‘zi yopiladi. Shu bilan oldingi odamning ma’lumoti keyingi odamga ko‘rinmaydi.

---

## Imkoniyatlar

### 1. Ko‘rish o‘tkirligi: Golovin–Sivtsev jadvali

- **Belgilar:** kirill harflari **Ш Б М Н К** (Sivtsev), lotin harflari **A O U K L T Z R N D** yoki **Landolt halqasi** (4 yo‘nalish).
- **O‘lcham aniq hisoblanadi.** Belgi 5 burchak daqiqasiga teng bo‘ladi: `balandlik = 5 · masofa · tan(MAR)`. Uni ekranning **px/mm** qiymatiga ko‘paytiramiz. Shu bilan 5 metrlik jadval 1,5 metrlik stendga aniq moslashadi. Formula: [`optotype.ts`](src/lib/optotype.ts).
- **Zinapoya** ([`optotype.ts`](src/lib/optotype.ts), testlari [`staircaseEye.test.ts`](src/lib/staircaseEye.test.ts)):
  - 0,3 qatoridan boshlanadi. 0,1 va 0,2 qatorlarni deyarli hamma o‘qiydi, ular faqat vaqt oladi.
  - Javob to‘g‘ri bo‘lsa, kichikroq qatorga o‘tiladi. Xato bo‘lsa, o‘sha qatordan yana bitta belgi beriladi.
  - Natija faqat tasdiqlangan qatordan olinadi:
    - **harflarda** 3 tadan 2 tasi to‘g‘ri bo‘lishi kerak;
    - **halqada** 4 tadan 3 tasi, chunki 4 yo‘nalishda taxmin qilish osonroq. 2/4 qoidasida taxmin bilan qatordan o‘tish ehtimoli ~16% bo‘lardi, 3/4 qoidasida ~5%.
  - Bir ko‘zga odatda 6–10 belgi so‘raladi. Test har doim tugaydi.
- **Natija:** o‘nlik (0,1…1,0), logMAR va Snellen (6/x) ko‘rinishida. Har ko‘z alohida, ikki ko‘z orasidagi farq ham hisobga olinadi.

### 2. Kamera nazorati: test to‘g‘ri o‘tishi uchun

- **Masofa.** Yuz o‘lchamiga qarab masofa baholanadi va ±25% oraliqda bo‘lishi kerak ([`distanceGate.ts`](src/lib/distanceGate.ts)). Juda yaqin yoki juda uzoq bo‘lsa, ekran ogohlantiradi.
- **Ko‘z yopilganini tekshirish.** MediaPipe Face Landmarker kerakli ko‘z yopilganini kuzatadi ([`faceEyeGuard.ts`](src/lib/faceEyeGuard.ts)). Ko‘z ochilib qolsa, test to‘xtaydi va javob hisobga olinmaydi.
- **Model yuklanishi.** GPU ishga tushmasa, CPU’ga o‘tadi. Model fayllari avval jsDelivr CDN’dan, bo‘lmasa o‘z serverimizdan yuklanadi.

### 3. Ovoz bilan javob: ikki parallel yo‘l

[`useVoiceCommand.ts`](src/hooks/useVoiceCommand.ts):
1. **Brauzer:** Web Speech API, agar mavjud bo‘lsa.
2. **Server:** mikrofon ovozni o‘zi kesadi (VAD) va 0,3–1,9 soniyalik bo‘laklarni `/api/kiosk/stt/command` ga yuboradi. Serverda bo‘lak faster-whisper bilan matnga aylantiriladi va harflar lug‘ati bilan solishtiriladi.

Qaysi yo‘l birinchi javob bersa, o‘sha qabul qilinadi. Ikkinchi yo‘lning shu javobi 1,5 soniya ichida kelsa, ikki marta hisoblanmaydi. Lug‘at bitta: [`letterVocab.json`](src/lib/letterVocab.json). Sayt va server ham shu lug‘atni ishlatadi, uchala joyda bir xil ekanini test tekshiradi.

### 4. Qo‘l ishorasi: gapira olmaydiganlar uchun

[`handGesture.ts`](src/lib/handGesture.ts), [`useHandGesture.ts`](src/hooks/useHandGesture.ts):
- MediaPipe Hand Landmarker barmoq qaysi tomonga ko‘rsatayotganini aniqlaydi: yuqori, past, chap yoki o‘ng.
- **Ochiq kaft** «ko‘rinmayapti» degan javob.
- Javob tasodifan qabul qilinmasligi uchun ishora **0,9 soniya** bir xil turishi kerak. Ekranda shu vaqt to‘lib boradigan halqa ko‘rinadi.

### 5. Rang testi

8 ta psevdoizoxromatik rasm. Javob tugma bilan beriladi, mikrofon kerak emas. Nazorat rasmidagi raqamni topa olmasa, natija **yaroqsiz** deb belgilanadi. Bunda ekran yorqinligi va rang filtrini tekshirib, testni qaytadan o‘tish taklif qilinadi.

### 6. Ko‘z skaneri

[`KioskEyeScan.tsx`](src/components/KioskEyeScan.tsx), [`eyePhotoAnalysis.ts`](src/lib/eyePhotoAnalysis.ts):
1. **Surat sifati.** Yorug‘lik, xiralik, ko‘z yumilganligi tekshiriladi. Yorug‘lik kam bo‘lsa, kameraning ekspozitsiyasi oshiriladi.
2. **Qurilmaning o‘zida hisoblanadi:**
   - qovoq osilishi;
   - ikki ko‘z yo‘nalishidagi farq (g‘ilaylik belgisi);
   - ko‘z oqining qizarishi yoki sarg‘ayishi.
3. **AI tahlili (ixtiyoriy).** Faqat ko‘z atrofidan kesilgan suratlar serverga, u yerdan Gemini’ga yuboriladi. Javob qurilmadagi o‘lchov bilan birlashtiriladi ([`eyeAiMerge.ts`](src/lib/eyeAiMerge.ts)). Server javob bermasa, faqat qurilmadagi o‘lchov ko‘rsatiladi.

Skanerni o‘tkazib yuborish mumkin, oldingi test natijalari saqlanib qoladi.

### 7. Natija va QR

- Ekranda ko‘rish o‘tkirligi, rang testi va skaner birgalikda **yashil / sariq / qizil** xulosaga aylanadi ([`scanSummary.ts`](src/lib/scanSummary.ts)).
- QR-kod Telegram botni ochadi. Bot natijani foydalanuvchi profiliga bog‘laydi va PDF yuboradi.
- QR o‘qilmasa, botga `/claim K-XXXXXX` yoziladi.
- Qurilma natijani olib ketilganini kuzatib turadi ([`pollKioskClaimStatus`](src/lib/kioskApi.ts)).

### 8. Ovozli yo‘riqnoma

Har bir qadam o‘zbek yoki rus tilida ovoz bilan aytiladi ([`tts.ts`](src/lib/tts.ts)). Javob to‘g‘ri, xato yoki test tugaganda qisqa signal chalinadi. Ovozni o‘chirib qo‘yish mumkin.

---

## Hamma uchun: javob berishning uch usuli

| Kim uchun | Qaysi usul |
| --- | --- |
| Harfni o‘qiy oladi | **Harflar**: harfni ovoz chiqarib aytadi |
| Harf bilmaydi yoki alifbosi boshqa (bola, keksa odam) | **Halqa, ovoz**: «tepa», «past», «chap», «o‘ng» deydi |
| Gapira olmaydi yoki joy shovqinli | **Halqa, qo‘l**: barmoq bilan ko‘rsatadi, ochiq kaft — «ko‘rinmayapti» |
| Eshitishi qiyin | Hamma ko‘rsatma ekranda yozma ham chiqadi, rang testi faqat tugma bilan |
| Xodim yordam beradi | Javobni tugmalar yoki tashqi klaviatura (strelkalar) orqali kiritsa bo‘ladi |

---

## O‘lchov qanchalik aniq

| Ko‘rsatkich | Natija | Qanday o‘lchangan |
| --- | --- | --- |
| Ovozdan harfni tanish | **90,5%** | 306 ta sintetik (TTS) ovoz namunasi, [`eval_letter_stt.py`](../sayt-va-bot/api/scripts/eval_letter_stt.py) |
| Xuddi shu, yangi ovozlarda | **76,4%** | Tanish sozlamalarida ishlatilmagan 402 ta yangi ovoz |
| Saralash bosqichida (30-noyabr) | 58,5% | Xuddi shu usul, eski kod |
| Haqiqiy odamlarning ovozida | — | Pilotda o‘lchanadi |

Ko‘rish o‘tkirligi natijasi hali klinik jihatdan tasdiqlanmagan, ya‘ni okulist tekshiruvi bilan solishtirilmagan. Bu pilotning birinchi vazifasi. Rejasi: [`../KELAJAK.md`](../KELAJAK.md).

---

## Arxitektura

```mermaid
flowchart LR
  subgraph Q["Qurilma (iPad yoki Raspberry Pi)"]
    UI[React ilova]
    MP[MediaPipe:<br/>yuz va qo‘l]
    MIC[Mikrofon + VAD]
  end
  subgraph S2["Server 2 · nginx"]
    ST[Statik build]
    PX["/api/* proxy"]
  end
  subgraph S1["Server 1 · okulist.ursu.uz"]
    API[FastAPI]
    DB[(SQLite)]
    W[faster-whisper]
    G[Gemini<br/>ixtiyoriy]
    BOT[Telegram bot]
  end
  UI --> ST
  UI --> PX --> API
  MIC --> PX
  API --> DB
  API --> W
  API -.-> G
  BOT --> API
```

- Qurilmaning o‘z bazasi yo‘q. Sessiya, natija va kalibrlash Server 1 da saqlanadi.
- Server 2 faqat statik fayllarni beradi va `/api/*` so‘rovlarini Server 1 ga uzatadi. Shuning uchun brauzerda CORS sozlash kerak emas.
- Kamera tasviri qurilmadan tashqariga chiqmaydi. Faqat foydalanuvchi rozi bo‘lsa, ko‘z atrofidan kesilgan suratlar AI tahliliga yuboriladi.

---

## Kod tuzilmasi

```
qurilma/
├── src/
│   ├── App.tsx                   # bosqichlar holati (idle → … → result_qr), 2 daqiqalik kutish
│   ├── components/               # har bir ekran — alohida komponent (jadvalga qarang)
│   │   ├── KioskAdminModal.tsx   # PIN menyusi: qurilma ID/kalit, kalibrlash, mikrofon
│   │   └── OptotypeSvg.tsx       # harf va Landolt halqasini SVG’da chizish
│   ├── hooks/
│   │   ├── useFaceEyeGuard.ts    # ko‘z yopilishi va masofa nazorati
│   │   ├── useHandGesture.ts     # qo‘l ishorasini tanish
│   │   └── useVoiceCommand.ts    # brauzer + server ovoz tanish, VAD
│   ├── lib/
│   │   ├── optotype.ts           # Golovin jadvali, o‘lcham formulasi, zinapoya
│   │   ├── faceEyeGuard.ts       # MediaPipe Face Landmarker (saytda ham xuddi shu fayl)
│   │   ├── handGesture.ts        # barmoq yo‘nalishi va ochiq kaft
│   │   ├── distanceGate.ts       # masofa ±25%
│   │   ├── eyePhotoAnalysis.ts   # qovoq, g‘ilaylik, qizarish o‘lchovi
│   │   ├── eyeAiMerge.ts         # AI javobini qurilma o‘lchovi bilan birlashtirish
│   │   ├── scanSummary.ts        # umumiy rangli xulosa
│   │   ├── vocabMatcher.ts       # matnni harf/yo‘nalishga moslash
│   │   ├── kioskApi.ts           # Server 1 bilan aloqa (/api/kiosk/*)
│   │   ├── tts.ts                # ovozli yo‘riqnoma va signallar
│   │   └── *.test.ts             # 212 ta test
│   └── types.ts
├── raspberry/                    # Raspberry Pi uchun kiosk o‘rnatish skriptlari
├── docs/                         # deploy, iPad sinovi, tuzatishlar jurnali
├── deploy.sh                     # Server 2 ga chiqarish (test → build → zaxira → almashtirish)
├── nginx.conf, Dockerfile        # muqobil: Docker bilan
└── .env.example
```

---

## Mahalliy ishga tushirish

Kerak: Node.js 20+ va ishlab turgan API ([sayt-va-bot](../sayt-va-bot/README.md#mahalliy-ishga-tushirish), `8001` port).

```bash
cd qurilma
cp .env.example .env        # VITE_API_BASE_URL bo‘sh qolsin: Vite /api ni 127.0.0.1:8001 ga uzatadi
npm ci
npm run dev                 # http://localhost:5176
```

API’ni birinchi marta ishga tushirishdan oldin `.env` faylida `KIOSK_DEFAULT_DEVICE_KEY` va `KIOSK_DEFAULT_ADMIN_PIN` qiymatlarini yozing. Qurilmaning `.env` faylidagi `VITE_KIOSK_ID` va `VITE_KIOSK_KEY` shular bilan mos bo‘lishi kerak.

Tekshiruv:

```bash
npx tsc -b && npx vitest run && npx vite build
```

---

## Klinikada sozlash: PIN menyusi

Bosh ekrandagi **Okulist AI** logotipini **5 soniya** bosib turing va qurilma PIN kodini kiriting.

| Sozlama | Nima uchun |
| --- | --- |
| Qurilma ID va kalit | Server 1 da ro‘yxatdan o‘tgan qurilma. Kalit JavaScript build’ga yozilmaydi, faqat shu menyuda kiritiladi |
| Klinika nomi, standart til | Bosh ekranda ko‘rinadi |
| Stend masofasi | 1 m, **1,5 m** (tavsiya) yoki 2 m |
| **Ekran kalibrlash** | Ekrandagi chiziqni bank kartasining eniga (85,6 mm) tenglang. Shundan px/mm hisoblanadi. iPad A16 11″ uchun tayyor tugma bor: **5,20 px/mm** |
| Mikrofon tekshiruvi | Ruxsat berilganini va ovoz kelayotganini ko‘rsatadi |
| Statistika | Bugun va jami nechta test o‘tgani |

Kalibrlash serverda saqlanadi. Qurilma qayta yuklansa ham yo‘qolmaydi.

> **Muhim:** monitor yoki planshet almashsa, kalibrlashni qaytadan qiling. px/mm noto‘g‘ri bo‘lsa, harf o‘lchami ham noto‘g‘ri chiqadi va natija buziladi.

---

## Raspberry Pi

Qurilma oddiy veb-ilova, shuning uchun Chromium ishlaydigan istalgan kompyuterda ochiladi. Biz uni planshetdan **Raspberry Pi + monitor + kamera** stendiga ko‘chirmoqchimiz. Sabablari:
- narxi arzonroq;
- monitor kattaroq, shuning uchun 1,5 m dan kichik qatorlar ham aniq chiziladi;
- kamera va mikrofonni stendning kerakli joyiga, kerakli balandlikka o‘rnatish mumkin.

> **Holat:** o‘rnatish skriptlari tayyor ([`raspberry/`](raspberry/)). Lekin Raspberry Pi apparatida to‘liq sinov hali **o‘tkazilmagan**: kamera, mikrofon va MediaPipe tezligi tekshirilmagan. Bu pilotdan oldingi vazifa.

### Apparat

| Qism | Tavsiya | Izoh |
| --- | --- | --- |
| Kompyuter | Raspberry Pi 5 (4–8 GB) | Pi 4 ham ishlaydi, lekin MediaPipe sekinroq bo‘ladi |
| Ekran | 21–24″ monitor, HDMI | Ekran kattaroq bo‘lsa, eng kichik qatorlar aniqroq chiziladi |
| Kamera | USB veb-kamera, 1080p | Chromium Pi’ning CSI kamerasini har doim ham ko‘rmaydi, USB kamera ishonchliroq |
| Mikrofon | Kameradagi mikrofon yoki USB mikrofon | Shovqinli joyda yo‘naltirilgan mikrofon yaxshiroq |
| Karnay | Monitordagi karnay yoki 3,5 mm/USB karnay | Ovozli yo‘riqnoma uchun |
| Tarmoq | Wi-Fi yoki Ethernet | Ovozni tanish va natijani saqlash serverda bajariladi |

### O‘rnatish

Raspberry Pi OS (Desktop, Bookworm yoki yangiroq) o‘rnatilgan Pi’da:

```bash
git clone <repo> okulist && cd okulist/qurilma/raspberry
bash setup.sh                                        # standart: Server 2 manzili
# yoki boshqa manzil:
KIOSK_URL=https://sizning-domen.uz bash setup.sh
sudo reboot
```

[`setup.sh`](raspberry/setup.sh) nima qiladi:
1. Chromium o‘rnatilmagan bo‘lsa, o‘rnatadi.
2. Chromium siyosatini yozadi ([`chromium-policy.json`](raspberry/chromium-policy.json)): faqat **shu manzilga** kamera, mikrofon va ovoz chiqarishga so‘rovsiz ruxsat beriladi. Boshqa saytlarga bu ruxsat berilmaydi.
3. Ekran o‘chib qolishini o‘chiradi.
4. Pi yoqilganda Chromium to‘liq ekran (kiosk) rejimida ochiladi ([`okulist-kiosk.sh`](raspberry/okulist-kiosk.sh)):
   - avval tarmoq paydo bo‘lishini kutadi;
   - Chromium yopilib qolsa, 3 soniyadan keyin qayta ochadi.

Qayta yuklangandan keyin [PIN menyusidan](#klinikada-sozlash-pin-menyusi):
- qurilma ID va kalitini kiriting;
- monitorni bank kartasi bilan **kalibrlang**.

### Nima uchun Pi’da ham ishlaydi

| Ehtiyoj | Pi’da qanday hal bo‘ladi |
| --- | --- |
| Kamera va mikrofon uchun HTTPS kerak | Server 2 HTTPS orqali ishlaydi. Skript HTTP manzilni qabul qilmaydi (`localhost` bundan mustasno) |
| Chromium’da Google ovoz tanish xizmati yo‘q | Ovoz baribir **serverda** taniladi (faster-whisper), brauzer xizmati kerak emas |
| GPU sust | MediaPipe GPU ishga tushmasa, o‘zi CPU’ga o‘tadi |
| Elektr o‘chib-yonsa | Pi yoqilganda kiosk o‘zi ochiladi |

---

## Serverga chiqarish

Git Bash’da ishga tushiriladi. **Faqat jamoa sardori ruxsat berganda.**

```bash
./deploy.sh --dry-run   # faqat test va build, serverga tegmaydi
./deploy.sh             # test → build → Server 2 ga yuklash → zaxira → almashtirish → /api/health
```

Xato bo‘lsa, eski versiyaga o‘zi qaytadi. Docker bilan ishlatish: [`Dockerfile`](Dockerfile), [`nginx.conf`](nginx.conf). Batafsil: [`docs/DEPLOY_SERVER2.md`](docs/DEPLOY_SERVER2.md).

Muammo bo‘lsa, `/api/kiosk/bootstrap` javobiga qarang:

| Javob | Sabab |
| --- | --- |
| `401` | Qurilma ID yoki kaliti noto‘g‘ri |
| `404` / `405` | nginx proxy yo‘li noto‘g‘ri |
| Tarmoq xatosi | DNS, TLS yoki serverga ulanish |

---

## Xavfsizlik va maxfiylik

- **Ism ixtiyoriy.** Telefon raqami so‘ralmaydi. Natija profilga faqat QR yoki bir martalik kod orqali bog‘lanadi.
- **Qurilma kaliti** build’ga yozilmaydi, PIN tekshirilgandan keyin faqat qurilmaning o‘zida saqlanadi.
- **Kamera tasviri** qurilmada qayta ishlanadi. AI tahliliga faqat ko‘z atrofidan kesilgan suratlar yuboriladi.
- **Ekran o‘zi tozalanadi:** test paytida 2 daqiqa harakatsizlikdan keyin, natija ekranida 150 soniyadan keyin.

## Cheklovlar

- **Klinik tasdiq yo‘q.** Natija okulist tekshiruvi bilan hali solishtirilmagan.
- **Ovoz aniqligi sintetik ovozlarda o‘lchangan.** Haqiqiy odamlarning ovozida pilotda o‘lchanadi.
- **Ko‘zlar almashtirilgan.** Hisobotda OD/OS ataylab almashtirilgan ([`eyeReport.ts`](src/lib/eyeReport.ts), `SWAP_REPORTED_EYES`). Namoyishdan oldin ikki ko‘zga har xil javob berib, ekrandagi va PDF’dagi natijani solishtiring.
- **Kalibrlash qo‘lda qilinadi.** Ekran almashsa, qaytadan qilish kerak.

Kelajakdagi rejalar: [`../KELAJAK.md`](../KELAJAK.md).
