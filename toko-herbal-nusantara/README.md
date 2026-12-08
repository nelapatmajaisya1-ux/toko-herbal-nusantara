# 🌿 Toko Herbal Nusantara — Sistem E-Commerce Multiuser

Aplikasi web toko online penjualan produk herbal Nusantara (jamu tradisional, madu hutan murni, minyak balur rempah, teh seduhan, dan kapsul ekstrak) dengan sistem multiuser (**Admin** dan **Pelanggan**). Dibangun menggunakan **HTML5, Tailwind CSS, dan Vanilla JavaScript (ES6+)** dengan penyimpanan berbasis **LocalStorage** sehingga dapat langsung di-host dan dijadikan link aktif melalui **GitHub Pages** tanpa memerlukan server backend.

---

## 📁 Struktur Folder Proyek

```text
toko-herbal-nusantara/
├── index.html                  # Storefront Pelanggan (Beranda, Katalog, Detail, Keranjang, Checkout, Pesanan, Profil, Wishlist)
├── login.html                  # Halaman Autentikasi Multiuser (Login Admin/Pelanggan, Registrasi, Reset Password)
├── admin.html                  # Dashboard & Operasional Admin (Produk, Varian, Stok, Pesanan, Pembayaran, Laporan, Log)
├── assets/
│   ├── css/
│   │   └── style.css           # Styling tema Herbal Nusantara, animasi UI, dan aturan cetak (@media print)
│   └── js/
│       ├── utils.js            # Formatter Rupiah & tanggal, sanitasi XSS, SHA-256 hash, toast alert, ekspor CSV
│       ├── db.js               # Skema database LocalStorage & seeder data awal Toko Herbal Nusantara
│       ├── auth.js             # Registrasi, login, rate limiter, reset password, dan proteksi halaman berbasis role
│       ├── store.js            # Logika katalog herbal, filter, keranjang, wishlist, checkout, dan ulasan pelanggan
│       └── admin.js            # Logika statistik dashboard, CRUD produk/varian, mutasi stok, verifikasi order, laporan
└── README.md                   # Dokumentasi sistem & panduan deploy ke GitHub Pages