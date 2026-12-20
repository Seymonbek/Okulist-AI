# Klinik validatsiya protokoli: qurilma va shifokor natijasini solishtirish

**Maqsad:** "Qurilma ko'rish muammosi bor odamni qanchalik to'g'ri topadi?" degan savolga o'lchangan raqam bilan javob berish. Hakamlar uchun bu MVP va tanqidiy tahlil bo'yicha eng kuchli dalil.

## Kim kerak

- **Oftalmolog yoki optometrist.** Shifokor tekshiruvini u o'tkazadi, protokolni imzolaydi va natijalarni tasdiqlaydi.
- **Xodim (jamoa a'zosi).** Qurilmani boshqaradi va jadvalni to'ldiradi.
- **Ishtirokchilar:** kamida **30**, yaxshisi **50+** kishi. Ularning kamida 30% i ko'rishi pasaygan bo'lishi kerak: klinikaga ko'zoynak yoki shikoyat bilan kelganlar. Hammasi sog'lom bo'lsa, sezgirlikni o'lchab bo'lmaydi.

## Tartib (har bir ishtirokchi uchun)

1. **Rozilik oling** (og'zaki yoki yozma): "Ko'rish skrining qurilmasini sinayapmiz. Natija tashxis emas, shifokor alohida tekshiradi. Ism jadvalga yozilmaydi."
2. **Avval qurilma.** 1.5 m masofa, odatiy yorug'lik. Bemor ko'zoynak taqib yursa, ko'zoynakda o'tadi. Ikkala ko'z tekshirilib, rang testi ham o'tkaziladi.
3. Qurilma ekranidagi OD va OS o'tkirligini hamda xulosani (yashil/sariq/qizil) jadvalga yozing. **Shifokorga ko'rsatmang.**
4. **Keyin shifokor.** U standart jadval (Sivtsev yoki Golovin) bilan, qurilma natijasini bilmagan holda tekshiradi.
5. Shifokor natijasini yozing: OD, OS va "ko'rikka yoki ko'zoynakka yo'naltirildimi" (ha/yo'q).

> Muhim: shifokor qurilma natijasini oldindan ko'rsa, solishtirish noxolis bo'ladi va hakam buni so'raydi.

## Jadval: `validatsiya_shablon.csv`

Faylni Excel yoki Google Sheets'da ochib to'ldiring, so'ng CSV (UTF-8) qilib saqlang.

| Ustun | Nima yoziladi | Misol |
| --- | --- | --- |
| `id` | Tartib raqami (ism emas) | 1 |
| `sana` | Tekshiruv kuni | 2026-12-15 |
| `yosh` | Yoshi | 34 |
| `kozoynak` | Ko'zoynakda o'tdimi | ha / yo'q |
| `qurilma_od`, `qurilma_os` | Qurilmadagi o'tkirlik | 0.8 |
| `qurilma_xulosa` | Qurilma xulosasi | green / yellow / red (yoki yashil / sariq / qizil) |
| `shifokor_od`, `shifokor_os` | Shifokor o'lchagan o'tkirlik | 0.6 yoki 6/9 |
| `shifokor_yonaltirdi` | Shifokor ko'rikka yoki ko'zoynakka yo'naltirdimi | ha / yo'q |
| `izoh` | Ixtiyoriy | "bemor shoshildi" |

## Hisoblash

```powershell
cd sayt-va-bot\api
.venv\Scripts\python scripts\validation_metrics.py ..\docs\final\validatsiya_natijalar.csv --out ..\docs\final\validatsiya_hisoboti.md
```

Hisobotda quyidagilar chiqadi:

- **Sezgirlik:** shifokor "muammo bor" degan odamlardan qurilma nechtasini topgani.
- **O'ziga xoslik:** sog'lom odamlardan nechtasini ortiqcha yubormagani.
- PPV va NPV.
- Har biri 95% ishonch oralig'i bilan.
- Ko'rish o'tkirligi bo'yicha farq: o'rtacha necha qator farq qilgani, 1 va 2 qator ichida mos kelganlar ulushi.
- Mahalliy benchmark bilan taqqoslash: Toshkent tadqiqotida sezgirlik 82.5%, o'ziga xoslik 74.3%.

**Musbat natija mezoni (oldindan belgilangan, keyin o'zgartirmang):**
- Qurilmada: sariq, qizil yoki shoshilinch.
- Shifokorda: yo'naltirgan yoki biror ko'zda o'tkirlik 0.8 dan past.

## Hakamga qanday aytiladi (natija chiqqach)

> "Klinikada N kishida qurilmani shifokor tekshiruvi bilan solishtirdik. Sezgirlik X% (95% CI …), o'ziga xoslik Y%. Toshkentdagi standart skrining 82.5% / 74.3% edi. Eng ko'p xato [qaysi holat], uni [qanday] tuzatyapmiz."

Raqam past chiqsa ham uni ayting. Halol o'lchangan 65% tekshirilmagan "95%" dan ko'proq ball beradi.
