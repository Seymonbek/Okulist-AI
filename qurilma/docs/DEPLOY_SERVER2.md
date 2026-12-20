# Qurilma serveridagi “Ulanish yo‘q” xatosi: release ko‘rsatmasi

## Tasdiqlangan holat

- `https://okulist.ursu.uz/api/health` — JSON, HTTP 200.
- `https://16-176-216-76.sslip.io/api/health` — HTML, HTTP 200.
- Qurilma domenidagi `POST /api/kiosk/bootstrap` — HTML, HTTP 405. Demak,
  `/api` Nginx’da asosiy APIga uzatilmayapti.
- Eski qurilma JavaScript buildida vaqtinchalik `3-26-70-60.sslip.io`
  manzili bor. Yangi build productionda o‘z domenidagi `/api` dan foydalanadi.

## Server 2 da qo‘llash

1. Ishlayotgan Nginx `server` blokini `sudo nginx -T` orqali toping va uning
   root hamda konfiguratsiyasini zaxiralang. Server Ubuntu Nginx 1.28.3 bilan
   javob bergan; `qurilma/nginx.conf` Docker tasviri uchun to‘liq namuna,
   Ubuntu serveridagi mavjud konfiguratsiyani ko‘rmasdan almashtirmang.
2. Mavjud `server` blokiga `qurilma/nginx.conf` dagi **`location /api/`** bo‘lagini
   qo‘shing. `location /` dan oldin yoki keyin turishi mumkin, chunki `/api/`
   aniqroq prefiksdir. So‘rov `https://okulist.ursu.uz` ga HTTPS/TLS bilan
   yuboriladi. `sudo nginx -t` muvaffaqiyatli bo‘lgach reload qiling.
3. Shu release bilan yaratilgan `dist/` fayllarini saytdagi amaldagi statik
   rootga o‘rnating; eski rootni oldin zaxiralang. `index.html` va nomi
   hashli yangi `assets` fayllari birga o‘rnatilishi kerak.
4. Tekshiring: `GET https://16-176-216-76.sslip.io/api/health` endi
   `application/json` qaytarishi kerak. Qurilma `POST /api/kiosk/bootstrap`
   endpointi ro‘yxatdan o‘tgan qurilma kaliti bilan HTTP 200 qaytarishi kerak.
   `401` bo‘lsa, klinikadagi iPadda logotipni 5 soniya bosib, admin sozlamasida
   haqiqiy qurilma ID, kalit va PINni kiriting. Kalitni statik buildga qo‘shmang.
5. iPadda sahifani yangilang. “Internet tayyor” holati, testni boshlash,
   natija saqlash va QR → Telegram PDF oqimini haqiqiy qurilmada tekshiring.

## 2026-11-30 deployment natijasi

Yuqoridagi o‘zgarishlar `16.176.216.76` serverida zaxira va avtomatik rollback
bilan joylandi. Nginx konfiguratsiyasi sintaksis tekshiruvidan o‘tdi.
Tashqi manzildan `GET /api/health` HTTP 200 JSON qaytardi; bosh sahifa yangi
`index-yHC-jIJd.js` buildini berdi; `GET /api/kiosk/bootstrap` HTTP 405 JSON
qaytardi. Oxirgisi API marshruti ishlayotganini ko‘rsatadi, chunki bootstrap
faqat POST so‘rovini qabul qiladi.

Zaxira: `/home/ubuntu/okulist-kiosk-release-20261130/backup/`.
Haqiqiy iPad kaliti bilan bootstrap, test, QR va Telegram PDF oqimi hali
qurilmada tekshirilishi kerak. Kalitni chatga yoki statik buildga kiritmang.
