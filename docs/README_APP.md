# BOUZPLAYSTATION - Rental PlayStation Privat (Localhost)

Aplikasi web manajemen rental PlayStation privat berbasis:
- Node.js + Express.js
- SQLite
- EJS + TailwindCSS + JavaScript (Fetch API)
- multer (upload foto)
- express-session (login master password)
- moment (kalkulasi waktu)

## Fitur Utama
1. Login privat dengan **master password** dan session lock.
2. Dashboard monitoring unit dengan timer persisten (berbasis `rental_end` di SQLite).
3. Polling status unit tiap 10 detik.
4. Alert waktu habis: kartu unit menjadi merah + alarm suara.
5. Manajemen customer + upload foto.
6. Keuangan fleksibel:
   - Otomatis dari rental selesai (pendapatan masuk)
   - Input manual uang masuk/keluar
   - Riwayat transaksi + ringkasan saldo kas
7. Penyimpanan foto lokal di folder `/uploads`.

## Struktur Folder
```bash
BOUZPLAYSTATION/
├── package.json
├── server.js
├── database.sqlite        # dibuat otomatis saat server jalan
├── uploads/               # dibuat otomatis saat server jalan
├── views/
│   ├── login.ejs
│   └── dashboard.ejs
└── docs/
    └── README_APP.md
```

## Cara Menjalankan
1. Install dependency:
   ```bash
   npm install
   ```

2. (Opsional) set master password custom:
   - Windows CMD:
     ```bash
     set MASTER_PASSWORD=kataSandiRahasia
     ```
   - Jika tidak di-set, default: `admin123`

3. Jalankan server:
   ```bash
   npm start
   ```

4. Buka browser:
   ```
   http://localhost:3000
   ```

## Endpoint Penting
- `GET /login` - halaman login
- `POST /login` - autentikasi sandi master
- `POST /logout` - logout session
- `GET /dashboard` - dashboard utama (protected)

API (protected):
- `POST /api/units` - tambah unit (+ foto)
- `POST /api/units/:id/start` - mulai sewa
- `POST /api/units/:id/finish` - selesai sewa (otomatis masuk keuangan)
- `GET /api/units/status` - polling status unit
- `POST /api/customers` - tambah customer (+ foto)
- `POST /api/finance/manual` - input transaksi manual

## Catatan
- Timer tetap berjalan walau browser ditutup karena acuan waktu tersimpan di DB (`rental_end`).
- Saat dashboard dibuka kembali, frontend menghitung ulang sisa waktu melalui API polling.
