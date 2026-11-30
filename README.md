# Kasiar

Aplikasi web pencatatan stok, kasir penjualan, utang pembeli, dan laporan untuk toko sembako. Dirancang sederhana, nyaman dipakai di HP maupun komputer, berbahasa Indonesia, dan mendukung mode terang serta gelap.

> Nama aplikasi awal adalah **Kasiar** dan dapat diubah kapan saja oleh Admin melalui menu **Pengaturan**.

## Fitur Utama

### Menu Utama (Admin & Kasir)
- **Masuk (Login):** menggunakan *username* dan *password*, tanpa pendaftaran mandiri.
- **Kasir (Penjualan):** pilih barang dan jumlah, keranjang dihitung otomatis, dukungan pembayaran **Lunas** atau **Utang** (wajib pilih/tambah pembeli; nomor telepon opsional), peringatan otomatis & pemblokiran saat jumlah melebihi stok, stok berkurang otomatis secara atomik, serta riwayat transaksi.
- **Barang Masuk:** catat barang yang baru datang agar stok bertambah otomatis (tanpa pencatatan harga beli).
- **Data Barang:** kelola nama barang, satuan, harga jual (Rupiah bulat), dan stok saat ini. Satuan yang didukung: `kg`, `butir`, `rak`, `pcs`, dan `karung` (tiap ukuran karung maupun rak/butir dicatat sebagai barang terpisah tanpa konversi otomatis).
- **Utang & Pelunasan:** daftar pembeli yang berutang beserta total sisa utang yang dihitung otomatis dari catatan transaksi dan pembayaran, rincian barang yang diutang, serta pencatatan pembayaran cicilan hingga lunas (pembayaran melebihi sisa utang ditolak).

### Menu Khusus Admin
- **Laporan Harian & Bulanan (Hanya-Baca):**
  - Ringkasan total penjualan, penjualan Lunas vs Utang, pembayaran utang yang diterima pada periode, total sisa utang saat ini, dan aktivitas barang masuk (tanpa harga beli/laba).
  - Grafik batang penjualan harian pada **Laporan Bulanan** menggunakan TanStack Charts.
  - Tabel rincian: **Barang Terlaris**, **Barang Masuk**, dan **Stok Saat Ini**.
  - Batas pergantian hari dan bulan mengikuti zona waktu toko **WITA (`Asia/Makassar`, UTC+8)**.
- **Akun Kasir:** buat, ubah, nonaktifkan, dan aktifkan kembali akun kasir sesuai batas akun kasir aktif.
- **Pengaturan:** ubah nama aplikasi dan batas jumlah akun kasir aktif.

## Teknologi yang Digunakan

- **Frontend & Framework:** TanStack React Start, TanStack Redact, React 19, TypeScript
- **Data, Form, Tabel & Grafik:** TanStack React Query, TanStack React Form + Valibot, TanStack React Table, TanStack Charts
- **Tampilan:** Tailwind CSS v4, daisyUI v5 (tema `light` & `dark`), `lucide-react`
- **Backend & Autentikasi:** Hono (di dalam TanStack Start), Better Auth
- **Database:** PostgreSQL (Supabase) dengan Drizzle ORM
- **Kualitas Kode & Hosting:** Oxlint, Oxfmt, Vercel

## Cara Menjalankan Secara Lokal

### 1. Prasyarat
- Node.js (disarankan v20 atau lebih baru)
- Database PostgreSQL (misalnya dari [Supabase](https://supabase.com))

### 2. Pasang Dependensi
```bash
npm install
```

### 3. Konfigurasi Environment Variables
Salin file `.env.example` menjadi `.env`:
```bash
cp .env.example .env
```

Lalu isi nilai di dalam `.env` (jangan pernah mengunggah `.env` ke repositori):

| Variabel | Keterangan |
| --- | --- |
| `DATABASE_URL` | Connection string PostgreSQL (dari Supabase) |
| `BETTER_AUTH_SECRET` | Kunci rahasia acak minimal 32 karakter untuk sesi login |
| `BETTER_AUTH_URL` | Alamat aplikasi (lokal: `http://localhost:3000`, produksi: URL Vercel) |
| `ADMIN_USERNAME` | Username awal akun Admin untuk proses *seed* |
| `ADMIN_PASSWORD` | Password awal akun Admin (minimal 8 karakter, tidak mengandung username) |
| `ADMIN_NAME` | Nama tampilan Admin (bawaan: `Pemilik Toko`) |

### 4. Migrasi Database & Buat Akun Admin Awal
```bash
npm run db:migrate
npm run db:seed
```

### 5. Jalankan Server Pengembangan
```bash
npm run dev
```
Buka aplikasi di `http://localhost:3000` lalu masuk menggunakan kredensial Admin yang diatur pada `.env`.

## Perintah yang Tersedia

| Perintah | Kegunaan |
| --- | --- |
| `npm run dev` | Menjalankan server pengembangan di port `3000` |
| `npm run build` | Memeriksa tipe TypeScript dan membangun aplikasi untuk produksi |
| `npm run preview` | Menjalankan pratinjau hasil *build* produksi |
| `npm run typecheck` | Memeriksa tipe TypeScript (`tsc --noEmit`) |
| `npm run lint` | Memeriksa kualitas kode dengan Oxlint |
| `npm run format` | Merapikan format kode dengan Oxfmt |
| `npm run format:check` | Mengecek format kode tanpa mengubah file |
| `npm run db:generate` | Membuat file migrasi Drizzle dari perubahan skema |
| `npm run db:migrate` | Menjalankan migrasi database ke PostgreSQL |
| `npm run db:seed` | Membuat akun Admin pertama dan pengaturan awal aplikasi |
| `npm run db:studio` | Membuka Drizzle Studio untuk melihat isi database |

## Dokumen Proyek

- [`PRD.md`](./PRD.md) — Tujuan produk, alur pengguna, cakupan fitur, dan aturan bisnis.
- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — Struktur folder, skema database, pola API, dan standar komponen.
- [`AGENTS.md`](./AGENTS.md) — Panduan kerja dan konvensi kode untuk pengembangan aplikasi.
