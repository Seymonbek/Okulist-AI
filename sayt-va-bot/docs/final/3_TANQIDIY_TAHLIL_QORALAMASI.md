# Tanqidiy o'z-o'zini tahlil — qoralama (10 ball)

> **Qanday ishlatiladi:** quyidagi raqamlar va faktlar kod hamda o'lchovlardan olingan va tekshirilgan. `[TO'LDIRING]` belgisi bor joylar faqat sizning haqiqiy intervyu va pilot natijalaringiz bilan to'ldiriladi. Bo'sh qolsa, o'chirib tashlang. Hech qachon taxmin yozmang.

## 1. O'lchab, nimani o'zgartirdik

| Nima | Avval | Hozir | Qanday aniqladik |
| --- | --- | --- | --- |
| Ovozli harf tanish aniqligi | 58.5% | **76.5%** | 306 ta sintetik ovoz namunasi (o'zbek va rus, 3 xil tezlik), `scripts/eval_letter_stt.py` |
| Javob vaqti | 2.1 s | **1.3 s** | O'sha o'lchov |
| Bitta harf ikki marta hisoblanishi | Bor edi | Tuzatildi | Kod tahlili: brauzer va server javobi bir vaqtda kelardi |
| Mikrofon ishlamasa test to'xtardi | Ha | Xodim harfni tugma yoki klaviatura bilan kiritadi | Brauzerda sinov |
| Sayt yuklanish hajmi | 792 KB | 424 KB | Build hisoboti |

**Asosiy topilma:** xatolar sababi model emas edi. Whisper bitta harfni yozganda yordamchi so'zlar ro'yxatini ham ko'chirib yozib yuborardi ("A, O, U…"). Yana bir sabab: o'zbekcha harf nomlari (ka, el, te) ruscha bilan bir xil, rus tilida tanish esa ancha aniqroq chiqdi.

## 2. Eng zaif joylarimiz (halol)

1. **Klinik aniqlik o'lchanmagan.** 76.5% sintetik ovozlardagi ovoz tanish aniqligi. Qurilma ko'rish muammosini shifokor darajasida topadimi, bu hali noma'lum. Reja: `1_VALIDATSIYA_PROTOKOLI.md`, 50 kishi.
   `[TO'LDIRING: validatsiya natijasi — sezgirlik X%, o'ziga xoslik Y%, N kishi]`
2. **Ovoz tanishdagi qolgan xatolar.** 306 tadan 29 holatda harf noto'g'ri tanildi: U↔O, Н↔М, T↔D. Bu tovushlar o'xshashligidan, lug'at bilan tuzatib bo'lmaydi. Reja: kattaroq model sinovi va xodim kiritish rejimi.
3. **To'lovchi tasdiqlanmagan.** Biznes-model klinika yoki optika tasdiqlangan tashrif uchun to'lashiga tayanadi.
   `[TO'LDIRING: nechta klinika bilan gaplashdingiz, nima dedi, niyat xati bormi]`
4. **Hujjatdagi xatoni o'zimiz topdik.** Biznes hujjatda (`KOZIM_Biznes_Model_va_Taqdimot_Paketi.md`, 1-bo'lim, 10-fakt) "ovoz brauzerda qayta ishlanadi, serverga yuborilmaydi" deb yozilgan. Aslida ovoz harfni tanish uchun serverga va Gemini'ga boradi, audio saqlanmaydi.
   `[TO'LDIRING: hujjatni tuzatgach — "hujjat haqiqatga moslashtirildi"]`
5. **Xavfsizlik.** Qurilma serverida himoya kaliti proksida avtomatik qo'shilayotgani aniqlandi. Natijada tashqaridan kalitsiz so'rov ham o'tib ketardi. Reja: `/api/kiosk/` ni faqat klinika IP manzilidan ochish.
   `[TO'LDIRING: tuzatilgan bo'lsa — "tuzatildi, sana"]`
6. **Regulyator.** Dasturiy skrining vositasi "tibbiy buyum" hisoblanadimi, bizda yozma javob yo'q. Mahsulot tashxis emas, skrining sifatida taqdim etiladi.

## 3. Intervyulardan keyin nima o'zgardi

`[TO'LDIRING: har bir intervyudan bitta aniq o'zgarish. Masalan: "Optika rahbari X dedi → biz Y ni o'zgartirdik".]`

| № | Kim (lavozim) | Nima dedi (iqtibos) | Nimani o'zgartirdik |
| --- | --- | --- | --- |
| 1 | | | |
| 2 | | | |
| 3 | | | |

## 4. Loyihani to'xtatishi mumkin bo'lgan xavf

**Xavf:** qurilma sog'lom odamni ko'p "shifokorga" yuborsa, klinika ishonchini yo'qotamiz. Muammoli odamni o'tkazib yuborsa, bemorga zarar yetadi.

**Kamaytirish:**
- Oldindan belgilangan mezon bilan validatsiya o'tkazamiz.
- Ovoz noaniq bo'lsa, javob baholanmaydi va bemor qayta aytadi.
- Har bir ekran va PDF'da "tashxis emas" deb yoziladi.
- Natija shifokor tekshiruvini almashtirmaydi, faqat yo'naltiradi.

## 5. Videoda aytish uchun (30 soniya)

> "Biz o'z mahsulotimizni o'lchadik. Ovoz tanish 58% edi: sababini topib, 77% ga chiqardik. Hali isbotlanmagan narsa ham bor: qurilma shifokor darajasida aniqmi, bilmaymiz. Shuning uchun [klinika nomi] bilan 50 kishilik solishtirish boshladik. Eng katta xavfimiz noto'g'ri yo'llanma, shuning uchun noaniq javobni baholamaymiz va har doim shifokorga yo'naltiramiz."
