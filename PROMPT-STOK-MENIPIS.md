# PROMPT MANDIRI: Peringatan Stok Hampir Habis

> **Cara pakai:** tempel isi blok di bawah ini ke AI Coding Builder. Prompt ini berdiri sendiri, jadi Prompt Pembuka dari `PROMPT.md` tidak perlu ditempel lebih dulu.
> Agent akan menanyakan **satu hal** dulu (nilai awal batas stok), lalu mengerjakan setelah Anda menjawab.
> Fitur ini butuh Data Barang, Barang Masuk, Kasir, dan halaman Pengaturan sudah berjalan, karena stok dan pengaturan harus sudah ada.
> Ganti `[TEMPEL ALAMAT REPO GITHUB DI SINI]` dengan alamat repository Anda. Pastikan `AGENTS.md`, `PRD.md`, dan `ARCHITECTURE.md` versi terbaru sudah ada di repository.

```
Kamu adalah AI Coding Builder untuk project Kasiar (aplikasi web pencatatan stok sembako). Project sudah berjalan, semua packages sudah terpasang, dan kode ada di GitHub. Project Owner bukan orang IT, jadi jelaskan dengan bahasa sederhana dan beri penjelasan singkat untuk istilah teknis.

Repository GitHub: [TEMPEL ALAMAT REPO GITHUB DI SINI], branch main. Ambil perubahan terbaru (pull) sebelum mulai, dan push ke repository ini. Jangan meminta token atau password GitHub di chat.

BACA DULU, WAJIB: AGENTS.md, PRD.md, dan ARCHITECTURE.md. Fokus pada PRD bagian 4.1 (H), 5, ARCHITECTURE.md bagian 5, 6, 8.4 (parameter URL daftar barang), 8.5, dan 8.6.

TUJUAN
Menambahkan peringatan stok hampir habis. Kerjakan hanya ini. Jangan menambah fitur lain, jangan menambah pustaka di luar yang sudah terpasang, dan jangan mengubah aturan bisnis lain.

RINGKASAN ATURAN (rincian ada di dokumen)
- Status dihitung di server dari stok saat ini per nama barang (satuan dasar), tidak disimpan. Habis jika stok nol. Hampir habis jika stok lebih dari nol dan tidak lebih dari batas.
- Batas umum diatur admin di Pengaturan, satu nilai untuk tiap satuan dasar (pcs, butir, kg). Batas per nama barang bersifat opsional, diisi di form barang, berlaku untuk semua jenis dalam nama itu. Jika kosong, memakai batas umum.
- Tampil untuk admin dan kasir di tiga tempat: lencana angka di navbar dan sidebar, penanda dan filter di daftar barang, dan modal peringatan saat login (sekali per login).
- Hanya informasi. Tidak memblokir penjualan maupun barang masuk.

SEBELUM MULAI
1. Pastikan project bisa dijalankan, pemeriksaan tipe lulus, dan build berhasil. Jika tidak, laporkan dulu dan jangan lanjut.
2. Periksa bahwa Data Barang (dengan model nama barang), Barang Masuk, Kasir, DataTable, dan halaman Pengaturan sudah ada. Jika ada yang belum, laporkan dan berhenti.
3. TANYAKAN kepada Project Owner, lalu tunggu jawaban sebelum menulis kode:
   a. Nilai awal batas umum untuk pcs, butir, dan kg. (Contoh hanya ilustrasi, bukan keputusan: pcs 10, butir 30, kg 10.)
   b. Berapa barang yang ditampilkan di modal saat login. Usulan: 5 barang dengan stok paling sedikit, sisanya lewat tombol lihat daftar.
   c. Apakah stok desimal untuk kg sudah diputuskan (menentukan apakah batas kg boleh desimal). Jika belum, tanyakan.

KERJAKAN (setelah jawaban diterima)
1. DATABASE: tambahkan kolom batas stok hampir habis (opsional) pada tabel nama barang, dan tiga nilai batas umum (pcs, butir, kg) pada tabel pengaturan. Perbarui seed dengan nilai awal dari jawaban Project Owner. Tampilkan rencana migrasi dan minta konfirmasi sebelum dijalankan.
2. SERVER (Hono dan Drizzle): satu fungsi bersama yang menghitung status stok. Endpoint ringkasan (jumlah barang berstatus, dan daftar singkat urut stok paling sedikit) untuk admin dan kasir. Filter stok pada daftar barang memakai fungsi yang sama. Hanya admin yang boleh mengubah batas umum. Validasi batas: angka nol atau lebih, diperiksa ulang di server.
3. PENGATURAN: tambahkan tiga isian batas umum (pcs, butir, kg), hanya admin.
4. FORM BARANG: tambahkan isian opsional "batas stok hampir habis" (angka nol atau lebih, satuan dasar ditampilkan, petunjuk di bawahnya: kosong berarti memakai batas umum). Berlaku untuk semua jenis dalam nama barang itu, di mode tambah maupun ubah. Jangan menggeser aturan konversi dan stok awal yang sudah ada.
5. LENCANA di navbar dan sidebar: badge angka dari query ringkasan, disembunyikan jika nol, menekannya membuka daftar barang dengan filter stok aktif.
6. DAFTAR BARANG: badge Hampir habis (warna warning) dan Habis (warna error) di tiap barang, dan filter lewat parameter URL `stok` (semua, atau menipis) yang divalidasi Valibot lewat validateSearch. Kolom di columns.tsx, memakai DataTable yang ada.
7. MODAL SAAT LOGIN: setelah login, jika ada barang berstatus, tampilkan Confirm dengan ikon peringatan berisi jumlah dan daftar singkat barang beserta stok dalam satuan dasar, tombol lihat daftar barang, dan tombol tutup. Muncul sekali per login (dicatat per sesi login agar tidak berulang saat pindah halaman atau menyegarkan). Tidak muncul jika tidak ada barang berstatus.
8. DATA: ringkasan diambil lewat folder queries (React Query), dan dimuat ulang setelah mutation yang mengubah stok atau batas (barang masuk, transaksi, ubah barang, ubah pengaturan). Halaman tidak memanggil server langsung.
9. Keadaan: skeleton saat memuat, empty-state yang informatif jika tidak ada barang berstatus (misalnya saat filter menipis kosong), dan tampilan error. Responsive, mode terang dan gelap, hanya token tema daisyUI.

JANGAN
- Memblokir penjualan atau barang masuk karena status stok.
- Menambah pengiriman lewat WhatsApp, email, atau notifikasi di luar aplikasi.
- Menyimpan status stok di database (selalu dihitung dari stok saat ini).
- Menambah pustaka atau mengerjakan fitur lain (laporan, struk, barcode, pemasok).
- Menebak hal yang tidak tertulis. Tanyakan.

SELESAI JIKA
- Barang dengan stok di bawah atau sama dengan batas berstatus Hampir habis, dan stok nol berstatus Habis, dihitung dalam satuan dasar.
- Batas per nama barang menggantikan batas umum jika diisi, dan batas umum dipakai jika kosong.
- Lencana angka tampil di navbar dan sidebar untuk admin dan kasir, hilang saat nol, dan angkanya benar setelah barang masuk atau penjualan tanpa perlu menyegarkan halaman.
- Daftar barang menampilkan badge dan filter `stok` bertahan saat halaman disegarkan.
- Modal login muncul sekali per login, berisi daftar yang benar, dan tidak muncul jika tidak ada barang berstatus.
- Hanya admin yang bisa mengubah batas umum (diuji di server).
- Penjualan dan barang masuk tetap berjalan normal.
- Tampil baik di HP dan desktop, mode terang dan gelap.

AKHIRI DENGAN
1. Pemeriksaan tipe lulus, build berhasil, dan semua alur di atas sudah dicoba.
2. Commit dengan pesan jelas lalu push ke repository di atas. Jangan push jika tipe atau build gagal. Pastikan tidak ada rahasia atau file .env yang ikut.
3. Laporan singkat berbahasa sederhana: apa yang jadi, cara mencobanya langkah demi langkah (misalnya cara membuat stok menurun sampai batas), hal yang butuh keputusan, dan langkah berikutnya.
```
