# Qurilma tuzatishlari — 2026-12-15

Bu branch (`qurilma-tuzatishlar`) to'g'ridan-to'g'ri `qurilma-golovin-ong-koz` (7da73f0) ustiga qurilgan.
Faqat `qurilma/` o'zgargan. Ishni shu branchdan davom ettirsang bo'ladi, yoki o'z branchingga
`git merge origin/qurilma-tuzatishlar` qilib olasan.

## Nima uchun

iPad'da (1180×820, Safari manzil satri bilan ~740 px) brauzerda o'lchab ko'rildi:

| Muammo | Qayerda | Natija |
|---|---|---|
| "Testni boshlash" ekrandan pastga tushib qolardi (751–815 px), aylantirib bo'lmasdi | Tayyorgarlik | Test boshlanmay qolardi |
| Mikrofon ishlamaganda xodim tugmalari (Ш Б М Н К, Ko'rmadi) kesilardi (804–890 px) | Harf testi | Zaxira yo'l yopilardi |
| "Yangi tekshiruv" vertikal holatda kesilardi (1204+ px) | Natija | — |
| Ildiz sabab: `h-screen overflow-hidden` — iPad Safari'da 100vh manzil satri ostini ham hisoblaydi | App.tsx | — |

## O'zgarishlar

**Ekran o'lchamlari**
- `App.tsx`: ildiz `h-[100dvh]`; har bir ekran o'rami `overflow-y-auto overscroll-contain`.
- Barcha ekran ildizlari `h-full` → `min-h-full` (kontent sig'masa aylanadi).
- Tayyorgarlik va natija ekranida tugmalar paneli `sticky bottom-0` — har qanday balandlikda ko'rinadi.
- Harf testi: past ekranlarda (`max-height: 860px`) harf kartasi, mikrofon doirasi va sarlavha ixchamroq.
  "O'tkazib yuborish" xodim tugmalari qatoriga ko'chirildi.
- Tugmalar ≥44 px (til, ovoz, PIN, shoshilinch belgi chiplari, "Ovoz", "O'tkazib yuborish").
- Usul tanlash: `gestureAvailable=false` bo'lsa "Tez orada" kartasi ko'rsatilmaydi (2 karta).
- `KioskColorTestView` / `KioskResultQrView`: ichki `overflow-y-auto` olib tashlandi (tashqi o'ram aylantiradi,
  aks holda `sticky` ishlamasdi).

**Aniqlik**
- `lib/distanceGate.ts` (yangi): kamera o'lchagan masofa maqsaddan ±25% dan ko'p farq qilsa —
  tayyorgarlikda "Testni boshlash" yopiladi va "Juda yaqin / Juda uzoq" deyiladi; test paytida
  2 s dan ko'p bo'lsa test pauzaga tushadi. Kamera o'lchay olmasa — to'silmaydi.
  Chegara `DISTANCE_TOLERANCE` (0.25). Masofa ko'z orasidan taxmin qilinadi — real iPad'da tekshirib, kerak bo'lsa o'zgartir.
- Harf testi: javob kelgan lahzada ko'z nazorati bir lahza adashsa (kaft siljishi), javob endi tashlanmaydi —
  1.5 s ushlab turiladi va holat tiklanishi bilan qabul qilinadi (avval 12 s dan keyin "xato" bo'lardi).
- Lotin pultida «Ш» yo'q edi: `S` yoki `W` → «Ш».
- `lib/faceEyeGuard.ts` — sayt bilan **bir xil** qilindi (CLAUDE.md qoidasi): sening kaft kontrasti
  usuling + saytdagi shaxsiy ochiq-ko'z kalibrlashi (`sharedOpenEyeBaseline`). Kalibrlash faqat kaft
  hech bir ko'zni yopmagan kadrlardan yig'iladi. O'zgartirsang — `sayt-va-bot/web/src/lib/faceEyeGuard.ts` ga ham.
  `outputFacialTransformationMatrixes: true` qo'shildi (saytdagi ko'z skaneri uchun; qurilmada ta'sirsiz).

**Oqim**
- Ism ekrani: "Ismsiz davom etish" (rozilik baribir kerak) — klaviaturada ism terish ~15–20 s oladi.
- QR ekrani: 90 s → 150 s (Telegram kodi 5 daqiqa amal qiladi); ekranga tegilsa kamida 60 s qoladi;
  bemor botda tasdiqlagach PDF kelguncha taymer to'xtaydi.

## Tekshirilgan
- `npx tsc -b`, `npx vitest run` — 147 test (yangi: `distanceGate.test.ts`, `eyeBaseline.test.ts`), `vite build`.
- Brauzerda 1180×740, 1180×820, 820×1180: barcha ekranlar, tugmalar ekran ichida va bosiladi.

## Tekshirilmagan (real iPad kerak)
- Kamera va mikrofon (brauzer panelida yo'q): masofa chegarasi, ushlab turilgan javob, kalibrlash.
- iPad Safari'ning o'zida `100dvh` va manzil satri.

## Sening qo'lingda (koddan tashqari)
1. **PIN menyusidan kalibrlash 6.38 → 5.20** (iPad A16 11"). Hozir harflar ~23% katta — natija ~1 qator yaxshi chiqadi.
2. Polga 1.5 m belgi (skotch).
3. Ixtiyoriy: qurilmada qaysi bosqichda to'xtagani serverga yozilmaydi (`last_step` bo'sh) — saytdagi kabi qo'shish mumkin.
