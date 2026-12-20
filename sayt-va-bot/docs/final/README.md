# Finalga tayyorgarlik: 3 ta dalil

Hakamlar uchun eng kuchli 3 ta dalil:
1. **Haqiqiy hamkor:** imzolangan niyat xati.
2. **O'lchangan aniqlik:** qurilma natijasi shifokor tekshiruvi bilan solishtirilgan.
3. **Pilot raqamlari:** necha kishi tekshirildi, natijani oldi va shifokorga bordi.

Quyidagi vositalar shu dalillarni **to'plash** uchun. Raqamlarni faqat real pilotdan oling. To'qima ma'lumot diskvalifikatsiyaga olib keladi.

| Fayl | Nima uchun |
| --- | --- |
| [`2_NIYAT_XATI_SHABLONI.md`](2_NIYAT_XATI_SHABLONI.md) | Klinika yoki optika rahbari bilan uchrashuv: xat matni, tayyorgarlik, savollar |
| [`1_VALIDATSIYA_PROTOKOLI.md`](1_VALIDATSIYA_PROTOKOLI.md) + [`validatsiya_shablon.csv`](validatsiya_shablon.csv) | 30–50 kishida qurilma va shifokorni solishtirish tartibi va jadvali |
| [`3_TANQIDIY_TAHLIL_QORALAMASI.md`](3_TANQIDIY_TAHLIL_QORALAMASI.md) | Tekshirilgan faktlar bilan tanqidiy tahlil. `[TO'LDIRING]` joylari sizniki |

## 30 kunlik pilot rejasi

| Hafta | Ish | Natija |
| --- | --- | --- |
| 1 | 2–3 ta klinika yoki optika bilan uchrashuv (intervyu + demo). Rozi bo'lganidan niyat xati olish | Imzolangan xat, 2–3 intervyu yozuvi |
| 1 | Qurilmani o'rnatish, `qurilma/docs/IPAD_TEST.md` bo'yicha sinov, xodimga yo'riqnoma | Ishlayotgan qurilma |
| 2–3 | Kundalik skrining. Shifokor rozi bo'lsa, validatsiya protokoli bo'yicha solishtirish | Bazada real yozuvlar, to'ldirilgan CSV |
| 4 | Hisobotlarni chiqarish, tanqidiy tahlil va videoni yangilash | 2 ta hisobot + yangilangan taqdimot |

## Hisobotlarni chiqarish

**Pilot zanjiri** (bazadan avtomatik, serverda faqat o'qiydi):

```bash
cd /opt/okulist/api && /opt/okulist/venv/bin/python scripts/pilot_report.py --from 2026-12-15 --device kiosk-01 --out /tmp/pilot.md
```

Hisobotda quyidagilar chiqadi:
- skrining → yakunlandi → QR → natija olindi → PDF yetkazildi zanjiri;
- natijalar taqsimoti;
- yo'llanmalar va klinika tasdiqlagan tashriflar;
- klinikadagi ovozli javoblar statistikasi.

Ism va telefon hisobotga kirmaydi.

**Aniqlik** (to'ldirilgan CSV'dan):

```powershell
cd sayt-va-bot\api
.venv\Scripts\python scripts\validation_metrics.py ..\docs\final\validatsiya_natijalar.csv --out ..\docs\final\validatsiya_hisoboti.md
```

## Hakamga ko'rsatish tartibi

1. Muammo (raqamlar va intervyudan iqtibos).
2. Jonli demo (qurilma → QR → bot → PDF).
3. Pilot hisobotidan 3 ta raqam.
4. Validatsiya natijasi (sezgirlik / o'ziga xoslik, 95% CI bilan).
5. Imzolangan niyat xati.
6. Tanqidiy tahlil: nima ishlamadi va nimani o'zgartirdik.
