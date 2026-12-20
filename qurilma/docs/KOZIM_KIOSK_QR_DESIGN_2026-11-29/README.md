# KO‘ZIM AI — qurilma → test → QR → Telegram bot dizayn topshirig‘i

**Versiya:** 2026-11-29
**Maqsad:** foydalanuvchi stansiyada ismini kiritadi, ko‘rish skriningidan o‘tadi, yakunda QR kodni skanerlaydi va natijani o‘z Telegram profiliga bog‘laydi.
**Asosiy ekran:** qurilmaning gorizontal, sensorli ekrani. Aniq ekran o‘lchami va ekran–ko‘z masofasi texnik kalibrlashda aniqlanadi.

## Dizayn fayllari

| Fayl | Vazifa |
| --- | --- |
| `01_qurilma_va_testlar.png` | Qurilma korpusi va ism, harf, rang, yakun ekranlarining vizual yo‘nalishi |
| `02_qr_bot_profil.png` | Qurilmadan Telegram botga va shaxsiy profilga o‘tish ko‘rinishi |
| `03_natija_va_qr_bitta_ekranda.png` | **Yakuniy ekran uchun asosiy maket:** xulosa va QR bir vaqtning o‘zida ko‘rinadi |

**Muhim:** rasmlar konsept. Undagi QR kodlar ishlamaydigan grafik namuna. Rasmdagi barcha mayda matnlar, test plastinkasi, optotip o‘lchami va qurilma sensorlari yakuniy funksional talab emas. Quyidagi matn va holatlar implementatsiya uchun asosiy manba. QR har bir sessiya tugaganda server qaytargan `qr_url` asosida real va alohida yaratiladi. Ishihara uslubidagi rasmni generatsiya rasmdan ko‘chirib test uchun ishlatmang; klinik sinov uchun huquqi va validatsiyasi tekshirilgan test materialidan foydalaning.

## 1. Foydalanuvchi yo‘li

```text
Boshlash
  → Ism va rozilik
  → Testga tayyorgarlik
  → Harf testi (javob ovoz bilan)
  → Rang testi (javob ekranga bosib)
  → Bitta yakuniy ekranda natija/xulosa + QR
  → QR ni skanerlash
  → Telegram botda tasdiqlash
  → Natija shaxsiy profilga saqlanadi + PDF
  → Qurilma boshlang‘ich ekranga qaytadi
```

### Qurilma ekranlari — aniq UI matnlari va harakatlari

| ID | Sarlavha va mazmun | Asosiy harakat | Qo‘shimcha holat |
| --- | --- | --- | --- |
| K0 | **KO‘ZIM AI** · “Ko‘rish skriningini boshlang” · “Bu tekshiruv shifokor tashxisini almashtirmaydi.” | **Boshlash** | Til: O‘zbek / Русский; internet va mikrofon tayyorligini qurilma tekshiradi. |
| K1 | **Ismingizni kiriting** · “Natijani keyin Telegram botda o‘z profilingizga saqlaysiz.” · faqat ism uchun bitta katta maydon; sensorli klaviatura. | **Davom etish** | 2–80 belgi; bo‘sh/raqamdan iborat ismda xato; orqaga qaytish; rozilik matni va belgilash. Telefon raqami yoki pasport so‘ralmaydi. |
| K2 | **Testga tayyorlaning** · “Ko‘zoynak taqasizmi?” Ha/Yo‘q · “Ko‘rsatilgan masofada turing. Ko‘rsatmalarga amal qiling.” | **Testni boshlash** | Kalibrlangan masofa qurilmada real ko‘rsatiladi; noto‘g‘ri masofa/yoritish bo‘lsa testni boshlamaslik yoki “natija ishonchliligi past” deb qayd etish. |
| K3 | **Harf testi** · ekran o‘rtasida bitta katta harf · “Harfni ovoz bilan ayting.” · mikrofon holati: “Tinglayapman…”/“Qayta ayting”. | Ovoz tanilishi bilan keyingi harf | Ekranda yo‘nalish strelkalari yoki javobni tanlash tugmalari **yo‘q**. Chap va o‘ng ko‘z alohida tekshirilsa, qaysi ko‘zni yopish kerakligi yirik ko‘rsatma bilan beriladi. “Eshitilmadi” → qayta urinish; bir necha muvaffaqiyatsiz urinishdan so‘ng “Testni o‘tkazib yuborish” va natijada `incomplete`. |
| K4 | **Rang testi** · “Qaysi raqamni ko‘ryapsiz?” · raqamli rang plastinkasi · 3–4 yirik javob tugmasi + **Ko‘rmadim**. | Javobga bosish | Bu ekranda **mikrofon yo‘q**. Har bir plastinka uchun tushunarli variantlar; javob berilgach navbatdagisi. Rang testidan tashxis chiqarilmaydi. |
| K5 | **Tekshiruv natijasi** · chap tomonda real **dastlabki skrining xulosasi**, harf va rang testi natijasi, keyingi qadam; o‘ng tomonda **katta QR** va “QR kodni skanerlang → Telegram botda saqlang → PDFni yuklab oling.” | QR skanerlash / **Kod orqali olish** | **Natija va QR bitta ekranda doim birga ko‘rinadi.** QR amal qilish vaqti server javobidan olinadi. “Aniq tashxisni okulist tasdiqlaydi.” Ommaviy ekranda ism, telefon va batafsil anamnezni takror ko‘rsatmang. |
| K6 | **QR yuborilmoqda / kutish** — bu K5 ekranning holati, alohida sahifa emas. Chapdagi xulosa o‘z joyida, o‘ngdagi QR ham ko‘rinadi; pastda “Botda tasdiqlang.” | **Qurilmadagi ishni tugatish** | Kod fallback sifatida ikkinchi darajada. QR va kod bir foydalanuvchi uchun bir marta ishlaydi. Maxfiylik uchun avtomatik yopilish. |
| K7 | **Natija saqlandi** · “Telegram profilingizga yuborildi.” | **Yangi tekshiruv** | Bir necha soniyadan keyin boshlang‘ich ekran; barcha oldingi foydalanuvchi matnlari, QR va sessiya holati xotiradan tozalanadi. |

**Tugma qoidasi:** test jarayonida doim **Orqaga**, **Yordam**, **Testdan chiqish** imkoniyati bo‘lsin; chiqishdan oldin sessiya bekor qilinishini tushuntiring. Bir testdan boshqasiga o‘tganda progress ko‘rsatiladi. Ekran ustida “1/4” kabi noto‘g‘ri progress emas, haqiqiy bosqichlar soni ko‘rsatiladi.

## 2. Telegram bot va shaxsiy profil

1. Qurilma test yakunida serverdan `summary_text`, `eye_metrics`, `cards`, `disclaimer`, `qr_url`, `expires_at` va qisqa kod oladi. **Xulosa va QR bir vaqtda yakuniy ekranda turadi.** QR tarkibida **ism, test javoblari, PDF yoki tibbiy xulosa bo‘lmaydi**; faqat Telegram botga `claim_<opaque_token>` deep link yuboriladi.
2. Telefon kamerasi QR ni ochadi; Telegram bot foydalanuvchiga natijani profilga qo‘shish haqida xabar chiqaradi. Tavsiya etilgan tugmalar: **Ha, mening natijam — saqlash** va **Bekor qilish**.
3. Foydalanuvchi tasdiqlaganda server tokenni **atomik ravishda** bir marta o‘zlashtiradi. Qurilmada ko‘rsatilgan ayni sessiya natijasi shu Telegram foydalanuvchisining profiliga bog‘lanadi. Bot “Natija saqlandi” deb javob beradi, **Natijalarim** va **PDF yuklab olish** tugmalarini ko‘rsatadi. PDFda qurilmadagi xulosa va test natijalari, sana, qurilma/klinika identifikatori hamda “shifokor tasdiqlamagan/tasdiqlagan” holati mos bo‘lishi kerak.
4. Bir marta ishlatilgan, muddati o‘tgan yoki boshqa akkaunt olgan token qayta bog‘lanmaydi. Bot mos, aniq xabar qaytaradi: “Kod muddati tugagan” / “Bu natija allaqachon olingan”.
5. Qurilma `claim-status`ni tekshiradi; `claimed=true` bo‘lgach K7 ko‘rsatiladi va umumiy ekran tozalanadi. Telefon tarmog‘i kechiksa K6 ekrani boshqariladigan vaqtgacha turadi; keyin QR yashiriladi.

**Ommaviy joydagi maxfiylik:** QR ni yaqin atrofdagi boshqa odam ham skanerlashi mumkin. Botdagi oddiy “Ha” tugmasi haqiqiy egani isbotlamaydi. Amalda qo‘llashdan oldin botga qurilmada alohida ko‘rsatilgan qisqa tasdiq PINini kiritish va token uchun qisqa muddat qo‘shish kerak; PIN QR ichida bo‘lmasin. PIN xatolari cheklansin. Hozirgi qisqa `K-######` kodi PINning o‘rnini bosa olmaydi, chunki u natijani olishning muqobil usuli. Navbatdagi odam ekranni ko‘rmasligi uchun QR ko‘rsatish muddati va ekran avtomatik tozalanishi ham shart.

## 3. Holatlar va xatolik xabarlari

| Vaziyat | Qurilmadagi foydalanuvchi xabari | Amal |
| --- | --- | --- |
| Internet yo‘q | “Hozir ulanish yo‘q. Tekshiruvni boshlashdan oldin qayta urinib ko‘ring.” | Qayta urinish; yangi sessiya yaratmaslik. |
| Mikrofon ishlamaydi | “Mikrofon javobni qabul qilmadi.” | Yordam / qayta urinish; harf natijasini taxminan to‘ldirmaslik. |
| Masofa yoki yoritish mos emas | “To‘g‘ri masofada turing va yorug‘likni tekshiring.” | Qayta o‘lchash; ishonchlilik belgisini natijaga yozish. |
| Test yarimta | “Tekshiruv to‘liq yakunlanmadi.” | QR bilan mavjud natijani `incomplete` deb olish yoki qayta boshlash. |
| QR muddati o‘tgan | “Bu QR muddati tugadi.” | Server ruxsat bersa faqat shu sessiya uchun yangi token; aks holda qayta test. |
| Botda bekor qilindi | “Natija hali profilingizga saqlanmadi.” | QR sessiya vaqti tugaguncha qoladi; yangi odam boshlay olmaydi. |
| QR olingan | “Natija profilingizga yuborildi.” | 5 soniyadan so‘ng tozalash va K0. |
| Foydalanuvchi ketdi | Hech bir shaxsiy ma’lumot qolmasin. | Idle timer K1–K6 da sessiyani yopadi; klaviatura, ism, natija, QRni tozalaydi. |

## 4. Vizual tizim va qurilma talablari

- **Korpus:** yirik, mustaqil stansiya; barqaror taglik, old tomonda yagona chuqurlashtirilgan gorizontal ekran, toza tekis sirtlar. Rasmdagi kamera/yoritish halqasi konsept: faqat real apparat funksiyasi tasdiqlansa mahsulotga qo‘shilsin. Ekran ichida “planshet” deb nomlanmasin; tashqi qurilma ishlab chiqarish modeli texnik jamoa bilan aniqlanadi.
- **Rang:** fon `#F7FAF9`, oq kartalar `#FFFFFF`, asosiy matn `#14243A`, ko‘k-yashil `#008F87`, yordamchi och mint `#DDF4F0`, xato `#B42318`. Kontrast va tugmalarni qurilmaning real yoritilishida tekshiring.
- **Shrift:** Inter yoki Noto Sans; sarlavha 42–52 px, asosiy matn 26–32 px, tugma 28–32 px. Harf optotipi oddiy UI shrifti emas; kalibrlangan test modulidan olinadi.
- **Sensorli boshqaruv:** asosiy tugmalar balandligi kamida 64 px, javob kartalari kamida 96 px; bir-biridan kamida 16 px masofa. QR ekranda katta va yuqori kontrastli; real telefonlarda turli masofadan sinab ko‘ring.
- **Joylashuv:** K1 va K3/K4 bitta asosiy vazifa uchun toza ekran; yon panel va chalg‘ituvchi kartalar bo‘lmasin. K5/K6 da QR o‘ng ustun markazida, ko‘rsatma uning tagida; chap ustunda xulosa doim ko‘rinadi. Ko‘z bilan o‘qish qiyin bo‘lgan foydalanuvchilar uchun yirik matn va ovozli ko‘rsatma mavjud bo‘lsin.
- **Yakuniy ekran:** 55% chap ustun — haqiqiy test natijasi va server qaytargan `summary_text`; 45% o‘ng ustun — QR, bot yo‘riqnomasi, kod fallback. `eye_metrics` va `cards` faqat mavjud, to‘liq va ishonchli ma’lumot bo‘lsa chiqariladi. Yakuniy ekran PDF bilan ma’no jihatidan bir xil bo‘lishi kerak; unda to‘qib chiqarilgan son yoki kasallik nomi bo‘lmasin.
- **“Tashxis” yorlig‘i:** joriy avtomatik qoidalar skrining xulosasini beradi. Shifokor ko‘rib tasdiqlamaguncha ekranda **“Dastlabki skrining xulosasi”** deb yozing. Kelajakda haqiqiy shifokor tasdiqlagan tashxis alohida ma’lumot sifatida qaytsa, **“Okulist tasdiqlagan tashxis”** deb ko‘rsatish mumkin. Hozirgi server javobida bunday tasdiqlangan tashxis maydoni yo‘q.
- **Harf testi:** javob faqat ovoz bilan; mikrofon faolligini aniq ko‘rsating. Nutqni tanish xatosi yuz bersa foydalanuvchiga bir xil savolni qayta ko‘rsating, taxminiy javobni natija deb hisoblamang.
- **Rang testi:** javob faqat ekranga bosib; ovoz tugmasi umuman ko‘rinmasin. Rang plastinkasini test protokoli va ekran kalibrlashidan mustaqil bezak sifatida chizmang.

## 5. Mavjud loyiha bilan bog‘lash

`C:\Users\Mansur\Desktop\Kozim` loyihasidagi holat 2026-11-29 kuni o‘qib tekshirildi:

| Mavjud qism | Dizayndagi ishlatilishi |
| --- | --- |
| `POST /api/kiosk/sessions` | K1/K2 dan keyin sessiya yaratish; `patient_name`, `uses_glasses`, kalibrlash qiymatlari. |
| `POST /api/kiosk/sessions/{id}/results` | K3/K4 natijalarini alohida saqlash. |
| `POST /api/kiosk/sessions/{id}/finish` | K5/K6 uchun xulosa va `claim.qr_url`, `short_code`, `expires_at` olish. |
| `GET /api/kiosk/claim-status/{token}` | K6 da bot orqali olinganini tekshirish, K7 ga o‘tish. |
| Bot `/start claim_<token>` va `/claim <kod>` | Natijani Telegram profilga bog‘lash va PDF yuborish. |

**Implementatsiya farqi:** hozir bot `/start claim_...` kelishi bilan natijani darhol profilga bog‘laydi va PDF yuboradi. Rasmdagi **“Ha, saqlash”** tasdiqlash ekrani hali mavjud emas; bot oqimini o‘zgartirish kerak. Hozir tokenning muddati kodda 48 soat; umumiy joydagi QR uchun alohida qisqa amal qilish muddati, ekran tozalash va egasini tekshirish qo‘shilishi kerak. Bu uch narsa tayyor bo‘lmaguncha tasdiqlash ekrani xavfsizlik kafolati sifatida ko‘rsatilmasin.

## 6. Tayyor deb hisoblash mezonlari

1. Qurilmadagi ism kiritish → ovozli harf → bosiladigan rang testi → **bitta ekranda xulosa va real QR** ketma-ketligi uzilmasdan ishlaydi.
2. Harf ekranida javob strelkalari yoki ekran javoblari yo‘q; rang ekranida mikrofon yo‘q.
3. Har testda aniq sessiya ID bor; boshqa bemorning javobi, ismi yoki natijasi bu sessiyaga tushmaydi.
4. QR tokenida shaxsiy ma’lumot yo‘q; token bir marta ishlaydi va muddati serverda tekshiriladi.
5. Botda foydalanuvchi ongli tasdiqlaydi; umumiy qurilmada uchinchi shaxsga bog‘lash xavfi uchun qo‘shimcha PIN va xato urinishlari cheklovi ishlaydi.
6. Qurilma natijani ko‘rsatadi; QR orqali shu natija bot profiliga bog‘lanadi va PDF yuklanadi. Ekran, profil va PDFdagi xulosa bir sessiyaga mos bo‘ladi; keyin qurilma ekrani tozalanadi.
7. Internet, mikrofon, test yarimta, bekor qilish, token eskirishi va qayta skanerlash holatlari yuqoridagi matnlarga muvofiq ishlaydi.
8. Yakuniy klinik matn “skrining” deb beriladi; tashxis yoki davolash tavsiyasi sifatida ko‘rsatilmaydi.

## Manbalar

- [Telegram Bots — Deep Linking](https://core.telegram.org/bots/features#deep-linking): `t.me/<bot>?start=<payload>` orqali botga payload uzatish.
- [WHO — Vision and eye screening implementation handbook](https://www.who.int/publications/i/item/9789240082458): ko‘rish skriningini xizmat jarayonida qo‘llashga oid rasmiy kontekst.
- [National Eye Institute — Adult vision screening](https://www.nei.nih.gov/about/education-and-outreach/glaucoma-resources/national-eye-institute-statement-detection-glaucoma-and-adult-vision-screening): skrining mutaxassisga keyingi ko‘rik zaruratini aniqlashga yordam beradi; tashxis ko‘z shifokori ko‘rigida qo‘yiladi.
