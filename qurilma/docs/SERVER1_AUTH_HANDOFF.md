# Server 1 operatoriga: kiosk autentifikatsiyasini yakunlash

**2026-11-30 holati.** Qurilma serveri `16.176.216.76` dagi Nginx `/api/`
so‘rovlarini `https://okulist.ursu.uz` ga uzatyapti. Tashqi `GET /api/health`
HTTP 200 JSON, `POST /api/kiosk/bootstrap` maxfiy kalitsiz HTTP 401 JSON.
Foydalanuvchi sahifada **“Qurilma ID yoki kaliti mos emas”** xabarini ko‘rdi.
Demak tarmoq yo‘li tuzatilgan, endi qurilma autentifikatsiyasi kerak.

Asosiy API serveri operatori:

1. `kiosk-01` qurilmasi `kiosk_devices` jadvalida borligi va `is_active`
   qiymati yoqilganini tekshirsin. Mavjud `api_key_hash`ni chatga yubormasin.
2. Amaldagi qurilma kaliti ma’lum bo‘lsa, uni klinika iPadidagi yashirin
   admin sozlamasiga (`Okulist AI` logotipini 5 soniya bosish) **lokal** kiritsin.
   API URL maydoni bo‘sh, ID `kiosk-01`, so‘ng haqiqiy kalit va admin PIN.
3. Kalit yo‘qolgan bo‘lsa, Server 1 da qurilma kalitini yangi tasodifiy
   qiymatga xavfsiz almashtirsin va yangi qiymatni faqat qurilmaga kiritsin.
   Uni statik JavaScript buildga, Gitga yoki chatga qo‘shmasin.
4. `POST /api/kiosk/bootstrap` qurilmada HTTP 200 bo‘lishini, so‘ng test
   sessiyasi, natija, QR va Telegram PDF oqimini tekshirsin.

`Qurilma server/Okulist Qurilma.pem` faqat qurilma serveri uchun ishladi;
u `3.26.70.60` da `ubuntu` va `ec2-user` hisoblariga rad etildi. Shu sabab
Server 1 dagi kalitni bu PEM yordamida biz tomondan moslashtirib bo‘lmadi.
