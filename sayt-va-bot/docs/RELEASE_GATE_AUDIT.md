# KO'ZIM / Okulist AI — Faza 0-9 Release Gate & Audit Record

**Sana:** 2026-11-29  
**Holat:** Texnik Faza 0–8 backend, frontend, bot va migratsiyalar yakunlandi (`24 passed` pytest, `11 passed` vitest, `tsc -b && vite build` OK). Ommaviy klinik ishga tushirishdan oldingi insoniy (oftalmolog + yurist + prod infra) tasdiqlari alohida qayd etilgan.

## Faza bo'yicha yakunlangan ishlar va test dalillari

| Faza | Asosiy o'zgarishlar | Test / Tekshiruv dalili |
|---|---|---|
| **Faza 0 (Xavfsizlik & Migratsiya)** | Parolsiz `/api/auth/web-login` yopildi (`403`); server OTP (`/api/auth/otp/request`, `/api/auth/otp/verify`) + urinish limiti + bir martalik hashli `OtpChallenge` va `LinkToken` joriy etildi; `/api/partner/referrals`, `/api/referrals/confirm` va bot `/partner`, `/confirm` bemorlar uchun `403` qilindi; `org_id` a'zolik tekshiruvi qo'shildi; bo'sh/yakunlanmagan test `incomplete` (hech qachon `green` emas) qaytaradi; Alembic (`0001_faza0_to_8`) o'rnatildi va ishga tushdi. | `test_full_mvp_flow_and_isolation`, `test_referral_loop_org_privacy_and_judge_demo`, `test_faza0_2_4_incomplete_sessions_and_standalone_color`, `alembic upgrade head` |
| **Faza 1 (Identifikatsiya, Hudud, Rozilik)** | Sun'iy `telegram_id` o'rniga `nullable` Telegram ID + verified phone; rasmiy `locations` (`viloyat -> tuman -> mahalla`) ierarxiyasi va `422` validatsiyasi; qaytarib olinadigan `consents` (`screening`, `doctor_access`, `external_ai`, `guardian`) va `revoke` kaskadi; voyaga yetmaganlar uchun vasiy maydoni; `/api/me/export` va `ProfileView`. | `test_faza1_5_6_7_8_locations_ai_chat_doctor_and_care_chat` |
| **Faza 2 (Mustaqil Harf & Rang Testi)** | Alohida **Harf testi**, **Rang testi**, **E-jadval**, **Ikkalasini ketma-ket o'tish** oqimlari; `session_kind`, `status`, `calibration_method`, `rule_version` saqlanadi; nazorat plastinasi o'tilmasa `invalid` status beriladi; xatolar UI'da ochiq ko'rsatiladi. | `test_faza0_2_4_incomplete_sessions_and_standalone_color`, `test_color_threshold_and_control_plate_notice` |
| **Faza 3 (Ko'zni dam oldirish)** | Versiyalangan `exercises_catalog` (`clinical_status='clinical_review_required'`), 5 xil interaktiv mashq (`EyeExercisesView`), 10 soniyali dublikat himoyasi va «Og'riq / noqulaylik sezdim — to'xtatish» tugmasi + bot `/exercises`. | `test_personal_web_login_link_code_and_exercises`, `vitest`, `vite build` |
| **Faza 4 (Tarix & Har bir seans PDF)** | Veb «Tarix» ro'yxatida har bir yakunlangan seans uchun alohida PDF tugmasi; `/api/report/{session_id}` tugallanmagan seansga `409` beradi; PDFda `session_kind`, `calibration_method`, `rule_version` va tasdiqlangan shifokor izohi ko'rsatiladi. | `test_faza0_2_4_incomplete_sessions_and_standalone_color`, `test_generate_unicode_pdf` |
| **Faza 5 (Bemor AI chati)** | Faqat yakunlangan seanslar asosida dalilli javoblar (`source_session_ids`); PII (`ism`, `telefon`) tashqi LLMga yuborilmaydi; `external_ai` roziligisiz faqat lokal rule-interpreter ishlaydi; 30+ xavfsizlik/injeksiya/retsept/favqulodda ssenariy testlari. | `test_faza5_ai_safety_30_scenarios` |
| **Faza 6, 7, 8 (Okulist roli, Hudud, Panel & Chat)** | `DoctorAccount` admin tasdig'i (`403` oddiy foydalanuvchiga); `DoctorArea`; `CareRelationship` + `doctor_access` roziligi (rozilik qaytarilsa panel/PDF/chat darhol `403`); `<10` hudud k-anonimlik statistikasi; `ClinicalReview`; ikki tomonlama `CareThread`/`CareMessage` va to'liq `AccessAudit`. | `test_faza1_5_6_7_8_locations_ai_chat_doctor_and_care_chat` |

## Release Gate — Hali inson / tashqi tasdiq talab qiladigan bandlar

1. **Klinik ko'rik (`clinical_review_required`):** Barcha `exercises_catalog` matnlari, optotip masofa chegaralari (`logMAR`), displey rang cheklovlari va favqulodda ogohlantirishlar tirik oftalmolog/optometrist tomonidan imzolanishi kerak.
2. **Yuridik ko'rik (O'zbekiston shaxsga doir ma'lumotlar qonuni):** Maxsus sog'liq ma'lumotlari, voyaga yetmaganlar roziligi, tashqi AI provayderga uzatish shartnomasi va server joylashuvi (rezidentlik) bo'yicha huquqiy xulosa olinishi kerak.
3. **Production infratuzilma:** `ENVIRONMENT=production`, `ALLOW_DEV_AUTH=false`, kuchli `JWT_SECRET`, real SMS OTP shlyuzi ulanishi, HTTPS domen (Telegram Mini App `WebAppInfo` uchun), PostgreSQL ga o'tish va backup/restore sinovi.
4. **Klinik aniqlik va konversiya statistikasi:** Real pilot guruhida `false-green`, referral qatnovi va AI xatolarini o'lchagandan keyingina samaradorlik ko'rsatkichlari e'lon qilinadi.

