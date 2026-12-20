<p align="center">
  <img src="sayt-va-bot/web/public/logo-192.png" width="104" alt="">
</p>

# Okulist AI

**Ko‘rishni dastlabki tekshirish uchun sayt, Telegram Mini App va klinika kioski** · Sirius Team

Okulist AI har bir ko‘zning ko‘rish o‘tkirligini alohida baholaydi, ranglarni farqlashni tekshiradi va ko‘z suratidagi tashqi belgilarni tahlil qiladi. Kioskda foydalanuvchi harfni ovoz chiqarib o‘qishi, halqaning ochiq tomonini aytishi yoki **gapirmasdan qo‘li bilan ko‘rsatishi** mumkin.

[Demoni ochish](https://okulist.ursu.uz/demo) · [Sayt](https://okulist.ursu.uz/) · [Telegram bot](https://t.me/okulistAI_bot) · [Testlar](#testlar) · [Inklyuziv imkoniyatlar](#inklyuziv-imkoniyatlar) · [Kiosk](#kiosk) · [Texnik tuzilma](#texnik-tuzilma)

| Hujjat | Ichida nima bor |
| --- | --- |
| [**Qurilma (kiosk)**](qurilma/README.md) | Tekshiruv bosqichlari, Golovin–Sivtsev zinapoyasi, ovoz, qo‘l ishorasi, ko‘z skaneri, kod tuzilmasi, **Raspberry Pi** stendiga o‘rnatish |
| [**Sayt, Telegram bot va API**](sayt-va-bot/README.md) | 6 ta test, natijani baholash qoidalari, bot buyruqlari, rollar, arxitektura, API, xavfsizlik, deploy |
| [**Kelajak rejasi**](KELAJAK.md) | Pilot, Qurilma 2.0, **OneID va DMED** integratsiyasi, 083 ma’lumotnoma, **okulistga avtomatik yo‘naltirish**, biznes model, xavflar |

## Bir qarashda

| | |
| --- | --- |
| **Ishlab turgan sayt** | [okulist.ursu.uz](https://okulist.ursu.uz/) · namuna natija: [/demo](https://okulist.ursu.uz/demo) |
| **Telegram bot va Mini App** | [@okulistAI_bot](https://t.me/okulistAI_bot) |
| **Qurilma (kiosk)** | [16-176-216-76.sslip.io](https://16-176-216-76.sslip.io) — klinikadagi iPad’da to‘liq ekran |
| **Javob berish usullari** | Harfni aytish · halqa yo‘nalishini aytish · **qo‘l ishorasi** (gapira olmaydiganlar uchun) · tugma |
| **Avtomatik testlar** | **628 ta**, hammasi o‘tadi: API 210, sayt 206, qurilma 212 |
| **Ovozdan harf tanish** | 58,5% (saralash, 30-noyabr) → **90,5%** (306 ta sintetik ovoz); sozlashda ishlatilmagan 402 ta yangi ovozda 76,4%. Haqiqiy odamlarda — pilotda |
| **Jamoa** | Sirius Team, UrDU · Durdimatov Mansur — sardor, dastur va qurilma · Ikramov Seymonbek — AI/ML · Ollaberganov Jur’atbek — tadqiqot va taqdimot |

> **Skrining natijasi** foydalanuvchiga qaysi bosqichda qiyinchilik kuzatilgani va qanday keyingi qadam tavsiya etilishini tushuntiradi. U tibbiy tashxis yoki oftalmolog ko‘rigi o‘rnini bosmaydi.

## Burilish

Dastlab faqat harf va rang testlari bor edi. Harfni o‘qish yoki aytish qiyin bo‘lgan odam qanday javob beradi? Shu savolga javoban kioskka halqa testini qo‘shdik. Endi foydalanuvchi halqaning ochiq tomonini aytishi yoki barmog‘i bilan ko‘rsatishi mumkin. Tekshiruvdan so‘ng ko‘z suratini tahlil qilish va natijani okulist bilan muhokama qilish imkoniyati ham bor.

## Qayerdan boshlash mumkin?

| Platforma | Foydalanish tartibi |
| --- | --- |
| **Sayt va Telegram Mini App** | **Testlar** bo‘limida bitta tekshiruvni, **Harf + Rang** ketma-ketligini yoki **To‘liq kompleks**ni tanlang. Ko‘z suratini tekshirish uchun **Ko‘z tahlili**ni alohida oching. |
| **Klinika kioski** | Javob berish usulini tanlang. Ikki ko‘zni navbat bilan tekshiring, rang testidan o‘ting, so‘ng ko‘z skanerini ishga tushiring. Yakunda umumiy natija va QR-kod chiqadi. |
| **Telegram bot** | Mini App’ni oching yoki kioskdagi QR-kod orqali natijani profilingizga bog‘lab, PDF hisobotni oling. |

**Hakamlar uchun tezkor namoyish.** Saytda **Testlar → Namunaviy natija** orqali hisobot qanday ko‘rinishini ko‘ring. Bu demo ma’lumotidir. Kioskda **Halqalar → Qo‘l bilan ko‘rsatasiz** rejimiga o‘ting va ovozsiz mashqni sinab ko‘ring.

## Testlar

### Sayt va Mini App’dagi to‘liq kompleks

Menyudagi **«To‘liq kompleks (6 ta test)»** har bir ko‘zni alohida bosqich sifatida hisoblaydi.

| Bosqich | Tekshiruv | Foydalanuvchi nima qiladi? |
| :---: | --- | --- |
| 1 | **O‘ng ko‘z (OD)** | Chap ko‘zini yopadi va ekranda paydo bo‘lgan harfni ovoz chiqarib o‘qiydi. |
| 2 | **Chap ko‘z (OS)** | O‘ng ko‘zini yopadi va shu topshiriqni takrorlaydi. Har bir ko‘z uchun alohida natija hisoblanadi. |
| 3 | **Ranglarni farqlash** | Rangli nuqtalar ichidagi raqamni tanlaydi. Raqamni ajrata olmasa, «Ko‘rinmayapti»ni bosadi. |
| 4 | **Astigmatizm uchun chiziqlar sinovi** | Markazga qarab, turli yo‘nalishdagi chiziqlar bir xil ravshan ko‘rinishini solishtiradi. Farq sezsa, yo‘nalishni belgilaydi. |
| 5 | **Amsler to‘ri** | Markaziy nuqtaga qaraydi. Chiziq egilgan, to‘lqinsimon, xira yoki qorong‘i ko‘ringan kataklarni belgilaydi. |
| 6 | **Yaqinni ko‘rish** | Ekranni taxminan 40 sm masofada tutib, bemalol o‘qiy oladigan eng kichik matn qatorini tanlaydi. |

**Harf testi qanday ishlaydi?** Dastur ekran o‘lchami va masofaga qarab belgi kattaligini hisoblaydi. Javoblarga qarab keyingi belgi kattalashadi yoki kichrayadi. Ovoz tanish moduli eshitilgan javobni harflar lug‘ati bilan solishtiradi. Lotin to‘plamida **A, O, U, K, L, T, Z, R, N, D**, kirill to‘plamida **Ш, Б, М, Н, К** bor.

**Rang testi qanday ishlaydi?** Sayt va kioskda 8 ta tasvir bor. Bittasi nazorat uchun, 6 tasi qizil va yashil, 1 tasi ko‘k va sariq tuslarni farqlash uchun ishlatiladi. Javoblar tugma orqali kiritiladi. Nazorat tasviridagi raqam topilmasa, tizim natijani yaroqsiz deb belgilaydi va ekran yorqinligi hamda rang filtrini tekshirib, sinovni takrorlashni taklif qiladi.

### Ko‘z tahlili

Saytda **Testlar → Ko‘z tahlili** orqali kamerani ochish yoki mavjud suratni yuklash mumkin. Bu tekshiruv olti bosqichli kompleksdan alohida ishlaydi. Kioskda skaner rang testidan keyin ochiladi.

1. **Tasvir sifati.** Dastur yuz va ko‘zlar ko‘rinishini, yorug‘lik va tasvir tiniqligini tekshiradi. Sifat yetarli bo‘lmasa, qayta suratga olishni taklif qiladi.
2. **Qurilmadagi hisoblash.** Dastur qovoqlar holatini, ikki ko‘zning yo‘nalishini, ko‘z oqidagi qizarish yoki sarg‘ayishni va qorachiq sohasidagi ko‘rinadigan o‘zgarishlarni baholaydi.
3. **Ixtiyoriy AI tahlili.** Xizmat sozlangan bo‘lsa, foydalanuvchi alohida rozilik bergach, ko‘z atrofidan kesilgan tasvirlar API orqali Google Gemini’ga yuboriladi. Dastur javobni qurilmadagi o‘lchovlar bilan solishtiradi.

**Qo‘shimcha vositalar.** «Ko‘zga dam (20-20-20)» tanaffus mashqini taklif qiladi. «Aniqlikni o‘lchash» bo‘limi kuzatuvchiga ovoz tanish, ko‘z yopilishini aniqlash va surat tahlili natijalarini tekshirishga yordam beradi. Bular kompleksdagi oltita bosqichga kirmaydi.

## Inklyuziv imkoniyatlar

| Ehtiyoj | Qaysi imkoniyatdan foydalanish mumkin? |
| --- | --- |
| **Gapirish qiyin yoki ovoz bilan javob berish noqulay** | Kioskda **Halqalar → Qo‘l bilan ko‘rsatasiz** rejimini tanlang. Kamera barmoq yo‘nalishini taniydi. Ochiq kaft «ko‘rinmayapti» degan javobni bildiradi. |
| **Eshitish qiyin** | Kioskda yozma ko‘rsatmalar va ekrandagi mashqdan foydalaning. Ovozli yo‘riqnomani o‘chirish mumkin. Rang testida raqam tugma bilan tanlanadi. |
| **Harflarni o‘qish qiyin yoki alifbo notanish** | Kioskdagi Landolt halqasining ochiq tomonini ayting yoki ko‘rsating. To‘rtta yo‘nalish bor — yuqori, past, chap va o‘ng. |
| **Mayda matnni o‘qish qiyin** | Sayt va Mini App sozlamalarida **Katta shrift rejimi**ni yoqing. Kunduzgi yoki tungi mavzuni tanlang. Harf testida **Fon** tugmasi belgi va fon rangini almashtiradi. |
| **Ekranga yetish yoki qo‘lni barqaror tutish qiyin** | Harfni ovoz bilan aytish mumkin. Kioskda xodim foydalanuvchining javobini tugmalar yoki tashqi klaviatura orqali kiritishi mumkin. |
| **Mikrofon mavjud emas** | Sayt va kioskda rang testi mikrofonsiz ishlaydi. Kioskda halqa testining qo‘l ishorasi rejimi ham mavjud. |

**Imkoniyat chegaralari.** Saytdagi harf testi ovozli javob talab qiladi; gapira olmaydiganlar uchun saytda ham **Testlar → «Qo‘l ishorasi bilan (gapirmasdan)»** bor (E belgisi, mikrofon kerak emas). Qo‘l ishorasi kamera qo‘lni ko‘rishini talab qiladi; ko‘rmasa, javob tugmalar bilan beriladi. U to‘rtta yo‘nalish va ochiq kaftni taniydi. Vizual topshiriqlarni bajarish uchun tasvirni ko‘ra olish zarur. Ekran o‘quvchi ayrim belgilar javobini ovoz chiqarib aytishi mumkin, shu sababli bunday sinov natijasini talqin qilishda ehtiyot bo‘ling.

## Kiosk

**Tayyorgarlik → O‘ng va chap ko‘z → Ranglar → Ko‘z skaneri → Umumiy natija**

- Ismni kiritish ixtiyoriy. Ko‘rsatmalar o‘zbek va rus tillarida beriladi.
- **Harflar**, **Halqalar — ovoz** yoki **Halqalar — qo‘l ishorasi** usulidan biri tanlanadi. Ishora mashqida foydalanuvchi ikki yo‘nalish va ochiq kaftni sinaydi. Mashq javoblari bahoga qo‘shilmaydi.
- Kamera masofa va kerakli ko‘z yopilganini kuzatishga yordam beradi. Xodim zarur bo‘lsa tekshiruvni nazorat qiladi.
- Yorug‘lik kam bo‘lsa, skaner faqat yetarli sifatda baholay olgan belgilarini ko‘rsatadi. Skanerni o‘tkazib yuborganda avvalgi test natijalari saqlanadi.
- **Ekranda** ko‘rish o‘tkirligi, rang testi va bajarilgan skaner tahlili jamlanadi. **Telegram PDF** uchun ko‘rish o‘tkirligi va rang testi yuboriladi. Skaner xulosasini kiosk ekranida ko‘rish mumkin.

Qurilma veb-ilova bo‘lgani uchun iPad’dan tashqari Chromium ishlaydigan istalgan kompyuterda ham ochiladi. Raspberry Pi stendiga o‘rnatish skriptlari: [`qurilma/raspberry/`](qurilma/raspberry/) ([yo‘riqnoma](qurilma/README.md#raspberry-pi)).

QR-kodni o‘qita olmasangiz, [@okulistAI_bot](https://t.me/okulistAI_bot) ga `/claim K-XXXXXX` shaklida ekrandagi o‘z kodingizni yuboring. QR-kod va natija kodini boshqalarga bermang.

## Okulist bilan bog‘lanish

Sayt yoki Mini App’da profilingizga kiring. **Chat → Tekshiruvchi** bo‘limida hududingiz uchun ro‘yxatda mavjud mutaxassisni tanlang va so‘rov yuboring. Profil sozlamalarida natijani ko‘rishga rozilik berishingiz mumkin. Aloqa o‘rnatilgach, chatda savol yuborish va mutaxassis tavsiyasini olish mumkin. **AI yordamchi** bilan suhbat va **Tekshiruvchi** bilan yozishmalar alohida yuritiladi.

## Texnik tuzilma

| Modul | Vazifasi |
| --- | --- |
| [Sayt va Mini App](sayt-va-bot/web/) | React va TypeScript. [Testlar menyusi](sayt-va-bot/web/src/components/TestsHubView.tsx), [qo‘shimcha sinovlar](sayt-va-bot/web/src/components/ExtraTestsView.tsx) va [surat tahlili](sayt-va-bot/web/src/lib/eyePhotoAnalysis.ts). |
| [Kiosk](qurilma/) | React, TypeScript va MediaPipe. [Qo‘l ishoralari](qurilma/src/lib/handGesture.ts), [ko‘z skaneri](qurilma/src/components/KioskEyeScan.tsx) va [ekran xulosasi](qurilma/src/lib/scanSummary.ts). |
| [API](sayt-va-bot/api/) | Python, FastAPI va SQLAlchemy. [Ovozni tanish](sayt-va-bot/api/app/services/stt.py), [AI tahlili](sayt-va-bot/api/app/services/eye_vision.py), [baholash qoidalari](sayt-va-bot/api/app/services/rules.py) va [PDF yaratish](sayt-va-bot/api/app/services/pdf_report.py). |
| [Telegram bot](sayt-va-bot/bot/) | Aiogram. Mini App’ni ochish, natijani profilga bog‘lash va PDF yetkazish. |

Sayt va kiosk umumiy API bilan ishlaydi. Kiosk alohida ma’lumotlar bazasini yuritmaydi. Baholash qoidalari har bir ko‘z natijasini, ko‘zlar orasidagi farqni va bajarilgan qo‘shimcha sinovlarni hisobga oladi.

### Lokal ishga tushirish va tekshirish

1. [Sayt, API va bot yo‘riqnomasi](sayt-va-bot/README.md) bo‘yicha API’ni `8001`, saytni `5174` portida ishga tushiring. Mahalliy sinov uchun alohida Telegram botidan foydalaning.
2. [Kiosk yo‘riqnomasi](qurilma/README.md) bo‘yicha qurilma ID va kalitini mahalliy API bilan moslang. Kiosk `5176` portida ochiladi.
3. `sayt-va-bot/api` papkasida faol Python muhitida `python -m pytest -q` buyrug‘ini bajaring. `sayt-va-bot/web` va `qurilma` papkalarining har birida `npm test` va `npm run build` orqali tekshiring.

**Qurilmada alohida tekshiriladigan holat.** Kiosk [hisobotga yuborishdan oldin OD va OS belgilarini almashtiradi](qurilma/src/lib/eyeReport.ts). Jamoa bu sozlamani avvalgi qurilma sinovidan keyin kiritgan. Amaliy namoyishdan oldin ikki ko‘zga turlicha sinov javoblari berib, ekrandagi va PDF’dagi tomonlarni solishtiring.

[Ma’lumotlar bazasi migratsiyalari](sayt-va-bot/docs/MIGRATIONS.md) · [Sinov hujjatlari](sayt-va-bot/docs/final/) · [Zaxira nusxalari va xizmat ko‘rsatish](sayt-va-bot/ops/)
