# ARCHITECTURE: Aplikasi Web Pencatatan Stok Sembako

Dokumen ini menjelaskan rancangan teknis berdasarkan `PRD.md`. Fitur yang dikerjakan hanya fitur MVP di PRD bagian 4.1. Bagian bertanda `[...]` belum diputuskan dan tidak boleh diisi dengan tebakan.

## 1. Gambaran Umum

Satu proyek TanStack Start yang berisi tampilan (React dengan Redact) dan sisi server. API dibuat dengan Hono dan dipasang di dalam proyek yang sama. Data disimpan di PostgreSQL (Supabase) lewat Drizzle. Login ditangani Better Auth. Nama aplikasi dibaca dari pengaturan di database, bukan ditulis tetap di kode.

```
Browser (React / Redact)
   |  React Query (queries + mutations)
   v
Routes TanStack Start  --->  Hono API (/api/*)  --->  Drizzle  --->  PostgreSQL (Supabase)
   ^                              |
   |                              +--> Better Auth (sesi login)
   +--- context root: session + queryClient
```

Seluruh aplikasi di-host di Vercel (paket gratis).

## 2. Tech-Stack

| Lapisan | Teknologi |
|---|---|
| Kerangka aplikasi | TanStack React Start |
| Mesin tampilan | TanStack Redact |
| Form dan validasi | TanStack React Form + Valibot |
| Tabel | TanStack React Table |
| Data fetching | TanStack React Query |
| Grafik (bukan MVP) | TanStack Charts |
| Styling | Tailwind CSS + daisyUI |
| Ikon | lucide-react |
| Autentikasi | Better Auth |
| API | Hono (di dalam proyek Start) |
| ORM dan migrasi | Drizzle |
| Database | PostgreSQL di Supabase (hanya sebagai database) |
| Hosting | Vercel |

Catatan:
- Redact masih versi 0. Ikuti panduan setup Redact untuk TanStack Start di https://tanstack.com/redact/latest. Situs tersebut menyebut dependensi server perlu dibundel agar memakai runtime yang sama dengan aplikasi. Jika ada pustaka yang tidak cocok, laporkan ke Project Owner.
- Supabase **tidak** dipakai untuk login. Login memakai Better Auth.

## 3. Struktur Folder (Usulan)

Komponen memakai pola atomic dengan nama semantik. Struktur di bawah sudah disetujui Project Owner.

```
src/
  routes/                 # halaman (TanStack Start). Hanya menyusun tampilan,
                          # data diambil lewat folder queries
  queries/                # SATU-SATUNYA pintu akses data untuk routes
    products.ts           # query + mutation barang dan nama barang
    stock-entries.ts      # barang masuk
    sales.ts              # transaksi kasir
    customers.ts          # pembeli
    debts.ts              # utang dan pembayaran utang
    users.ts              # akun kasir (hanya admin)
    settings.ts           # pengaturan aplikasi (hanya admin yang mengubah)
    stock-alerts.ts       # ringkasan dan daftar stok hampir habis
  components/
    atoms/                # tombol, ikon, badge, input dasar, skeleton
    molecules/            # label + field, page-header, header-button, empty-state
    organisms/            # form barang, data-table, keranjang kasir, modal
    templates/            # kerangka halaman
  server/
    api/                  # aplikasi Hono (route per fitur)
    db/
      schema/             # definisi tabel Drizzle
      migrations/         # hasil migrasi
      seed/               # skrip pembuat akun admin pertama
    auth/                 # konfigurasi Better Auth
  validators/             # skema Valibot (dipakai form dan API)
  lib/                    # util umum (format rupiah, tanggal, kekuatan password)
```

## 4. Alur Data

1. **Router root** dibuat dengan `createRootRouteWithContext`. Context-nya berisi dua hal: **session** (data login) dan **queryClient** (pengelola cache React Query). Semua halaman mengakses keduanya dari context ini.
2. **Routes tidak memanggil server langsung.** Routes hanya memakai fungsi dari folder `queries` (query untuk membaca, mutation untuk menyimpan/ubah/hapus).
3. **Folder `queries`** memanggil Hono API. Setelah mutation berhasil, cache terkait di-invalidate agar daftar ikut diperbarui.
4. **Hono API** memeriksa sesi login, memvalidasi input dengan skema Valibot, lalu memanggil Drizzle.
5. **Skema Valibot yang sama** dipakai di form (sisi browser) dan di API (sisi server) agar aturan validasi tidak berbeda.

## 5. Model Data (Usulan)

Tabel akun dan sesi dikelola oleh Better Auth, termasuk username, password (disimpan aman), peran (admin atau kasir), dan status (aktif atau nonaktif). Tabel aplikasi:

| Tabel | Isi utama |
|---|---|
| product_names (nama barang) | nama (unik), satuan dasar (pcs, butir, atau kg), stok saat ini dalam satuan dasar (tidak boleh negatif), batas stok hampir habis (opsional, kosong berarti memakai batas umum). |
| products (barang) | product_name, jenis (pcs, butir, kg, dus, rak, karung), isi (konversi ke satuan dasar: 1 untuk pcs, butir, kg; bilangan bulat untuk dus dan rak; 50, 25, 10, atau 5 untuk karung), harga jual. Kombinasi product_name, jenis, dan isi unik. Harga beli tidak dicatat. |
| stock_entries (barang masuk) | product, jumlah (dalam jenis), isi saat itu, jumlah dasar, tanggal, dicatat oleh |
| customers (pembeli) | nama, nomor telepon (opsional) |
| sales (transaksi) | tanggal, total, status bayar (lunas/utang), customer (wajib jika utang), dicatat oleh |
| sale_items (isi transaksi) | sale, product, jumlah (dalam jenis), isi saat itu, jumlah dasar, harga saat transaksi |
| debt_payments (pembayaran utang) | customer, jumlah dibayar, tanggal, dicatat oleh |
| settings (pengaturan) | nama aplikasi (nilai awal: Kasiar), batas jumlah akun kasir (nilai awal: 1), batas stok hampir habis umum per satuan dasar (pcs, butir, kg; nilai awal belum ditentukan). Hanya satu baris. |

Keputusan yang disarankan:
- Simpan uang sebagai **bilangan bulat dalam rupiah**, bukan angka desimal, agar tidak ada selisih pembulatan.
- Harga per barang disalin ke `sale_items` saat transaksi, supaya perubahan harga di kemudian hari tidak mengubah riwayat.
- Stok disimpan **per nama barang** (`product_names`) dalam satuan dasar, bukan per barang. Jumlah dasar = jumlah × isi. Contoh: 3 dus isi 12 = 36 pcs, 3 karung 50 kg = 150 kg.
- `isi` dan jumlah dasar disalin ke `stock_entries` dan `sale_items` saat dicatat, supaya riwayat tidak berubah jika barang diubah.
- Satuan dasar diturunkan dari jenis: pcs dan dus menjadi pcs, butir dan rak menjadi butir, kg dan karung menjadi kg.
- [Apakah stok dan jumlah boleh desimal (misalnya kg eceran): belum ditentukan. Agent wajib bertanya.]
- Sisa utang **dihitung** dari total transaksi berstatus utang dikurangi total `debt_payments`, bukan disimpan sebagai angka terpisah.

## 6. Aturan Bisnis di Sisi Server

Aturan berikut harus ditegakkan di Hono API (bukan hanya di form):

- Barang masuk disimpan: stok nama barang bertambah sebesar jumlah × isi (satuan dasar).
- Transaksi disimpan: stok tiap nama barang berkurang sebesar jumlah × isi. Jika beberapa baris transaksi memakai nama barang yang sama, jumlah dasarnya dijumlahkan dulu sebelum dicek terhadap stok.
- Perubahan stok dan pencatatan transaksi/barang masuk dilakukan dalam **satu transaksi database**, sehingga tidak ada kondisi setengah tersimpan.
- Jumlah harus lebih dari nol.
- Barang baru: semua jenis dalam satu nama barang harus punya satuan dasar yang sama. Jenis dengan satuan dasar berbeda ditolak. Kombinasi nama, jenis, dan isi tidak boleh kembar. Isi dus dan rak berupa bilangan bulat lebih dari nol, ukuran karung hanya 50, 25, 10, atau 5. Semua diperiksa di server.
- Penjualan yang melebihi stok (termasuk stok nol) **ditolak** oleh API (tidak boleh dilanjutkan) dan memicu **peringatan** ke kasir. API mengembalikan stok yang tersedia dalam satuan dasar agar form bisa menampilkan peringatan.
- Hanya admin yang boleh membuat, mengubah, dan menonaktifkan akun kasir.
- Akun nonaktif ditolak saat login (sesi yang sedang aktif juga dicabut). Akun tidak dihapus agar riwayat transaksi tetap utuh.
- Batas jumlah kasir hanya menghitung akun kasir **aktif**. Pembuatan akun kasir baru dan pengaktifan kembali akun nonaktif ditolak jika batas sudah tercapai. [Perilaku saat batas diturunkan di bawah jumlah akun aktif yang ada: belum ditentukan. Agent wajib bertanya kepada Project Owner saat mengerjakan bagian ini]
- Hanya admin yang boleh mengubah pengaturan (nama aplikasi, batas jumlah kasir, dan batas stok hampir habis umum).
- Status stok dihitung **di server** dari stok saat ini dan tidak disimpan: **Habis** jika stok nol, **Hampir habis** jika stok lebih dari nol dan tidak lebih dari batas (batas nama barang jika diisi, jika tidak batas umum untuk satuan dasarnya). Endpoint ringkasan (jumlah dan daftar singkat) dan filter stok pada daftar barang memakai perhitungan yang sama, dan dapat diakses admin dan kasir.
- Password baru atau yang diubah (akun kasir dan seed) ditolak jika tingkatnya Lemah. Pemeriksaan diulang di server.
- Pembayaran utang tidak boleh melebihi sisa utang.
- Transaksi berstatus utang wajib punya pembeli.
- Semua endpoint selain login memerlukan sesi yang valid.

## 7. Autentikasi

- Better Auth mengelola akun dan sesi dengan login **username dan password**. Ikuti dokumentasi resmi Better Auth untuk dukungan username.
- Tidak ada pendaftaran mandiri. Akun kasir dibuat, diubah, dan dinonaktifkan oleh **admin** (pemilik toko).
- Akun admin pertama dibuat lewat **seed**: skrip database yang dijalankan sekali oleh developer. Username dan password awal admin tidak ditulis di repositori, tetapi dibaca dari environment variables. Seed juga mengisi pengaturan awal: nama aplikasi Kasiar dan batas kasir 1.
- Sesi dibaca di root router dan dibagikan lewat context.
- Kekuatan password dinilai oleh fungsi murni di `lib/` yang dipakai bersama oleh form (indikator dan popover), server (menolak password Lemah), dan seed. Aturannya ada di PRD bagian 5 (Aturan password). Form login tidak memeriksanya.
- Halaman selain login memerlukan sesi. Pengguna tanpa sesi diarahkan ke halaman login.
- Dua peran: **admin** dan **kasir**. Menu dan endpoint **Akun Kasir** hanya untuk admin, diperiksa di sisi server. Admin juga boleh memakai fitur kasir dan dapat mengaktifkan kembali akun yang nonaktif. Kasir tidak bisa mengganti password sendiri, hanya admin yang bisa mengubahnya.

## 8. Komponen UI Bersama

| Komponen | Perilaku |
|---|---|
| Modal | Satu komponen. Di HP muncul dari bawah (bottom), di desktop di tengah (middle). |
| Modal konfirmasi | Memakai modal yang sama, selalu di tengah di semua ukuran layar. Dipakai untuk konfirmasi aksi dan peringatan stok. Menampilkan ikon sesuai kondisi (lihat 8.2). |
| Form fields | Satu set kolom isian yang dipakai ulang di semua form. Jenis: teks, password, angka, rupiah, nomor telepon, pilihan, pilihan dengan fungsi tambah, multi input ukuran karung, dan tanggal. |
| Indikator kekuatan password | Bagian dari kolom password: bar bertingkat dan teks Lemah, Sedang, atau Kuat, berwarna token tema. Lihat 8.3. |
| Popover syarat password | Daftar syarat melayang di atas isian, merah jika belum terpenuhi dan hijau jika terpenuhi. Lihat 8.3. |
| Data-table | Satu komponen daftar untuk semua halaman: tabel di desktop, kartu di HP, pencarian dan halaman di URL. Lihat 8.4. |
| Form tambah/edit | Satu form untuk tambah dan edit. Kosong saat tambah, terisi saat edit. |
| page-header | Judul halaman yang seragam. |
| header-button | Tombol aksi utama halaman di dalam page-header (misalnya Tambah Barang, Catat Barang Masuk, Tambah Kasir, Simpan di Pengaturan). |
| Dark mode | Didukung lewat daisyUI, dengan toggle ringkas di navbar dan di sidebar. |
| Layout | Responsive (HP dan komputer). Navbar di atas dan sidebar untuk navigasi. Menu Akun Kasir dan Pengaturan hanya tampil untuk admin. |
| Peringatan stok | Ditampilkan di halaman Kasir saat jumlah melebihi stok, memakai modal konfirmasi (di tengah layar) berisi nama barang dan stok yang tersedia. Karena penjualan diblokir, hanya ada tombol untuk menutup. |
| Empty-state | Komponen reusable untuk daftar atau tabel kosong: ikon (lucide-react), judul, penjelasan singkat, dan tombol langkah berikutnya bila ada. |
| Loading-state | Skeleton (komponen skeleton daisyUI) untuk tabel, daftar, dan form saat data dimuat, dipicu oleh status pending React Query. |

### 8.1 Tema daisyUI

Warna dan gaya memakai dua tema daisyUI berikut, ditempatkan di file CSS utama Tailwind. Tema **light** menjadi default, tema **dark** dipakai untuk mode gelap (dan mengikuti preferensi sistem lewat `prefersdark`). Toggle di navbar dan sidebar mengalihkan antara keduanya. Jangan mengubah nilai warna atau menambah tema lain tanpa persetujuan Project Owner.

```css
@plugin "daisyui/theme" {
  name: "light";
  default: true;
  color-scheme: light;
  --color-base-100: oklch(100% 0 0);
  --color-base-200: oklch(98.5% 0.002 247);
  --color-base-300: oklch(93% 0.006 250);
  --color-base-content: oklch(27% 0.03 257);
  --color-primary: oklch(54% 0.21 262);
  --color-primary-content: oklch(98% 0.01 262);
  --color-secondary: oklch(55% 0.03 257);
  --color-secondary-content: oklch(98% 0.005 257);
  --color-accent: oklch(62% 0.17 255);
  --color-accent-content: oklch(98% 0.01 255);
  --color-neutral: oklch(37% 0.03 257);
  --color-neutral-content: oklch(98% 0.005 257);
  --color-info: oklch(62% 0.19 245);
  --color-info-content: oklch(98% 0.01 245);
  --color-success: oklch(64% 0.17 155);
  --color-success-content: oklch(98% 0.02 155);
  --color-warning: oklch(80% 0.16 80);
  --color-warning-content: oklch(28% 0.07 80);
  --color-error: oklch(60% 0.22 25);
  --color-error-content: oklch(98% 0.01 25);
  --radius-selector: 0.5rem;
  --radius-field: 0.5rem;
  --radius-box: 0.75rem;
  --size-selector: 0.25rem;
  --size-field: 0.25rem;
  --border: 1px;
  --depth: 0;
  --noise: 0;
}

@plugin "daisyui/theme" {
  name: "dark";
  prefersdark: true;
  color-scheme: dark;
  --color-base-100: oklch(22% 0.015 257);
  --color-base-200: oklch(17% 0.015 257);
  --color-base-300: oklch(29% 0.02 257);
  --color-base-content: oklch(92% 0.01 257);
  --color-primary: oklch(68% 0.19 262);
  --color-primary-content: oklch(98% 0.01 262);
  --color-secondary: oklch(70% 0.03 257);
  --color-secondary-content: oklch(98% 0.005 257);
  --color-accent: oklch(74% 0.16 255);
  --color-accent-content: oklch(15% 0.04 255);
  --color-neutral: oklch(45% 0.03 257);
  --color-neutral-content: oklch(95% 0.005 257);
  --color-info: oklch(72% 0.16 245);
  --color-info-content: oklch(18% 0.03 245);
  --color-success: oklch(72% 0.16 155);
  --color-success-content: oklch(18% 0.04 155);
  --color-warning: oklch(82% 0.16 80);
  --color-warning-content: oklch(22% 0.07 80);
  --color-error: oklch(70% 0.2 25);
  --color-error-content: oklch(98% 0.01 25);
  --radius-selector: 0.5rem;
  --radius-field: 0.5rem;
  --radius-box: 0.75rem;
  --size-selector: 0.25rem;
  --size-field: 0.25rem;
  --border: 1px;
  --depth: 0;
  --noise: 0;
}
```

### 8.2 Ikon Modal Konfirmasi

Modal konfirmasi menampilkan ikon di bagian atas yang menyesuaikan kondisi. Kondisi dikirim lewat satu properti (variant) pada komponen modal konfirmasi, tidak ditulis ulang di tiap halaman. Warna ikon mengikuti warna tema.

| Kondisi | Contoh pemakaian | Ikon (lucide-react) | Warna tema |
|---|---|---|---|
| Peringatan | Stok tidak cukup, menonaktifkan akun | Segitiga peringatan (TriangleAlert) | warning |
| Bahaya | Menghapus data | Tempat sampah (Trash2) | error |
| Informasi | Pesan netral | Info | info |
| Konfirmasi biasa | Pertanyaan "lanjutkan?" | Tanda tanya (CircleHelp) | primary |

Nama ikon mengikuti versi lucide-react yang terpasang. Jika nama berubah, pilih ikon yang setara.

### 8.3 Indikator dan Popover Password

Kolom password (di form akun kasir) menampilkan indikator kekuatan dan popover syarat. Aturan lengkapnya ada di PRD bagian 5 (Aturan password). Penilaian dilakukan oleh satu fungsi murni di `lib/` (menerima password dan username, mengembalikan tingkat Lemah, Sedang, atau Kuat serta status tiap syarat). Fungsi yang sama dipakai oleh form, server, dan seed.

**Indikator kekuatan:** bar bertingkat dan teks **Lemah**, **Sedang**, atau **Kuat**, berwarna token tema (error, warning, success). Tampil saat pengguna mulai mengetik.

**Popover syarat:** daftar melayang di atas isian, muncul saat isian difokuskan dan tertutup saat fokus pindah. Tiap syarat memakai ikon dan teks (tidak hanya warna): merah dengan ikon silang jika belum terpenuhi, hijau dengan ikon centang jika terpenuhi.

| Label di popover | Jenis |
|---|---|
| Minimal 8 karakter | Wajib |
| Tidak sama dengan atau mengandung username | Wajib |
| Kombinasi huruf besar dan huruf kecil | Disarankan |
| Mengandung angka | Disarankan |
| Mengandung simbol | Disarankan |
| 12 karakter atau lebih | Disarankan |

Form login tidak menampilkan indikator maupun popover.

### 8.4 Data-Table Reusable

Satu komponen `DataTable` (organism) dipakai oleh **semua halaman daftar**. Dibangun di atas TanStack React Table. Halaman hanya mendefinisikan **kolom** (di file `columns.tsx` pada folder fitur itu) dan **sumber data** (dari folder `queries`). Jangan membuat tabel sendiri per halaman.

| Bagian | Fungsi |
|---|---|
| `DataTable` | Mode server-side (pembagian halaman dan pencarian dikerjakan server). Tampil sebagai **tabel di desktop** dan **kartu di HP**. |
| `DataTablePagination` | Kontrol halaman: sebelumnya, berikutnya, nomor halaman, dan total data. |
| `DataTableSearch` | Kolom pencarian dengan jeda ketik (debounce) agar server tidak dipanggil di setiap ketukan. |
| `DataTableToolbar` | Wadah di atas daftar: pencarian, filter (bila ada), dan aksi tambahan. |
| `DataTableStates` | Skeleton saat memuat, empty-state saat kosong, dan tampilan error dengan tombol coba lagi. |
| `cells` | Sel siap pakai: rupiah, tanggal, badge status (aktif atau nonaktif, Lunas atau Utang), angka dengan satuan, dan aksi baris. |

**Aturan:**
- **Server-side:** server mengembalikan satu halaman data beserta total. Ukuran halaman **20 baris**.
- **State di URL:** pencarian (`q`), `halaman`, dan filter lain (misalnya `status`) disimpan sebagai parameter alamat dan divalidasi dengan skema Valibot lewat `validateSearch` TanStack Router. Nilainya bertahan saat halaman disegarkan. Mengubah pencarian atau filter mengembalikan ke halaman 1.
- **Data lewat `queries`:** komponen tidak memanggil server. Setelah mutation berhasil, daftar dimuat ulang.
- **Tampilan HP:** tiap baris menjadi kartu. Definisi kolom menandai kolom mana yang menjadi judul kartu dan nilai utama, detail lain tampil kecil di bawahnya, aksi di pojok kartu.
- **Keadaan:** memuat memakai skeleton (varian baris tabel di desktop dan kartu di HP). Kosong memakai empty-state dengan dua pesan berbeda: belum ada data (dengan tombol tambah bila relevan) dan hasil pencarian kosong. Gagal memakai tampilan error.
- Hanya token tema daisyUI, tanpa warna tetap.

**Parameter URL per halaman:**

| Halaman | Parameter |
|---|---|
| Akun Kasir | `q`, `halaman`, `status` (aktif, nonaktif, semua) |
| Barang | `q`, `halaman`, `stok` (semua, atau menipis) |
| Riwayat Barang Masuk | `q` (nama barang), `halaman` |
| Riwayat Transaksi | `halaman` |
| Utang | `q` (nama pembeli), `halaman`, `status` (belum lunas sebagai bawaan, atau semua), `pembeli` (pembeli yang sedang dibuka) |

Filter lain hanya ditambah jika diminta Project Owner.

### 8.5 Form Tambah Barang

Satu form untuk tambah dan edit, ditampilkan di dalam `Modal`. Aturan bisnisnya ada di PRD bagian 4.1 (B). Tiap barang adalah kombinasi **nama barang**, **jenis**, dan **isi**. Stok disimpan per nama barang dalam satuan dasar.

| Isian | Jenis kolom | Perilaku |
|---|---|---|
| Nama barang | Pilihan dengan fungsi tambah | Memilih nama dari daftar, atau mengetik nama baru lalu menambahkannya. Nama baru dibuat bersamaan dengan barang saat form disimpan (satu proses atomik). |
| Jenis barang | Pilihan | pcs, butir, kg, dus, rak, karung. Jika nama yang dipilih sudah punya barang, jenis dengan satuan dasar berbeda tidak bisa dipilih. |
| Isi per dus | Angka bulat lebih dari nol | Muncul hanya jika jenis dus. Satuan dasar: pcs. |
| Isi per rak | Angka bulat lebih dari nol | Muncul hanya jika jenis rak. Satuan dasar: butir. |
| Jumlah dus atau jumlah rak (stok awal) | Angka bulat nol atau lebih | Muncul hanya di mode tambah, di bawah isi per dus atau isi per rak. Di bawahnya tampil hasil konversi langsung (jumlah × isi dalam satuan dasar, misalnya "3 dus × 12 = 36 pcs"). |
| Multi input ukuran karung | Daftar baris | Muncul hanya jika jenis karung (mode tambah). Satu baris tetap untuk tiap ukuran (50, 25, 10, 5 kg). Tiap baris berisi harga jual per karung dan jumlah karung (stok awal). Baris yang tidak diisi diabaikan. Satuan dasar: kg. |
| Harga jual | Rupiah | Harga untuk satu satuan jenis itu (misalnya harga per dus). Untuk karung, harga jual ada di tiap baris ukuran. |
| Batas stok hampir habis | Angka nol atau lebih (opsional) | Berlaku untuk semua jenis dalam nama barang itu, dalam satuan dasar. Kosong berarti memakai batas umum. Lihat 8.6. |

**Perilaku tambahan:**
- Saat jenis berganti, isian isi atau ukuran yang tidak relevan disembunyikan dan nilainya dikosongkan.
- **Mode tambah dengan jenis dus atau rak:** jumlah dus atau rak menjadi stok awal. Saat disimpan, jumlah × isi (dalam satuan dasar) dicatat sebagai catatan barang masuk bertanggal hari ini, dalam satu proses atomik dengan pembuatan barang. Jumlah boleh nol. Hasil konversi di layar hanya tampilan, dan dihitung ulang di server.
- **Mode tambah dengan jenis karung:** satu kali simpan membuat satu barang untuk tiap baris yang diisi (semuanya di bawah nama barang yang sama), dalam satu proses atomik. Baris dianggap diisi jika harga jual terisi. Jumlah karung (bilangan bulat, nol atau lebih) menjadi stok awal dan dicatat sebagai catatan barang masuk bertanggal hari ini (jumlah × ukuran, dalam kg). Minimal satu baris harus diisi.
- **Mode ubah:** satu form hanya mengubah satu barang, jadi multi input dan kolom jumlah stok awal tidak dipakai.
- **Form barang masuk dengan jenis karung:** komponen multi input yang sama menampilkan satu baris untuk tiap ukuran yang sudah terdaftar pada nama itu (hanya jumlah, tanpa harga). Baris dengan jumlah kosong diabaikan. Satu kali simpan membuat satu catatan barang masuk per baris yang diisi, dengan tanggal yang sama, dalam satu proses atomik. Tampilkan hasil konversi per baris dan totalnya (misalnya "3 × 50 kg = 150 kg", total 200 kg).
- Multi input dibuat sebagai komponen form reusable (tampilan baris per ukuran) dan dipakai oleh kedua form.
- Tampilkan petunjuk konversi di bawah isian, misalnya "1 dus = 12 pcs" atau "1 karung = 50 kg".
- Label barang di seluruh aplikasi memakai format: nama, jenis, lalu isi atau ukuran (misalnya "Mie Instan dus isi 12 pcs", "Beras karung 25 kg", "Telur butir").
- Daftar barang menampilkan tiap barang (label dan harga jual) beserta stok nama barang itu dalam satuan dasar.
- Form barang masuk dan kasir menampilkan hasil konversi sebelum disimpan (misalnya "3 dus × 12 = 36 pcs").
- [Belum ditentukan: apakah nama, jenis, dan isi boleh diubah setelah barang punya riwayat. Agent wajib bertanya.]

### 8.6 Peringatan Stok Hampir Habis

Aturan lengkap ada di PRD bagian 4.1 (H). Satu sumber perhitungan di server dipakai oleh semua tempat tampil, untuk admin dan kasir. Status tidak disimpan, selalu dihitung dari stok saat ini.

| Tempat | Komponen | Perilaku |
|---|---|---|
| Navbar dan sidebar | Badge angka (daisyUI) | Jumlah nama barang berstatus Hampir habis atau Habis. Disembunyikan jika nol. Menekannya membuka daftar barang dengan filter `stok` aktif. |
| Daftar barang | Badge status dan filter | Badge **Hampir habis** (warna warning) dan **Habis** (warna error) di tiap barang. Filter lewat parameter URL `stok` (semua, atau menipis yang mencakup Hampir habis dan Habis). |
| Setelah login | `Confirm` ikon peringatan | Muncul sekali per login (dicatat per sesi login agar tidak berulang saat pindah halaman atau menyegarkan). Berisi jumlah dan daftar singkat barang beserta stok dalam satuan dasar (usulan 5 barang dengan stok paling sedikit), tombol lihat daftar barang, dan tombol tutup. Tidak muncul jika tidak ada barang berstatus. |

**Pengaturan batas:**
- **Batas umum:** tiga isian di halaman Pengaturan (pcs, butir, kg), hanya admin. [Nilai awal belum ditentukan]
- **Batas per nama barang:** isian opsional di form barang (angka nol atau lebih, satuan dasar ditampilkan). Petunjuk di bawah isian: kosong berarti memakai batas umum. Berlaku untuk semua jenis dalam nama barang itu, dan dipakai baik di mode tambah maupun ubah.

**Data:** ringkasan (jumlah dan daftar singkat) diambil lewat query di folder `queries` (React Query) dan dimuat ulang setelah mutation yang mengubah stok atau batas (barang masuk, transaksi, ubah barang, ubah pengaturan). Peringatan hanya informasi dan tidak memblokir penjualan atau barang masuk.

## 9. Konfigurasi dan Lingkungan

Variabel lingkungan (environment variables) yang dibutuhkan, diisi lewat pengaturan Vercel dan file lokal yang **tidak** masuk repositori:
- URL koneksi database Supabase (PostgreSQL)
- Kunci rahasia dan alamat dasar untuk Better Auth

Nama variabel pasti mengikuti dokumentasi Drizzle dan Better Auth. Rahasia tidak boleh ditulis di kode atau dokumen.

## 10. Deployment

- Hosting di Vercel (paket gratis). Ketentuan paket gratis Vercel untuk pemakaian komersial perlu dicek Project Owner sebelum dipakai di toko.
- Database di Supabase (paket gratis). Cek kuota dan kebijakan proyek tidak aktif di situs resmi Supabase.
- Migrasi database dijalankan lewat Drizzle sebelum rilis.

## 11. Di Luar Cakupan MVP

Cetak struk, pengingat WhatsApp, laporan dan grafik (TanStack Charts), hak akses lebih rinci selain admin dan kasir, barcode, data pemasok. Lihat PRD bagian 4.2.

## 12. Pertanyaan Terbuka

- [ ] Perilaku saat batas jumlah kasir diturunkan di bawah jumlah akun aktif yang ada
- [ ] Stok awal barang baru untuk jenis pcs, butir, dan kg, hapus barang yang punya riwayat, ubah jenis atau isi setelah ada riwayat, ubah atau hapus nama barang, dan jumlah desimal (kg eceran)
- [ ] Nilai awal batas stok hampir habis umum (pcs, butir, kg) dan jumlah barang yang tampil di modal login
- [ ] Kecocokan seluruh pustaka dengan Redact (diuji saat setup)
