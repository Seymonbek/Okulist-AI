# iPad qurilma testi — klinikada bajariladigan ro‘yxat

Har bandni belgilang (✅ / ❌ + izoh). ❌ bo‘lsa, ekran rasmini oling.

## 0. Oldindan (kompyuterdan, 2026-12-12 da tekshirilgan)

- [x] `https://16-176-216-76.sslip.io/api/health` → `{"status":"ok"}`
- [x] Serverdagi qurilma buildi repodagi `qurilma/` kodi bilan bir xil
- [x] Lokal to‘liq oqim: ism → tayyorgarlik → harf testi → rang testi (8 plastina) → sessiya API’ga yozildi → QR + PIN ekrani
- [ ] ⚠️ Server 2 nginx kalitsiz so‘rovga ham `kiosk-01` sifatida javob beradi (pastda «Xavfsizlik» bo‘limiga qarang)

## 1. Tayyorgarlik

- [ ] iPad zaryadda, Wi-Fi ulangan, yorqinlik maksimal, avtomatik qulflash «Hech qachon»
- [ ] Safari’da `https://16-176-216-76.sslip.io` ochildi, «Ulashish → Uy ekraniga qo‘shish» (to‘liq ekran)
- [ ] Sozlamalar → Kirish imkoniyatlari → «Yo‘naltirilgan kirish» (Guided Access) yoqildi — bemor ilovadan chiqa olmaydi
- [ ] Polga ekrandan **1.5 m** masofada belgi yopishtirildi

## 2. Bosh ekran

- [ ] Klinika nomi va `kiosk-01` ko‘rinadi
- [ ] «Internet tayyor» va «Mikrofon tayyor» yashil
- [ ] O‘zbek / Русский almashadi

## 3. Klinika sozlamalari (logotipni 4–5 soniya bosib turish)

- [ ] PIN oynasi ochiladi; noto‘g‘ri PIN rad etiladi
- [ ] To‘g‘ri PIN bilan sozlamalar ochiladi
- [ ] Bank kartasi bilan kalibrlash: ekrandagi to‘rtburchak kartaga aynan teng (85.6 mm) → saqlash
- [ ] Masofa 1.5 m tanlangan
- [ ] Mikrofon tekshiruvi ovozni ko‘rsatadi

## 4. Bemor oqimi (bitta xodim bemor rolida)

- [ ] «Boshlash» → ism kiritish (ekran klaviaturasi) → rozilik → «Davom etish»
- [ ] Kamera ruxsati so‘raladi → «Ruxsat berish»; yopilmagan ko‘z / noto‘g‘ri masofa haqida ogohlantirish ishlaydi
- [ ] Mikrofon ruxsati so‘raladi → «Ruxsat berish»
- [ ] **O‘ng ko‘z**: harflarni ovoz bilan aytish tanib olinadi (kamida 5 ta harf ketma-ket)
- [ ] Shovqinli xonada ham tanib olinadi (klinika kutish zali sharoitida)
- [ ] **Chap ko‘z**: xuddi shunday
- [ ] Rang testi: 8 plastina, bosish ishlaydi
- [ ] Natija ekrani: OD/OS, rang holati, QR kod, 6 xonali PIN

## 5. QR → Telegram → PDF

- [ ] Telefon kamerasi bilan QR skanerlanadi → `@okulistAI_bot` ochiladi
- [ ] Bot PIN so‘raydi → PIN kiritiladi → PDF hisobot keladi
- [ ] PDF’da ism, ikkala ko‘z natijasi, rang testi, sana to‘g‘ri
- [ ] iPad ekrani «Botda tasdiqlandi» ga o‘tadi
- [ ] «Kod orqali olish» (`/claim K-XXXXXX`) muqobil yo‘li ishlaydi

## 6. Maxfiylik va qayta tiklanish

- [ ] Natija ekrani 90 soniyadan keyin o‘zi yopiladi
- [ ] «Yangi tekshiruv» → oldingi bemor ma’lumoti ko‘rinmaydi
- [ ] Test o‘rtasida tashlab ketilsa, ekran bosh holatga qaytadi
- [ ] Wi-Fi o‘chirilsa → tushunarli xato xabari; yoqilgach davom etadi
- [ ] Admin panel → bugungi ko‘riklar soni oshgan

## Xavfsizlik — testdan oldin hal qilish kerak

Server 2 nginx `/api/kiosk/*` so‘rovlariga `kiosk-01` qurilma kalitini o‘zi qo‘shib yuboradi. Natijada internetdagi istalgan odam `https://16-176-216-76.sslip.io/api/kiosk/...` orqali kalitsiz sessiya ochishi, STT/TTS (Whisper, edge-tts) resurslarini sarflashi mumkin. Server 1 ga to‘g‘ridan-to‘g‘ri kalitsiz so‘rov esa to‘g‘ri `401` qaytaradi.

Variantlar:
1. Nginx’dan kalit qo‘shishni olib tashlash va iPad sozlamalariga haqiqiy kalitni kiritish (README’dagi mo‘ljallangan sxema).
2. Kalitni nginx’da qoldirish, lekin `/api/kiosk/` ni faqat klinika IP manzilidan ochish (`allow <klinika IP>; deny all;`).

## Ovoz ishlamasa — xodim kiritadi

Mikrofon bloklansa yoki ovoz ketma-ket 2 marta tanilmasa, optotip ostida «Xodim uchun» harf tugmalari chiqadi. Bemor joyidan (1.5 m) harfni aytadi, xodim uni bosadi. Bluetooth klaviatura ham ishlaydi: harf tugmasi (lotin yoki kirill), Probel = «Ko‘rinmadi».

- [ ] Mikrofon ruxsatini rad etib ko‘ring → xodim tugmalari bilan test oxirigacha o‘tadi
- [ ] Bluetooth klaviatura: harf va Probel ishlaydi

## Harf tanish — klinikada yozib olish

Har bir harf uchun 3 marta (oddiy, tez, past ovozda) ayting va noto‘g‘ri tanilganlarini yozing:

| Harf | Aytilishi | Tanildi (3 dan) | Izoh |
| --- | --- | --- | --- |
| A / O / U | a / o / u | | |
| K | ka | | |
| L | el | | |
| T | te | | |
| Z | ze | | |
| R | er | | |
| N | en | | |
| D | de | | |
| Ш Б М Н К Ы | sha, be, em, en, ka, i | | |
| Ko‘rinmayapti / Bilmayman | | | |
