# KO'ZIM — Biznes-model 2.0 va taqdimot paketi

> Sana: 2026-yil 28-noyabr. Tadqiqot O'zbekiston manbalari (stat.uz, Sog'liqni saqlash islohotlari, Telegram qoidalari, qonunlar) asosida qilingan.
> Bu hujjat `KOZIM_MiniApp_Spec.md` ni **to'ldiradi**: uning 17-bo'limidagi eski kanvas/biznes-modelni bekor qiladi va 17-bo'limga (mahsulotga o'zgartirishlar) yangi modullar qo'shadi.
> **Qoida:** manbadan olingan faktlar "Manba" ustunida ko'rsatilgan. Manbasiz raqamlarning hammasi **gipoteza (taxmin)** deb belgilangan va intervyu/pilot orqali tekshirilishi kerak. Taxminni fakt sifatida taqdim etmang, aks holda "tanqidiy o'z-o'zini tahlil" va ishonch bahosi yo'qoladi.

---

## 0. Bir sahifada: nima o'zgardi va nega

**Eski modeldagi 3 ta zaif joy**
1. "Bepul + davlat/homiy to'laydi" degan gap hakamga "kim aniq to'laydi?" savoliga javob bermaydi.
2. Foydalanuvchidan Mini App ichida pul olish Telegram qoidalariga ko'ra **faqat Telegram Stars** orqali (≈30% komissiya) va odamlar sog'liqni skrining uchun to'lashga kam tayyor bo'ladi.
3. "Test" o'zi tovar (commodity): ko'rish testi ilovalari ko'p. Qiymat testda emas, **testdan keyin odamni shifokorga haqiqatan yetkazishda**.

**Yangi g'oya (bir jumla):**
> **KO'ZIM — ko'rish skriningini bepul qiladi, pul esa "yo'naltirish halqasi" (aniqlash → yo'naltirish → shifokor tashrifini tasdiqlash → qayta tekshiruv) uchun to'laydigan tomonlardan (klinika/optika, tashkilot, davlat, donor) olinadi.**

**Nima uchun bu to'g'ri:** xalqaro tadqiqotda (Kenya, 20 000+ bola) smartfon skrining + eslatma tizimi shifokor tashrifini 22% dan 54% gacha oshirgan. Ya'ni qiymat — "natijani bildirish" emas, "odam shifokorga bordi" ni ta'minlash.

**North Star metrika:** *tasdiqlangan shifokor tashriflari soni* (va tashrif/yo'naltirish nisbati).

**4 daromad ustuni + 1 himoya qatlami**

| № | Ustun | To'lovchi | Qachon |
|---|---|---|---|
| A | Tasdiqlangan tashrif uchun to'lov | Klinika, optika (B2B) | 3-12 oy |
| B | Tashkilot/mahalla/maktab uchun skrining dasturi | Tuman/viloyat sog'liqni saqlash, ta'lim (B2G) | 12-36 oy (pilotdan keyin) |
| C | Korporativ "Ko'z salomatligi" dasturi | Ish beruvchi (B2B) | 3-12 oy |
| D | Grant va donorlar | Fond, startap grantlari, CSR | 0-12 oy |
| ✔ | Himoya | Foydalanuvchi **hech qachon to'lamaydi** (ishonch + keng auditoriya + ma'lumot) | — |

---

## 1. Tadqiqot: nimani aniqladik

| № | Fakt | Manba | Biznes uchun ma'nosi |
|---|---|---|---|
| 1 | Toshkentda 2025-yil 3-6 yoshli 540 bolada standart jadval (Orlova, 5 m) bilan skrining: 15,2% da ko'rish o'tkirligi < 0,8 chiqib yo'naltirilgan; 68 tasida tasdiqlangan; tasdiqlashgacha mediana 9 kun. Skrining sezgirligi ≈82,5%, o'ziga xosligi ≈74,3% (annotatsiyadagi raqamlar). | Toshkent Davlat tibbiyot universiteti, *Biologiya va tibbiyot muammolari* 2025, №6 (sammu.uz) | Muammo **mahalliy** va o'lchangan. Bu **benchmark**: bizning ilova aniqligi shu darajadan yomon bo'lmasligi kerak. ⚠️ Maqola ichida muhokama bo'limidagi ba'zi raqamlar annotatsiyadan biroz farq qiladi (80,9%/75,6%). Annotatsiya raqamlarini ishlating va manbani o'zingiz qayta tekshiring. Bu maktabgacha yoshdagi bolalar, kattalarga umumlashtirmang. |
| 2 | 2025-yil 1-yanvar holatiga O'zbekistonda har 10 000 aholiga **0,5 oftalmolog** (≈ har 20 000 kishiga 1 ta). | O'zbekiston Milliy statistika qo'mitasi (stat.uz) | Mutaxassis tanqisligi: skrining "filtr" vazifasini bajaradi, shifokor vaqtini tejaydi. |
| 3 | Shifokorlar bilan ta'minlanish hududlar bo'yicha keskin farq qiladi (2023, har 10 000 ga, barcha mutaxassislik): Toshkent shahri 70, Surxondaryo 18, Qashqadaryo 19, Namangan 20, Jizzax 21. | stat.uz | Hududiy tenglik argumenti; **hududiy kvota** sharti bilan mos (siz o'z hududingiz ma'lumotini qo'shing). |
| 4 | "Jamoat salomatligi 2030" strategiyasi rejasi: erta aniqlashni 70% ga yetkazish; har yili maktabgacha ta'lim va maktab o'quvchilaridan **9 mln bolani** tibbiy ko'rikdan o'tkazish rejalashtirilgan. | Kun.uz (2024-yil yanvar) | Davlat allaqachon **ommaviy profilaktik ko'rikka** pul va vazifa ajratgan: B2G uchun asos. |
| 5 | 2027-2031 yillar uchun yangi islohot dasturlari: "Smart Health Map" doirasida har bir fuqaroga yosh, jins va xavf omillariga qarab **individual profilaktik ko'rik rejasi**; sog'liqni saqlash xarajati YaIMda 3,2% (2027) dan 5% (2031) gacha oshishi; 2027 uchun 61,4 trln so'm (≈ $5,1 mlrd). | Daryo.uz (2026-yil 16-noyabr) | Profilaktika yo'nalishi byudjet bilan mustahkamlanmoqda. KO'ZIM "ko'z moduli" sifatida mos kelishi mumkin (integratsiya hozircha **maqsad**, tasdiqlangan hamkorlik emas). |
| 6 | Davlat tibbiy sug'urtasi 2026 dan boshlab butun mamlakatga joriy etilmoqda; birlamchi bo'g'inda profilaktik skrining dasturlari ham qamrab olinadi. | Euronews (2026-yil aprel), Kun.uz | Uzoq muddatda to'lov manbai "sug'urta fondi" bo'lishi mumkin; bugun esa tuman/viloyat bo'limlari. |
| 7 | Telegram auditoriyasi O'zbekistonda taxminan **25 mln** (Wunder Digital bahosi). Internet foydalanuvchilari 33,9 mln (aholi 37,9 mln, 89,5%). Qishloqda tezlik ko'pincha cheklangan, asosan Telegram/ijtimoiy tarmoq darajasida. | Kursiv.media (2026-yil iyul), DataReportal *Digital 2027: Uzbekistan*, Sostav | Tarqatish kanali tayyor (o'rnatish kerak emas). Offlayn/yengil rejim muhim. |
| 8 | Telegram bot/mini app ichida **raqamli tovar va xizmat** uchun to'lov faqat **Telegram Stars** (XTR); qoida buzilsa mini app mobil versiyada ko'rinmay qolishi mumkin. Jismoniy tovar va xizmatlar uchun boshqa to'lov provayderlari mumkin. | Telegram Bot Payments hujjati; Durov eslatmasi (2026); Meduza (2026-yil 17-noyabr) | **Mini App ichida foydalanuvchidan pul yechmaymiz.** Daromad ilovadan tashqarida (B2B/B2G shartnoma, bank o'tkazmasi) olinadi. |
| 9 | Kenyada 50 maktab, 20 000+ bola: Peek smartfon skrining + eslatma tizimi bilan shifokorga borganlar 54%, oddiy qog'oz yo'naltirish bilan 22%. | Peek Vision / LSHTM; *The Lancet Global Health* | Eng muhim dalil: **qiymat — yo'naltirish halqasini yopishda**. Bu metrika bizning "Yechim mantiqi" markazi. |
| 10 | Shaxsga doir ma'lumotlar qonuni 2026-yil 26-martda o'zgargan: **majburiy lokalizatsiya** endi faqat biometrik, genetik va telekom abonent ma'lumotlariga; boshqa toifalar chet elda saqlanishi mumkin (shartlar bilan). 2026-yil 29-iyulda sohada 49 ta "yetarli himoyali" davlat ro'yxati tasdiqlangan. | Kun.uz, Daryo.uz, Legal500 (Vakhidov & Partners) | Sog'liq/ovoz ma'lumotida ehtiyotkor bo'lamiz: **ovoz brauzerda qayta ishlanadi, serverga yuborilmaydi** (privacy-by-design). Ovoz biometrik hisoblanishi mumkin: yurist tekshirsin. |
| 11 | Tibbiy buyumlar O'zbekistonda **davlat ro'yxatidan o'tgandan keyingina** ishlatilishi mumkin (Sog'liqni saqlash vazirligi tizimi). Dasturiy ta'minotning "tibbiy buyum" bo'lish mezonlari bizga aniq emas. | Sog'liqni saqlash vazirligi tartibi (yuridik sharhlar), Legal500 | Mahsulotni "tashxis" emas, **skrining/o'z-o'zini tekshirish** deb pozitsiyalaymiz; B2G ga chiqishdan oldin regulyatordan yozma aniqlik olamiz. |
| 12 | Startaplar uchun: "Raqamli startaplar" dasturi doirasida $10 000 gacha grant; 2026-yil 1-apreldan dastur ishtirokchilari IT Park rezidenti maqomini avtomatik oladi; universitetlar talaba startaplariga $20 000 gacha sarmoya kirita oladi; davlat universitetlarida "Eng innovatsion g'oya" tanlovi (100 mln so'm grant). | IT Park / outsource.gov.uz | Daromaddan oldingi **non-dilutive** moliyalashtirish manbalari. Shartlarni rasmiy saytdan tekshiring. |

> **Kurs:** yuqoridagi manbadan kelib chiqqan taxminiy kurs ≈ 12 000 so'm = 1 AQSh dollari (61,4 trln so'm ≈ $5,1 mlrd). Hisob-kitoblarda shundan foydalanamiz.

---

## 2. Strategik qaror: "Test emas, yo'naltirish halqasi"

```
 ANIQLASH           YO'NALTIRISH             TASDIQLASH              NATIJA
 (ovozli skrining → (klinika/optika tanlash, → (tashrif tasdig'i:      → (ko'zoynak/davolash
  rangli natija)     bron so'rovi, eslatma)    QR/kod/klinika bildirishi)  boshlandi; qayta tekshiruv)
        ▲                                                                      │
        └──────────────── eslatma (1-12 oy) va tarix ◄─────────────────────────┘
```

**Nima uchun bu g'olib strategiya**
- Test ilovasini nusxalash oson. Klinikalar tarmog'i, ishonch, tasdiqlash ma'lumoti va davlat bilan hamkorlikni nusxalash qiyin (**moat**).
- To'lovchilarning (klinika, tashkilot, davlat) pul to'lash sababi **natija**: "ko'proq odam shifokorga keldi", "ko'proq xodim/o'quvchi tekshirildi".
- Foydalanuvchi uchun bepul bo'lgani sababli auditoriya tez o'sadi va tashkilotlarga ko'rsatish uchun ma'lumot to'planadi.

---

## 3. Kim foydalanadi va kim to'laydi

| Segment | Foydalanuvchi | To'lovchi | To'lash sababi | To'lov usuli |
|---|---|---|---|---|
| Fuqaro (oila, talaba, ofis xodimi, haydovchi, qariya) | Ha | **Yo'q (bepul)** | — | — |
| Klinika, oftalmologiya markazi, optika | Qabul qiladi | **Ha (A)** | Yangi mijoz oqimi, tasdiqlangan tashrif | Oylik hisob-faktura, bank o'tkazmasi |
| Maktab, mahalla, oilaviy poliklinika, tuman bo'limi | Operator (hamshira/o'qituvchi) | **Ha (B)** | Ko'rikni qamrab olish, hisobot, KPI | Shartnoma, davlat xaridi/grant |
| Korxona, bank, call-markaz, IT, transport/taksi parki | Xodim | **Ha (C)** | Ish samaradorligi, xavfsizlik (haydovchilar), HR dasturi | Yillik shartnoma |
| Fond, xalqaro tashkilot, bank/telekom CSR | — | **Ha (D)** | Ijtimoiy ta'sir hisoboti | Grant, homiylik |
| Sug'urta/DHSF (kelajak) | — | Kelajakda | Erta aniqlash xarajatni kamaytiradi | Strategik shartnoma |

### Nega B2C obuna (paywall) qo'ymaymiz
1. Telegram Mini App ichida raqamli xizmat uchun faqat Stars; Apple/Google komissiyasi bilan bu ~30% yo'qotish.
2. Sog'liq skriningi uchun to'lash odati past; to'siq qo'ysak, aynan eng muhtoj (qishloq, qariya) chetda qoladi.
3. Bepul qolsa, hajm o'sadi va to'lovchilarga ko'rsatadigan qiymat (qamrov, tashrif) ham o'sadi.
4. Ixtiyoriy keyingi bosqich: oila tarixi eksporti kabi kichik "qo'llab-quvvatlash" xususiyatlari Stars orqali, lekin **asosiy skrining va natija hech qachon pullik emas**.

---

## 4. Biznes-model kanvasi (to'liq)

| Blok | Mazmun |
|---|---|
| **Mijoz segmentlari** | (1) Fuqarolar (foydalanuvchi, bepul). (2) Klinika/optika. (3) Tashkilot: maktab/mahalla/poliklinika/tuman bo'limi. (4) Ish beruvchilar. (5) Donor/CSR. |
| **Qiymat taklifi** | Fuqaro: 3 daqiqada, o'zbek tilida, ovozli, telefon bilan skrining + oddiy maslahat + PDF + eslatma. Klinika/optika: tasdiqlangan, motivatsiyali mijoz. Tashkilot: qamrov, hisobot, shifokor vaqtini tejash. Davlat: hududlar kesimida anonim statistika, profilaktikani kengaytirish. |
| **Kanallar** | Telegram (bot + Mini App, QR), oilaviy poliklinika/optika qabulxonasida QR, maktab ota-onalar chatlari, mahalla, kompaniya HR kanallari, universitetlar. |
| **Mijozlar bilan munosabat** | Eslatmalar (1-12 oy), tarix, oilaviy profil, tashrifdan keyin "qanday o'tdi?" so'rovi, operator (hamshira/o'qituvchi) rejimi. |
| **Daromad oqimlari** | A: tasdiqlangan tashrif uchun to'lov. B: tashkilot dasturi (kishi boshiga). C: korporativ yillik paket. D: grant/CSR. (Ma'lumot sotilmaydi.) |
| **Asosiy resurslar** | Klinik maslahatchi (oftalmolog/optometrist), ovoz modeli va yig'ilgan ovoz to'plami, maslahat qoidalari bazasi, hamkor klinikalar tarmog'i, jamoa. |
| **Asosiy faoliyatlar** | Mahsulot (skrining + yo'naltirish halqasi), klinik validatsiya, hamkorlar bilan ishlash, ovoz modelini yaxshilash, regulyator/huquqiy muvofiqlik. |
| **Asosiy hamkorlar** | Tuman/viloyat sog'liqni saqlash bo'limlari, oftalmologiya markazlari va tibbiyot universitetlari, optika tarmoqlari, maktablar/mahallalar, IT Park, donorlar. (Hammasi **maqsad**, tasdiqlangan hamkorlikni faqat haqiqatan bo'lsa yozing.) |
| **Xarajat tuzilmasi** | O'zgaruvchan: server/STT, SMS/bot, PDF (har test uchun maqsad < 500 so'm, **o'lchang**). Doimiy: jamoa, klinik maslahatchi, yurist, sertifikatsiya/ro'yxat, ma'lumot yig'ish. |

### Taqdimot uchun qisqa kanvas (topshirish shakli: muammo, auditoriya, yechim, biznes-model, asosiy xavf)

- **Muammo:** Ko'rish muammosi kech aniqlanadi va odam ko'pincha aniqlangandan keyin ham shifokorga bormaydi. O'zbekistonda har 10 000 aholiga atigi 0,5 oftalmolog; hududlar o'rtasida shifokor bilan ta'minlanish keskin farq qiladi. Toshkentdagi 3-6 yoshli bolalar skriningida har 7 tadan 1 tasida (15,2%) ko'rish o'tkirligi pasaygan. *(+ sizning intervyularingizdan 1 ta real raqam/iqtibos qo'shing)*
- **Auditoriya:** Foydalanuvchi: Telegramdagi (≈25 mln) 18-45 yoshli ekran ko'p ishlatuvchilar, ota-onalar, 40+ yoshlilar. To'lovchi: klinika/optika, tashkilot (maktab/mahalla/tuman), ish beruvchi, donor. Birinchi pilot: *(sizning tuman/shahringiz)*.
- **Yechim:** Telegramda ovozli skrining → rangli natija → shaxsiy maslahat → PDF → klinika/optika tanlash va tashrifni tasdiqlash → eslatma. Qiymat testda emas, odamni shifokorga yetkazishda.
- **Biznes-model:** Fuqaroga bepul. Daromad: (A) klinika/optikadan tasdiqlangan tashrif uchun to'lov, (B) tashkilot/davlat dasturi kishi boshiga, (C) korporativ yillik paket, (D) grant/CSR. Ma'lumot sotilmaydi; foydalanuvchi ma'lumoti anonim va agregat holda tashkilotga ko'rsatiladi.
- **Asosiy xavf:** (1) skrining aniqligi shifokor tekshiruvidan past bo'lishi; (2) klinikadan pul olish yo'naltirishning betarafligiga putur yetkazishi; (3) davlat sotuvining sekinligi va tibbiy buyum sifatida ro'yxatdan o'tish talabi. Choralar: konservativ chegaralar va shifokor validatsiyasi, to'lovdan mustaqil yo'naltirish qoidalari, pilotdan boshlash va regulyatordan yozma aniqlik olish.

---

## 5. Daromad oqimlari batafsil

### A. Tasdiqlangan tashrif uchun to'lov (klinika, optika) — B2B

- **Mexanizm:** foydalanuvchi sariq/qizil natijadan keyin yaqin hamkorlarni ko'radi → "bron so'rovi" yuboradi → hamkor tashrifni tasdiqlaydi (reception'da bir martalik kod yoki QR, yoki hamkor botida "keldi" tugmasi) → faqat **tasdiqlangan** tashrif uchun hisob-faktura.
- **To'lov:** qat'iy summa (misol: 15-35 ming so'm, **gipoteza**), foizli to'lov emas, **ko'zoynak/dori sotuviga bog'liq emas**.
- **Nega klinika to'laydi:** reklama o'rniga natijaga to'lov (pay-for-performance), mijozlar skriningdan o'tgan va motivatsiyali.
- **Risk:** yo'naltirish betarafligiga shubha; qonuniy cheklovlar (tibbiy xizmatlarni yo'naltirish uchun komissiya qoidalari). **Chora:** 9-bo'lim (etika qoidalari), yurist tekshiruvi.
- **Birinchi tekshiriladigan savol (intervyuda):** "Yangi mijoz sizga o'rtacha necha so'm foyda keltiradi va tasdiqlangan tashrif uchun qancha to'lashga tayyorsiz?"

### B. Tashkilot dasturi: maktab, mahalla, poliklinika, tuman (B2G / B2B2G)

- **Mahsulot:** "Ko'z salomatligi skrining dasturi": operator rejimi (hamshira/o'qituvchi bitta telefondan ko'plab odamni tekshiradi), tashkilot paneli, hududlar bo'yicha anonim agregat hisobot, yo'naltirish va tashrif kuzatuvi.
- **Narx modeli:** tekshirilgan odam boshiga yillik narx (misol: 3 000 so'm ≈ $0,25, **gipoteza**).
- **Yo'nalish:** davlat 9 mln bolani yillik ko'rikdan o'tkazishni rejalashtirgan. Misol: agar KO'ZIM har bir bolaga 3 000 so'm tursa, 9 mln × 3 000 = 27 mlrd so'm, bu 2027 yilgi 61,4 trln so'm sog'liqni saqlash byudjetining ≈ 0,04% i. Bu **tartib/miqyos hisobi**, davlat shuncha to'laydi degan va'da emas.
- **Sotuv sikli sekin.** Shuning uchun birinchi bosqich: **bepul pilot** (1 maktab/mahalla/poliklinika) + klinik validatsiya + natija hisoboti, so'ng pullik shartnoma.
- **Risk:** tibbiy buyum maqomi, xarid jarayoni. **Chora:** pilotni shifokor rahbarligida o'tkazish, regulyatordan yozma maslahat.

### C. Korporativ "Ko'z salomatligi" dasturi — B2B

- **Kimga:** ofis/IT/call-markaz/bank (ekran ko'p), taksi/yuk/avtobus parklari (haydovchilar uchun ko'rish va rang ajratish muhim), fabrikalar.
- **Mahsulot:** xodimlar uchun maxsus havola, anonim HR paneli (kamida 10 kishilik guruh bo'yicha agregat; individual natijani ish beruvchi ko'rmaydi), yillik eslatma, "ko'z salomatligi haftaligi".
- **Narx (gipoteza):** xodim boshiga yiliga ~15 000 so'm (≈ $1,25).
- **Nega to'laydi:** xodimlar charchog'i, nuqsonli ko'rish bilan bog'liq xavfsizlik, HR "wellness" byudjeti.
- **Risk:** ish beruvchi xodim ma'lumotiga kirishga urinishi. **Chora:** qat'iy maxfiylik qoidasi, agregatsiya chegarasi.

### D. Grant va CSR

- "Raqamli startaplar" granti ($10 000 gacha), universitet startap sarmoyasi, "Eng innovatsion g'oya" tanlovi, xalqaro ko'z salomatligi fondlari, bank/telekom CSR ("Bir maktabni homiy bo'lib tekshiring"). Bular **daromaddan oldin** pilotni moliyalashtiradi. Har bir grantning shartini rasmiy manbada tekshiring.

### E. Nima SOTMAYMIZ (ishonch qoidasi)
- Individual sog'liq yoki ovoz ma'lumoti hech qachon sotilmaydi va reklama uchun ishlatilmaydi.
- Tashkilotlarga faqat anonim agregat statistika beriladi.

---

## 6. Moliyaviy model (taxminlar bilan)

### 6.1 Taxminlar reestri (hammasi GIPOTEZA, qayerdan tekshiramiz)

| Kod | Taxmin | Boshlang'ich qiymat | Qanday tekshiramiz |
|---|---|---|---|
| T1 | Test tugatganlar orasida sariq+qizil ulushi | 25% | Pilot ma'lumoti; Toshkent bolalar skriningi (15,2%) faqat taqqoslash uchun, kattalar uchun mos emas |
| T2 | Yo'naltirilganlardan "klinika/optika tanlash" bosganlar | 30% | Mini App analitikasi |
| T3 | Bron qilganlardan tashrif tasdiqlanganlar | 40% (Kenya tadqiqotida 54% vs 22%) | Pilot, klinika tasdiqlari |
| T4 | A oqim: tasdiqlangan tashrif uchun narx | 25 000 so'm | Klinika/optika intervyulari |
| T5 | B oqim: tekshirilgan odam boshiga yillik narx | 3 000 so'm | Maktab/tuman/poliklinika intervyulari, mavjud ko'rik xarajati bilan solishtirish |
| T6 | C oqim: xodim boshiga yillik narx | 15 000 so'm | HR/rahbar intervyulari |
| T7 | Har test uchun o'zgaruvchan xarajat | 500 so'm | Haqiqiy server/STT hisobi (brauzerdagi model bilan pastroq bo'lishi kutiladi) |
| T8 | Kurs | 12 000 so'm/$ | Joriy kurs |

### 6.2 Formulalar

```
A_daromad = testlar × T1 × T2 × T3 × T4
B_daromad = tekshirilgan_odamlar_tashkilot_orqali × T5
C_daromad = xodimlar_soni × T6
Yalpi_marja = (A + B + C + D) − testlar × T7
Doimiy_xarajatlarni_qoplash: Yalpi_marja ≥ jamoa + yurist + sertifikatsiya + ma'lumot yig'ish
```

### 6.3 Uch ssenariy (prognoz EMAS, taxmin asosida masshtab ko'rsatkichi)

| Ko'rsatkich | S1: Pilot (12 oy, 1 hudud) | S2: Viloyat darajasi | S3: Milliy darajasi |
|---|---|---|---|
| Testlar soni | 30 000 | 300 000 | 3 000 000 |
| Sariq+qizil (25%) | 7 500 | 75 000 | 750 000 |
| Klinika tanlaganlar (30%) | 2 250 | 22 500 | 225 000 |
| Tasdiqlangan tashrif (40%) | 900 | 9 000 | 90 000 |
| **A:** tashrif × 25 000 so'm | 22,5 mln | 225 mln | 2,25 mlrd |
| **B:** tashkilotlar (3 000 so'm/kishi) | 0 (bepul pilot) | 200 000 kishi → 600 mln | 3 000 000 kishi → 9 mlrd |
| **C:** korporativ (15 000 so'm/xodim) | 5 firma × 200 → 15 mln | 50 × 300 → 225 mln | 300 × 400 → 1,8 mlrd |
| **D:** grant | ~120 mln ($10 000, agar olinsa) | — | — |
| **Jami daromad** | ≈ 157,5 mln so'm (≈ $13 000) | ≈ 1,05 mlrd so'm (≈ $87 500) | ≈ 13,05 mlrd so'm (≈ $1,09 mln) |
| O'zgaruvchan xarajat (500 so'm/test) | 15 mln | 150 mln | 1,5 mlrd |
| Yalpi marja | ≈ 142,5 mln | ≈ 900 mln (≈ 75 mln/oy ≈ $6 250) | ≈ 11,55 mlrd |

**Halol xulosalar (hakamlarga ham ayting):**
1. **Birinchi yil o'zini oqlamaydi.** Pilot davrida daromadning asosiy qismi grant bo'ladi. Bu normal: maqsad hajm emas, **gipotezani isbotlash** (tashrif tasdig'i, aniqlik, to'lovchi bor ekanligi).
2. **Faqat tashrif komissiyasi bilan biznes katta bo'lmaydi**, chunki alohida tashrifning narxi past. Shuning uchun **B (tashkilot/davlat)** va **C** hal qiluvchi, A esa dastlabki, tezroq birinchi daromad va "halqa yopilishi" dalili.
3. **Eng sezgir 3 taxmin:** T5 (tashkilot narxi), T3 (tashrif ulushi), T4 (klinika to'lovi). Birinchi navbatda shularni intervyu va pilotda tekshiring.
4. S2 da yalpi marja oyiga ≈ 75 mln so'm (≈ $6 250): shu doirada jamoa va yuridik/sertifikatsiya xarajatlari sig'sa, loyiha o'zini oqlaydi. Aniq doimiy xarajatni jamoa o'zi hisoblab, jadvalga yozsin.

### 6.4 Pilotning 12 oylik moliyaviy plani (shablon)

| Davr | Daromad manbasi | Maqsad | Xarajat asosiylari |
|---|---|---|---|
| 0-3 oy | Grant arizasi, universitet/IT Park qo'llovi | Intervyular, 1 ta LOI, MVP, klinik maslahatchi | Ma'lumot yig'ish, server, huquqiy maslahat |
| 3-6 oy | Bepul pilot (1 hudud), 1-2 klinika/optika bilan sinov | 3 000+ test (maqsad), tashrif tasdiqlash tizimi ishlaydi, aniqlik tadqiqoti | Klinik validatsiya, pilot operatorlari |
| 6-12 oy | Birinchi pullik: klinika/optika (A) + 2-5 korxona (C) | Tashrif/yo'naltirish ≥ boshlang'ich benchmark, 1 tuman bilan B shartnoma muzokarasi | Marketing yo'q (organik), qo'llab-quvvatlash |

---

## 7. Bozorga chiqish (go-to-market)

### 7.1 Bosqichlar va "gate" shartlari

| Bosqich | Muddat | Nima qilinadi | Keyingi bosqichga o'tish sharti (gate) |
|---|---|---|---|
| **0. Validatsiya** | birinchi 30 kun | Foydalanuvchi va **to'lovchi** intervyulari (13-bo'lim), MVP, shifokor bilan maslahat matnlarini tekshirish | ≥ 6 haqiqiy intervyu, ≥ 1 klinika/optika va ≥ 1 tashkilot qiziqish bildirgan |
| **1. Pilot** | 1-6 oy | 1 tuman: 1-2 maktab yoki mahalla, 1 poliklinika, 1-2 klinika/optika | Tashrif tasdig'i ishlaydi, aniqlik shifokor bilan taqqoslangan, ≥ 1 yozma LOI |
| **2. Pullik** | 6-18 oy | Klinika/optikadan A; 2-5 korxonadan C; B uchun tuman bo'limi bilan shartnoma | Takroriy to'lovchi, birlik iqtisodiyoti musbat |
| **3. Masshtab** | 18-36 oy | Boshqa tumanlar, e-sog'liq/Smart Health Map bilan integratsiya muzokaralari, kerak bo'lsa ro'yxatdan o'tish | — |

### 7.2 Foydalanuvchini qanday jalb qilamiz (xarajatsiz kanallar)
- **QR joylashuvlari:** optika vitrinasi, oilaviy poliklinika qabulxonasi, maktab ota-onalar chatlari, mahalla yig'inlari, universitet.
- **"Oilani tekshir":** bitta akkauntda 4-5 oila a'zosi; eslatma har 6-12 oyda.
- **Hamkor kanallar:** shifokorlar va optikalar o'z bemorlariga havola beradi.
- **Reklamaga pul sarflamang:** birinchi yil organik.

### 7.3 Boshlang'ich hudud tanlash mezoni (hududiy kvota uchun)
Final hududiy kvota bo'yicha beriladi, shuning uchun **o'z hududingizdan** boshlang: bu hududdagi shifokor ta'minoti (stat.uz raqami), mahalliy poliklinika/optika/maktab bilan intervyu va pilot rejasi. Bu "Muammo va auditoriya" (30 ball) uchun eng kuchli dalil.

---

## 8. Hamkorlik xaritasi (hammasi maqsad; haqiqiy kelishuv bo'lmaguncha "hamkor" deb yozmang)

| Hamkor | Nima beradi | Biz nima beramiz | Birinchi qadam |
|---|---|---|---|
| Tuman/viloyat sog'liqni saqlash bo'limi, oilaviy poliklinika | Pilot maydoni, shifokor nazorati | Anonim hisobot, ish yuki kamayishi | Uchrashuv, 1 sahifalik taklif |
| Oftalmolog/optometrist (klinika, tibbiyot universiteti) | Klinik maslahat, validatsiya | Mijoz oqimi, tadqiqot ma'lumoti | Maslahat matnlarini va chegaralarni tekshirtirish |
| Optika/klinika tarmoqlari | Tashrif tasdig'i, to'lov (A) | Skriningdan o'tgan mijozlar | LOI |
| Maktab/mahalla | Pilot maydoni | Bepul skrining va hisobot | Direktor/mahalla raisi intervyusi |
| Korxona | To'lov (C) | HR paneli, xodim salomatligi | 1 ta pilot kompaniya |
| IT Park / startap dasturlari | Grant, rezidentlik, yuridik yordam | — | Dasturga ariza |
| Xalqaro/mahalliy fondlar, CSR | Grant | Ta'sir hisoboti | Ariza tayyorlash |

---

## 9. Etika va manfaatlar to'qnashuvidan himoya

**Asosiy xavf:** klinikadan to'lov olamiz, shuning uchun foydalanuvchi "ilova meni ko'proq klinikaga haydayapti" deb o'ylashi mumkin. Shuning uchun majburiy qoidalar:

1. **Klinik chegaralar qat'iy va moliyadan mustaqil.** Yashil/sariq/qizil chegaralari shifokor tomonidan tasdiqlanadi va hamkor to'lovlariga bog'liq emas. Hech qachon "ko'proq qizil = ko'proq daromad" mantig'i bo'lmasin.
2. **Yo'naltirish betaraf.** Hamkorlar ro'yxati masofa, narx, ish vaqti va foydalanuvchi baholari bo'yicha tartiblanadi. Pullik joylashuv bo'lsa, "Hamkor" belgisi bilan ochiq ko'rsatiladi.
3. **Foydalanuvchiga hamma variantlar:** hamkor bo'lmagan klinika/davlat poliklinikasi ham ko'rsatiladi ("Istalgan shifokorga bora olasiz").
4. **To'lov faqat tasdiqlangan tashrif uchun,** tashxis/davolash/ko'zoynak sotuviga bog'liq emas va foizli emas.
5. **Ishonchsizlik belgisi:** natija ishonchsiz bo'lsa (shovqin, noto'g'ri masofa), "qayta tekshiring" deydi, yo'naltirmaydi.
6. **Ish beruvchi individual natijani ko'rmaydi.**
7. **Dori, tomchi, davolash tavsiya qilinmaydi.**
8. Yo'naltirish uchun komissiya olishning qonuniyligini yurist bilan tekshiring; kerak bo'lsa modelni "reklama/ma'lumot xizmati to'lovi" yoki "SaaS obuna" shakliga o'zgartiring.

---

## 10. Huquqiy va regulyator muvofiqligi (yurist bilan tasdiqlang)

| Masala | Bilganimiz | Qilamiz |
|---|---|---|
| Shaxsga doir ma'lumot | ZRU-547 (2019) qonuni va 2026-yil 26-mart o'zgarishlari: lokalizatsiya faqat biometrik/genetik/telekom abonent ma'lumotlariga; boshqalarni chet elda saqlash shartli mumkin. Sezgir (maxsus) toifalar uchun alohida rejim bor. | Rozilik, minimal ma'lumot, o'chirish huquqi; ovozni brauzerda qayta ishlash; ma'lumotlar bazasini ro'yxatdan o'tkazish kerak-kerakmasligini tekshirish; Supabase/chet el serveri o'rniga O'zbekistondagi server variantini ham ko'rib chiqing. |
| Ovoz = biometrik? | Aniq emas | Ovozni saqlamaymiz; saqlash zarur bo'lsa O'zbekistonda va faqat alohida rozilik bilan. |
| Tibbiy buyum ro'yxati | Tibbiy buyumlar davlat ro'yxatidan o'tgandan keyin ishlatiladi | "Skrining, tashxis emas" pozitsiyasi; B2G dan oldin regulyator (Dori vositalari va tibbiyot buyumlari xavfsizligi markazi)dan yozma aniqlik; klinik validatsiya; kerak bo'lsa ro'yxatdan o'tish rejasi. |
| Sun'iy intellekt | 2026-yil yanvarida AI regulyatsiyasi bo'yicha qonun o'zgarishlari va raqamli texnologiyalar vazirligining AI qoidalari buyrug'i qabul qilingan | AI ishlatilgan joylarni (ovoz tanish) ochiq e'lon qilish; talablarni jamoa tekshirsin. |
| To'lovlar | Raqamli xizmat uchun Mini App ichida faqat Stars | Ilova ichida to'lov yo'q; B2B/B2G shartnoma va bank o'tkazmasi ilovadan tashqarida. |
| Bolalar | 18 yoshgacha ota-ona roziligi | Operator rejimida maktab/ota-ona roziligi shakli. |

---

## 11. Raqobat va farqlanish

| Alternativa | Kuchi | Zaifligi | KO'ZIM farqi |
|---|---|---|---|
| Qog'oz jadval (Orlova/Sivtsev) maktab/poliklinikada | Mavjud, standart | Qo'lda, hisobot yo'q, yo'naltirish kuzatuvi yo'q, shifokor/hamshira vaqti | Raqamli hisobot, ovozli, yo'naltirish halqasi |
| Xalqaro ko'z testi ilovalari (jumladan Peek kabi tizimlar) | Isbotlangan model | Ko'pi o'zbek tili, Telegram va mahalliy klinikalar tarmog'i bilan ishlamaydi *(buni jamoa App Store/Google Play/Telegram'da o'zi qidirib jadvalga yozsin, men tekshirib chiqmadim)* | O'zbek tili, ovoz, Telegram, mahalliy hamkorlar |
| Klinikalarning o'z yozilish xizmatlari | Shifokor bor | Skrining yo'q, oqim bo'lmaydi | Oqimni klinikaga olib keladi |
| Hech narsa qilmaslik | Bepul | Kech aniqlanish | — |

**Himoya (moat):** hamkor klinikalar tarmog'i, tashrif tasdig'i ma'lumoti, o'zbekcha ovoz ma'lumot to'plami va modeli, davlat/tashkilotlar bilan ishonch, klinik validatsiya.

---

## 12. KPI va validatsiya tajribalari

### 12.1 Metrikalar

| Daraja | Metrika | Maqsad (pilot) |
|---|---|---|
| North Star | Tasdiqlangan shifokor tashriflari | Boshlang'ich benchmark: 22% (oddiy yo'naltirish), maqsad ≥ 40% |
| Mahsulot | Test tugatish foizi; ovoz aniqligi (o'lchang); fallback (tugma) foizi | Tugatish > 70%; ovoz aniqligi o'lchanadi |
| Aniqlik | Shifokor tekshiruviga nisbatan sezgirlik/o'ziga xoslik | Toshkent benchmarki (~82%/~74%) dan yomon emas |
| Biznes | To'lovchi hamkorlar soni; birinchi daromad sanasi; takroriy to'lov | 1 pullik hamkor 6-12 oy |
| Ta'sir | Yo'naltirilgan odamlardan ko'zoynak/davolashni boshlaganlar | Pilotda hisoblanadi |

### 12.2 10 ta tezkor tajriba (har biri haqiqiy)

1. 3-6 klinika/optika bilan: tasdiqlangan tashrif uchun narx va tayyorlik (Van Westendorp usuli: "qaysi narx juda arzon / arzon / qimmat / juda qimmat?").
2. 1-2 maktab direktori va 1 oilaviy poliklinika rahbari: hozirgi ko'rik jarayoni, xarajat, ular uchun KO'ZIM qiymati.
3. 2-3 HR/rahbar: xodimlar ko'rik dasturi bormi, byudjet kimda.
4. QR landing sinovi: 100 odamdan nechtasi testni tugatadi.
5. Ovoz sinovi: 20+ odam, konfuziya matritsasi.
6. "Soxta eshik" sinovi: yo'naltirish ekrani va bron so'rovi tugmasini ko'rsatib, bosish foizini o'lchash (haqiqiy hamkor bilan yoki "tez orada" xabari bilan, foydalanuvchini aldamasdan).
7. Shifokor bilan 10-20 kishida solishtirma sinov.
8. 30 kunlik eslatma: qaytib kelganlar foizi.
9. Pilot tashkilotda operator vaqtini o'lchash (1 odam necha daqiqa).
10. LOI (niyat xati) yig'ish: kamida 1 ta klinika va 1 ta tashkilotdan.

---

## 13. Intervyu rejasi (yangilangan: to'lovchilar ham)

> ⚠️ **Faqat haqiqiy intervyular.** Soxta intervyu = diskvalifikatsiya. Ism, sana, aloqa usuli, ruxsat bilan yozuv/skrinshot saqlang.

| Guruh | Kim | Soni | Asosiy maqsad |
|---|---|---|---|
| Foydalanuvchi | Ekran ko'p ishlatuvchi (talaba/ofis), ota-ona, 40+ yoshli | 3-5 | Muammo haqiqatmi? Ovozli test qulaymi? |
| Mutaxassis | Oftalmolog/optometrist | 1-2 | Chegaralar, maslahat matnlari, xavf |
| **To'lovchi** | Klinika/optika boshlig'i | 1-2 | Tashrif uchun to'lash tayyorligi va narx |
| **To'lovchi** | Maktab direktori / oilaviy poliklinika / mahalla raisi | 1-2 | Hozirgi ko'rik, to'siqlar, KO'ZIM qiymati |
| **To'lovchi** | HR/rahbar | 1 | Korporativ dastur byudjeti |

**Savollar (to'lovchilar uchun, tinglang, taklif qilmang):**
1. Hozir bu muammoni qanday hal qilasiz? Qancha vaqt va pul ketadi?
2. Oxirgi marta shu sohada nimaga pul sarfladingiz?
3. Agar odamlarni oldindan skriningdan o'tkazib, tashrifini tasdiqlab beradigan tizim bo'lsa, buni qaysi ko'rsatkich bilan baholagan bo'lardingiz?
4. Qancha to'lash mantiqiy bo'lardi? Qaysi narxda "juda qimmat" bo'ladi?
5. Sizga qanday ma'lumot/hisobot kerak (va qaysi ma'lumot sizga mutlaqo ko'rsatilmasligi kerak)?
6. Qaror kim qabul qiladi, qancha vaqt oladi?
7. Nima bo'lsa, bu loyihaga ishonmasdingiz?

**Jurnal jadvali:** `№ | Sana | Kim | Guruh | Aloqa usuli | Asosiy topilma | Iqtibos | Biznes-modelni qanday o'zgartirdi`. Oxirgi ustun eng muhim.

---

## 14. Baholash mezonlariga moslashtirish

| Mezon | Ball | Nimani ko'rsatamiz |
|---|---|---|
| **Muammo va auditoriya** | 30 | Aniq raqamlar (0,5 oftalmolog/10 000; hududiy farq; Toshkentda 15,2%), o'z hududingiz, intervyudan iqtibos va **to'lovchi** auditoriya aniq: kim foydalanadi, kim to'laydi. |
| **Yechim mantiqi** | 25 | Zanjir: aniqlash → yo'naltirish → tashrif tasdig'i → eslatma; nega "yo'naltirish halqasi" qiymat (Kenya: 22% → 54%); biznes-model mantig'i (nega foydalanuvchi to'lamaydi, kim va nima uchun to'laydi). |
| **MVP** | 20 | Ishlaydigan oqim: ovozli E testi → natija + maslahat → PDF → "klinika tanlash va bron so'rovi" → hamkor botida "keldi" tasdig'i → tashkilot panelida anonim hisobot. |
| **Video va jamoa** | 15 | Hamma kadrda, aniq rollar, tushunarli demo, to'lovchi haqida 1 jumla. |
| **Tanqidiy o'z-o'zini tahlil** | 10 | 16-bo'lim: zaif taxminlar, xavflar, nimani o'zgartirdingiz. |

**Eslatma:** baholovchi "foyda" emas, **ma'no**ni qidiradi: muammo haqiqatmi, yechim mantiqiymi, jamoa halol va tanqidiymi. Moliyaviy raqamlarni "gipoteza" deb aniq belgilang.

---

## 15. 3 daqiqalik video ssenariy (yangilangan)

| Vaqt | Mazmun | Kim |
|---|---|---|
| 0:00-0:20 | Jamoa tanishuvi, bir kadrda | Hamma |
| 0:20-0:55 | Muammo: raqamlar (0,5 oftalmolog/10 000; hududiy farq) + sizning intervyudan iqtibos | A |
| 0:55-1:10 | Yechim g'oyasi: "Test emas, shifokorga yetkazish" | B |
| 1:10-2:05 | **Jonli demo:** telefon 1 metr, ovozli test → rangli natija → maslahat → PDF → klinika tanlash → tashrif tasdig'i | C |
| 2:05-2:35 | **Biznes-model:** fuqaroga bepul; klinika tashrif uchun, tashkilot kishi boshiga, korxona yillik paket to'laydi; ma'lumot sotilmaydi; pilot rejasi | A yoki B |
| 2:35-3:00 | Xavflar (aniqlik, betaraflik, regulyator), nimani o'zgartirdik, yakuniy chaqiriq | Hamma |

Maslahat: biznes-model qismida **faqat haqiqatda mavjud** narsani ayting (LOI, kelishuv, bepul pilot). Mavjud bo'lmagan hamkorlarni "hamkorimiz" demang.

---

## 16. Tanqidiy o'z-o'zini tahlil (10 ball) — to'ldirish uchun tayyor savollar

Quyidagilarga **o'zingizning haqiqiy** javobingizni yozing:
1. **Eng zaif taxmin:** to'lovchi (klinika/tashkilot) haqiqatan to'laydimi? Intervyu nima dedi?
2. **Betaraflik muammosi:** klinikadan to'lov foydalanuvchi ishonchiga zarar qilmaydimi? Qanday himoya qildik?
3. **Aniqlik:** ovoz tanish va ekran ko'rish o'tkirligi shifokor natijasidan qanchalik farq qiladi (o'lchagan raqam)?
4. **Regulyator:** ilova tibbiy buyum hisoblanishi mumkinmi? Bilganimiz va bilmaganimiz nima?
5. **Davlat sotuvi sekin:** B oqim 12 oy ichida bo'lmasa, nima qilamiz (A va C, grantlar)?
6. **Ma'lumot:** ovoz va sog'liq ma'lumoti qayerda saqlanadi, nima uchun xavfsiz?
7. **Qamrov:** Telegram yoki internet bo'lmagan odamlarga qanday yetamiz (operator rejimi, poliklinika)?
8. **Intervyudan keyin nima o'zgardi?**
9. **Qaysi xavf loyihani to'xtatishi mumkin va qanday kamaytiramiz?**

---

## 17. Mahsulotga o'zgartirishlar (`KOZIM_MiniApp_Spec.md` ga qo'shimcha, agent uchun)

> Bular 15-bo'limdagi (Spec) Faza 3 va Faza 6 o'rtasiga qo'shiladi. **Ustuvorlik:** M1, M2, M3 demo uchun majburiy; qolganlari vaqt bo'lsa.

### M1. Yo'naltirish halqasi (referral loop) — MAJBURIY

- Sariq/qizil/favqulodda natijadan keyin "Shifokorga yozilish" ekrani:
  - Hamkor va nohamkor klinika/optika/poliklinika ro'yxati (masofa, ish vaqti, narx belgisi), tartiblash: masofa/baho (pullik joylashuv "Hamkor" belgisi bilan).
  - "Istalgan shifokorga bora olasiz" yozuvi.
  - "Bron so'rovi" yoki "Qo'ng'iroq qilish" (hamkorga yuboriladi; foydalanuvchi roziligi bilan faqat ism, telefon/Telegram, natija xulosasi).
- Holatlar: `Yuborildi → Ko'rildi → Tashrif tasdiqlandi → Natija (ixtiyoriy so'rov) → Qayta tekshiruv eslatmasi`.
- **Tashrif tasdig'i:** klinika qabulxonasida bir martalik kod/QR yoki hamkor botidagi "keldi" tugmasi.
- Qabul mezoni: demo'da bitta to'liq halqa (test → bron → tasdiq) ishlaydi.

### M2. Hamkor mini-portali (Telegram bot) — MAJBURIY (minimal)

- Hamkor botda: kelgan so'rovlar ro'yxati, "keldi/kelmadi" tugmalari, oylik hisobot (soni, tasdiqlangan tashriflar).
- Qabul mezoni: hamkor akkaunti yaratiladi, so'rovni ko'radi va tasdiqlaydi.

### M3. Tashkilot rejimi va panel — MAJBURIY (minimal)

- Tashkilot yaratish (maktab/mahalla/poliklinika/kompaniya), taklif havolasi.
- **Operator rejimi:** bitta telefondan ko'p odam (ism/ID ixtiyoriy, ota-ona roziligi belgisi), tez ketma-ket test.
- **Panel:** testlar soni, yashil/sariq/qizil taqsimoti, yo'naltirilganlar va tashrif tasdig'i foizi, sana bo'yicha dinamika. **Agregatsiya chegarasi:** guruhda < 10 kishi bo'lsa ko'rsatilmaydi. Individual natija panelda ko'rinmaydi (faqat shu odamning o'zi/ota-onasi/operator o'z roziligi bilan).
- Eksport: PDF/CSV agregat hisobot.

### M4. Ma'lumot va rozilik qatlami

- Alohida rozilik darajalari: (1) test natijasini saqlash, (2) hamkorga ma'lumot yuborish, (3) ovozni model yaxshilash uchun ishlatish (default: **yo'q**).
- `DELETE /api/me` ishlaydi; hamkorga yuborilgan ma'lumotni qaytarib olish mumkin emasligi haqida ogohlantirish.
- Ovoz brauzerda qayta ishlanadi; serverga faqat fallback (B qatlam) uchun va faqat ruxsat bilan.

### M5. Eslatmalar va kuzatuv
- Yashil: 12 oy; sariq: 1-2 oy; qizil: 1 hafta ("Shifokorga bordingizmi?"). Tashrifdan keyin "qanday o'tdi?" so'rovi.

### M6. Analitika (anonim)
- Voronka: test boshlash → tugatish → natija → yo'naltirish ekrani → bron → tasdiq. Ovoz aniqligi, fallback foizi, o'rtacha test vaqti. Shaxsiy ma'lumotsiz.

### M7. Offlayn/yengil rejim
- PWA keshlash, qisqa test varianti (faqat E testi + rang), minimal trafik.

### M8. Hakamlar uchun demo rejimi
- Bir tugma bilan namunaviy sessiya, namunaviy hamkor va namunaviy tashkilot paneli (haqiqiy odam ma'lumotisiz).

**Yangi jadvallar (qo'shimcha SQL):**
```sql
create table organizations (id uuid primary key default gen_random_uuid(),
  name text, type text, region text, created_by uuid references users(id), created_at timestamptz default now());
create table org_members (org_id uuid references organizations(id) on delete cascade,
  user_id uuid references users(id) on delete cascade, role text, primary key (org_id, user_id));
create table partners (id uuid primary key default gen_random_uuid(),
  name text, kind text, region text, address text, lat numeric, lng numeric,
  is_paid_partner boolean default false, telegram_chat_id bigint, created_at timestamptz default now());
create table referrals (id uuid primary key default gen_random_uuid(),
  session_id uuid references sessions(id) on delete cascade, partner_id uuid references partners(id),
  status text not null default 'sent',            -- sent|seen|attended|no_show|cancelled
  consent_share boolean not null default false,
  created_at timestamptz default now(), attended_at timestamptz, confirm_code text);
create table followups (id uuid primary key default gen_random_uuid(),
  profile_id uuid references profiles(id) on delete cascade, due_at timestamptz, kind text, sent_at timestamptz);
```

---

## 18. Manbalar

(Raqam va faktlarni topshirishdan oldin o'zingiz ochib tekshiring; ba'zi sahifalar vaqt o'tishi bilan o'zgaradi.)

1. Iskandarova Sh.T. va boshq. "Ikki bosqichli skrining ... Toshkentda", *Biologiya va tibbiyot muammolari* 2025, №6: https://www.sammu.uz/ru/article/5201/download
2. stat.uz, vrachlar bilan ta'minlanish (0,5 oftalmolog/10 000, 2025): https://stat.uz/ru/press-tsentr/novosti-goskomstata/65447-zbekistonda-ar-10-ming-a-oliga-necha-nafar-shifokor-t-ri-keladi-2
3. stat.uz, hududlar bo'yicha shifokorlar (2023): https://stat.uz/en/press-center/news-of-committee/42199-aholini-shifokorlar-bilan-ta-minlanganlik-darajasi-qanday-3
4. Kun.uz, "Public health 2030" rejasi (9 mln bola ko'rigi): https://kun.uz/en/news/2024/01/09/uzbekistan-eyes-to-increase-the-level-of-early-detection-of-diseases-to-70
5. Daryo.uz, 2027-2031 sog'liqni saqlash dasturlari (Smart Health Map): https://daryo.uz/en/2026/11/16/uzbekistan-plans-healthcare-overhaul-expands-free-medicines-from-2027/
6. Euronews, davlat tibbiy sug'urtasi islohoti: https://euronews.com/health/2026/04/05/state-medical-insurance-reform-aims-to-expand-access-to-healthcare
7. Kursiv.media, Telegram auditoriyasi: https://uz.kursiv.media/2026-07-07/v-kakih-soczsetyah-zalipayut-uzbekistanczy-analiz-digital-rynka/
8. DataReportal, Digital 2027: Uzbekistan: https://datareportal.com/reports/digital-2027-uzbekistan
9. Telegram Bot Payments (raqamli tovarlar, Stars): https://core.telegram.org/bots/payments-stars.md
10. Meduza (2026-yil 17-noyabr), Telegram to'lov qoidalari: https://meduza.io/en/news/2026/11/18/telegram-to-bar-in-app-card-payments-for-digital-services-exempting-vpn-bots-in-authoritarian-countries
11. Peek Vision, Kenya RCT: https://peekvision.org/resources/research/peek-boosts-school-eye-health-programmes/ va *The Lancet Global Health* maqolasi: https://pmc.ncbi.nlm.nih.gov/articles/PMC6057135
12. Shaxsga doir ma'lumotlar qonuni o'zgarishi: https://kun.uz/en/news/2026/03/27/uzbekistan-amends-personal-data-law-to-facilitate-global-payment-systems ; https://www.legal500.com/developments/thought-leadership/legislative-updates-in-the-field-of-artificial-intelligence-and-personal-data-regulation-uzbekistan/ ; https://kun.uz/en/news/2026/08/04/uzbekistan-approves-49-countries-for-simplified-personal-data-transfers
13. Tibbiy buyumlar ro'yxati: https://mspcorporate.com/state-registration-of-medical-devices-uzbekistan.html ; https://www.legal500.com/developments/?p=54814
14. Startap qo'llovi: https://www.outsource.gov.uz/en/media/from-idea-to-scaling-into-new-markets-new-government-measures-to-support-startup-development ; https://www.ey.com/en_uz/technical/tax-alerts/2024/10/ey-uz-decree-on-additional-incentives-to-support-it-park-residents

---

## 19. Tekshirilmagan va ochiq masalalar (halol ro'yxat)

- Optika/klinika bozori hajmi va narxlari: ishonchli manba topilmadi, **intervyudan** aniqlang.
- Yo'naltirish uchun komissiya olishning aniq qonuniy rejimi: **yurist**.
- Dasturiy skrining vositasi "tibbiy buyum" hisoblanadimi: **regulyatordan yozma javob**.
- Ovozning biometrik ma'lumot sifatida tasniflanishi: **yurist**.
- Hamkor klinikalar, tuman bo'limlari, vazirliklar bilan haqiqiy kelishuvlar: hozircha **yo'q**; faqat bo'lganini yozing.
- Kattalar uchun sariq+qizil ulushi (T1): O'zbekiston ma'lumoti topilmadi; pilotda o'lchanadi.
- Telegram Mini App'da iOS mikrofon xatti-harakati va STT aniqligi: qurilmada sinash.
- Raqobatchilar jadvali: jamoa o'zi qidirib to'ldirishi kerak.
- Granting aniq shartlari va muddati: rasmiy sayt.
