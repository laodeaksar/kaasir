import { useCallback, useMemo, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { createFileRoute } from '@tanstack/react-router'
import {
  Info,
  Package,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react'
import * as v from 'valibot'
import { Button } from '@/components/atoms/Button'
import { Skeleton } from '@/components/atoms/Skeleton'
import { EmptyState } from '@/components/molecules/EmptyState'
import { EntityFormShell } from '@/components/molecules/EntityFormShell'
import {
  CreatableSelectField,
  DateField,
  KarungMultiInputField,
  NumberField,
  PasswordField,
  PhoneField,
  RupiahField,
  SelectField,
  TextField,
} from '@/components/molecules/FormFields'
import type {
  CreatableSelectOption,
  KarungCreateRowValue,
  KarungStockEntryRowValue,
  SelectOption,
} from '@/components/molecules/FormFields'
import { HeaderButton } from '@/components/molecules/HeaderButton'
import { PageHeader } from '@/components/molecules/PageHeader'
import { Modal } from '@/components/organisms/Modal'
import {
  DataTable,
  DataTableSearch,
  DataTableToolbar,
  DateCell,
  QuantityUnitCell,
  RowActionsCell,
  RupiahCell,
  StatusBadgeCell,
  createDataTableColumnHelper,
} from '@/components/organisms/data-table'
import { useConfirm } from '@/lib/confirm'
import type { ConfirmVariant } from '@/lib/confirm'
import {
  formatDate,
  formatNumber,
  formatRupiah,
  toDateInputValue,
} from '@/lib/format'
import { evaluatePasswordStrength } from '@/lib/password-strength'
import {
  DEFAULT_PAGE_SIZE,
  createListSearchSchema,
} from '@/validators/search'

const ujiSearchSchema = createListSearchSchema({
  status: v.optional(
    v.fallback(v.picklist(['semua', 'aktif', 'nonaktif']), 'semua'),
    'semua',
  ),
})

export const Route = createFileRoute('/uji-komponen')({
  validateSearch: ujiSearchSchema,
  component: UjiKomponenPage,
})

interface MockProductRow {
  id: string
  nama: string
  satuan: 'kg' | 'butir' | 'rak' | 'pcs' | 'karung'
  hargaJual: number
  stok: number
  status: 'aktif' | 'nonaktif'
  diperbarui: string
  teleponCatatan: string
}

const SATUAN_OPTIONS: ReadonlyArray<SelectOption> = [
  { value: 'kg', label: 'kg (eceran)' },
  { value: 'butir', label: 'butir (telur eceran)' },
  { value: 'rak', label: 'rak (telur)' },
  { value: 'pcs', label: 'pcs' },
  { value: 'karung', label: 'karung (beras)' },
]

const INITIAL_MOCK_PRODUCTS: ReadonlyArray<MockProductRow> = [
  { id: '1', nama: 'Beras Medium Karung 50 kg', satuan: 'karung', hargaJual: 675000, stok: 12, status: 'aktif', diperbarui: '2026-11-28', teleponCatatan: '081234567890' },
  { id: '2', nama: 'Beras Medium Karung 25 kg', satuan: 'karung', hargaJual: 340000, stok: 18, status: 'aktif', diperbarui: '2026-11-28', teleponCatatan: '' },
  { id: '3', nama: 'Beras Premium Karung 10 kg', satuan: 'karung', hargaJual: 155000, stok: 24, status: 'aktif', diperbarui: '2026-11-27', teleponCatatan: '' },
  { id: '4', nama: 'Beras Premium Karung 5 kg', satuan: 'karung', hargaJual: 79000, stok: 30, status: 'aktif', diperbarui: '2026-11-27', teleponCatatan: '' },
  { id: '5', nama: 'Beras Eceran', satuan: 'kg', hargaJual: 14500, stok: 85, status: 'aktif', diperbarui: '2026-11-26', teleponCatatan: '' },
  { id: '6', nama: 'Telur Ayam Rak', satuan: 'rak', hargaJual: 56000, stok: 14, status: 'aktif', diperbarui: '2026-11-26', teleponCatatan: '' },
  { id: '7', nama: 'Telur Ayam Eceran', satuan: 'butir', hargaJual: 2000, stok: 120, status: 'aktif', diperbarui: '2026-11-26', teleponCatatan: '' },
  { id: '8', nama: 'Gula Pasir Curah', satuan: 'kg', hargaJual: 17500, stok: 60, status: 'aktif', diperbarui: '2026-11-25', teleponCatatan: '' },
  { id: '9', nama: 'Minyak Goreng Kemasan 1L', satuan: 'pcs', hargaJual: 18500, stok: 48, status: 'aktif', diperbarui: '2026-11-25', teleponCatatan: '' },
  { id: '10', nama: 'Tepung Terigu Segitiga', satuan: 'kg', hargaJual: 13000, stok: 40, status: 'aktif', diperbarui: '2026-11-24', teleponCatatan: '' },
  { id: '11', nama: 'Mi Instan Goreng', satuan: 'pcs', hargaJual: 3500, stok: 160, status: 'aktif', diperbarui: '2026-11-24', teleponCatatan: '' },
  { id: '12', nama: 'Mi Instan Kuah Soto', satuan: 'pcs', hargaJual: 3500, stok: 145, status: 'aktif', diperbarui: '2026-11-24', teleponCatatan: '' },
  { id: '13', nama: 'Kopi Bubuk Sachet', satuan: 'pcs', hargaJual: 2000, stok: 95, status: 'aktif', diperbarui: '2026-11-23', teleponCatatan: '' },
  { id: '14', nama: 'Garam Halus 250g', satuan: 'pcs', hargaJual: 3000, stok: 52, status: 'aktif', diperbarui: '2026-11-23', teleponCatatan: '' },
  { id: '15', nama: 'Kecap Manis Botol Kecil', satuan: 'pcs', hargaJual: 11000, stok: 27, status: 'aktif', diperbarui: '2026-11-22', teleponCatatan: '' },
  { id: '16', nama: 'Saus Sambal Sachet', satuan: 'pcs', hargaJual: 1500, stok: 80, status: 'aktif', diperbarui: '2026-11-22', teleponCatatan: '' },
  { id: '17', nama: 'Sabun Cuci Piring 400ml', satuan: 'pcs', hargaJual: 9500, stok: 22, status: 'aktif', diperbarui: '2026-11-21', teleponCatatan: '' },
  { id: '18', nama: 'Deterjen Bubuk 700g', satuan: 'pcs', hargaJual: 16500, stok: 19, status: 'aktif', diperbarui: '2026-11-21', teleponCatatan: '' },
  { id: '19', nama: 'Susu Kental Manis Kaleng', satuan: 'pcs', hargaJual: 13500, stok: 31, status: 'aktif', diperbarui: '2026-11-20', teleponCatatan: '' },
  { id: '20', nama: 'Teh Celup Kotak', satuan: 'pcs', hargaJual: 7500, stok: 36, status: 'aktif', diperbarui: '2026-11-20', teleponCatatan: '' },
  { id: '21', nama: 'Bawang Merah Eceran', satuan: 'kg', hargaJual: 38000, stok: 9, status: 'aktif', diperbarui: '2026-11-19', teleponCatatan: '' },
  { id: '22', nama: 'Bawang Putih Eceran', satuan: 'kg', hargaJual: 42000, stok: 7, status: 'aktif', diperbarui: '2026-11-19', teleponCatatan: '' },
  { id: '23', nama: 'Minyak Goreng Curah (Lama)', satuan: 'kg', hargaJual: 16000, stok: 0, status: 'nonaktif', diperbarui: '2026-11-15', teleponCatatan: '' },
  { id: '24', nama: 'Beras Pandan Wangi 25 kg', satuan: 'karung', hargaJual: 395000, stok: 5, status: 'aktif', diperbarui: '2026-11-18', teleponCatatan: '' },
  { id: '25', nama: 'Telur Bebek Eceran', satuan: 'butir', hargaJual: 3200, stok: 0, status: 'nonaktif', diperbarui: '2026-11-12', teleponCatatan: '' },
]

const sampleFormSchema = v.pipe(
  v.object({
    nama: v.pipe(
      v.string(),
      v.trim(),
      v.minLength(2, 'Nama barang minimal 2 karakter'),
    ),
    username: v.pipe(
      v.string(),
      v.trim(),
      v.minLength(3, 'Username minimal 3 karakter'),
    ),
    password: v.pipe(
      v.string(),
      v.minLength(1, 'Password wajib diisi'),
    ),
    satuan: v.pipe(
      v.string(),
      v.minLength(1, 'Satuan wajib dipilih'),
    ),
    jumlah: v.pipe(
      v.nullable(v.number()),
      v.check(
        (val): val is number => val !== null && val > 0,
        'Jumlah harus lebih dari nol',
      ),
    ),
    hargaJual: v.pipe(
      v.nullable(v.number()),
      v.check(
        (val): val is number => val !== null && val > 0,
        'Harga jual harus lebih dari Rp0',
      ),
    ),
    telepon: v.pipe(
      v.string(),
      v.trim(),
      v.check(
        (val) => val === '' || /^[0-9+\-\s]{8,16}$/.test(val),
        'Nomor telepon harus 8–16 angka',
      ),
    ),
    tanggal: v.pipe(
      v.string(),
      v.minLength(1, 'Tanggal wajib diisi'),
    ),
  }),
  v.forward(
    v.check(
      (input) =>
        evaluatePasswordStrength(input.password, input.username).isAcceptable,
      'Password terlalu lemah. Penuhi semua syarat wajib.',
    ),
    ['password'],
  ),
)

type SampleFormValues = {
  nama: string
  username: string
  password: string
  satuan: string
  jumlah: number | null
  hargaJual: number | null
  telepon: string
  tanggal: string
}

const columnHelper = createDataTableColumnHelper<MockProductRow>()

type DemoTableMode = 'data' | 'loading' | 'empty' | 'error'

function UjiKomponenPage() {
  if (!import.meta.env.DEV) {
    return (
      <EmptyState
        icon={<ShieldAlert className="size-6" aria-hidden="true" />}
        title="Halaman tidak tersedia"
        description="Halaman uji komponen hanya aktif saat mode pengembangan."
      />
    )
  }

  return <UjiKomponenContent />
}

function UjiKomponenContent() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()

  const [products, setProducts] = useState<ReadonlyArray<MockProductRow>>(
    INITIAL_MOCK_PRODUCTS,
  )
  const [tableMode, setTableMode] = useState<DemoTableMode>('data')
  const [modal, setModal] = useState<{
    open: boolean
    barang: MockProductRow | null
  }>({
    open: false,
    barang: null,
  })
  const [lastSubmittedInfo, setLastSubmittedInfo] = useState<string | null>(null)
  const [demoSelectedNameId, setDemoSelectedNameId] = useState('pn-beras')
  const [demoCreatedName, setDemoCreatedName] = useState('')
  const [demoKarungCreateRows, setDemoKarungCreateRows] = useState<
    Array<KarungCreateRowValue>
  >([
    { size: 50, sellPrice: 675000, initialStock: 3 },
    { size: 25, sellPrice: 340000, initialStock: 2 },
    { size: 10, sellPrice: null, initialStock: null },
    { size: 5, sellPrice: null, initialStock: null },
  ])
  const [demoKarungEntryRows, setDemoKarungEntryRows] = useState<
    Array<KarungStockEntryRowValue>
  >([
    { productId: 'k-50', size: 50, quantity: 3 },
    { productId: 'k-25', size: 25, quantity: 2 },
  ])

  const demoProductNameOptions: ReadonlyArray<CreatableSelectOption> = useMemo(
    () => [
      { value: 'pn-beras', label: 'Beras Medium', meta: 'Satuan dasar: kg · Stok: 150 kg' },
      { value: 'pn-telur', label: 'Telur Ayam', meta: 'Satuan dasar: butir · Stok: 120 butir' },
      { value: 'pn-mie', label: 'Mie Instan', meta: 'Satuan dasar: pcs · Stok: 36 pcs' },
    ],
    [],
  )

  const confirm = useConfirm()

  const openConfirm = useCallback(
    (
      variant: ConfirmVariant,
      opts?: {
        title?: string
        description?: string
        hideCancel?: boolean
        confirmLabel?: string
      },
    ) => {
      const defaults: Record<
        ConfirmVariant,
        {
          title: string
          description: string
          hideCancel?: boolean
          confirmLabel?: string
        }
      > = {
        warning: {
          title: 'Stok Tidak Mencukupi',
          description:
            'Beras Medium Karung 50 kg hanya tersedia 12 karung. Sesuaikan jumlah sebelum melanjutkan transaksi.',
          hideCancel: true,
          confirmLabel: 'Tutup',
        },
        danger: {
          title: 'Hapus Data Barang?',
          description:
            'Barang yang dipilih akan dihapus dari daftar. Pastikan barang tidak sedang digunakan.',
          confirmLabel: 'Ya, Hapus',
        },
        info: {
          title: 'Informasi Perubahan Harga',
          description:
            'Perubahan harga jual hanya berlaku untuk transaksi baru dan tidak mengubah riwayat transaksi sebelumnya.',
          hideCancel: true,
          confirmLabel: 'Mengerti',
        },
        confirm: {
          title: 'Simpan Transaksi Sekarang?',
          description:
            'Pastikan daftar barang dan total pembayaran sudah sesuai sebelum transaksi disimpan.',
          confirmLabel: 'Lanjutkan',
        },
      }

      const base = defaults[variant]
      void confirm({
        variant,
        title: opts?.title ?? base.title,
        description: opts?.description ?? base.description,
        hideCancel: opts?.hideCancel ?? base.hideCancel,
        confirmLabel: opts?.confirmLabel ?? base.confirmLabel,
      })
    },
    [confirm],
  )

  const openCreateModal = () => {
    setModal({ open: true, barang: null })
  }

  const openEditModal = (row: MockProductRow) => {
    setModal({ open: true, barang: row })
  }

  const closeModal = () => {
    setModal({ open: false, barang: null })
  }

  const filteredProducts = useMemo(() => {
    if (tableMode === 'empty') {
      return []
    }
    const qLower = search.q.toLowerCase()
    return products.filter((item) => {
      if (search.status !== 'semua' && item.status !== search.status) {
        return false
      }
      if (qLower && !item.nama.toLowerCase().includes(qLower)) {
        return false
      }
      return true
    })
  }, [products, search.q, search.status, tableMode])

  const totalItems = filteredProducts.length
  const totalPages = Math.max(1, Math.ceil(totalItems / DEFAULT_PAGE_SIZE))
  const currentPage = Math.min(search.halaman, totalPages)
  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * DEFAULT_PAGE_SIZE
    return filteredProducts.slice(start, start + DEFAULT_PAGE_SIZE)
  }, [filteredProducts, currentPage])

  const columns = useMemo(
    () => [
      columnHelper.accessor('nama', {
        header: 'Nama Barang',
        meta: { mobileRole: 'title' },
        cell: (info) => (
          <span className="font-medium text-base-content">{info.getValue()}</span>
        ),
      }),
      columnHelper.accessor('hargaJual', {
        header: 'Harga Jual',
        meta: { mobileRole: 'primary', align: 'right' },
        cell: (info) => <RupiahCell value={info.getValue()} />,
      }),
      columnHelper.accessor('stok', {
        header: 'Stok',
        meta: { mobileRole: 'detail', mobileLabel: 'Stok Saat Ini', align: 'right' },
        cell: (info) => (
          <QuantityUnitCell
            value={info.getValue()}
            unit={info.row.original.satuan}
          />
        ),
      }),
      columnHelper.accessor('status', {
        header: 'Status',
        meta: { mobileRole: 'detail', mobileLabel: 'Status' },
        cell: (info) => <StatusBadgeCell status={info.getValue()} />,
      }),
      columnHelper.accessor('diperbarui', {
        header: 'Diperbarui',
        meta: { mobileRole: 'detail', mobileLabel: 'Diperbarui' },
        cell: (info) => <DateCell value={info.getValue()} />,
      }),
      columnHelper.display({
        id: 'aksi',
        header: 'Aksi',
        meta: { mobileRole: 'actions', align: 'right' },
        cell: (info) => (
          <RowActionsCell>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openEditModal(info.row.original)}
              aria-label={`Ubah ${info.row.original.nama}`}
            >
              <Pencil className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Ubah</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-error hover:bg-error/10"
              onClick={() =>
                openConfirm('danger', {
                  title: `Hapus ${info.row.original.nama}?`,
                  description:
                    'Ini hanya simulasi pada halaman uji komponen. Data tidak benar-benar dihapus ke database.',
                })
              }
              aria-label={`Hapus ${info.row.original.nama}`}
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          </RowActionsCell>
        ),
      }),
    ],
    [openConfirm],
  )

  const updateSearch = (next: Partial<typeof search>) => {
    void navigate({
      search: (prev) => ({
        ...prev,
        ...next,
      }),
      replace: true,
    })
  }

  return (
    <div className="space-y-8 pb-10">
      <PageHeader
        title="Uji Komponen Bersama"
        description="Halaman sementara (khusus pengembangan) untuk memverifikasi semua komponen Tahap 1 pada mode terang/gelap serta layar HP/desktop."
        action={
          <HeaderButton
            icon={<Plus className="size-4" aria-hidden="true" />}
            onClick={openCreateModal}
          >
            Tambah Data (Modal)
          </HeaderButton>
        }
      />

      {/* 1. Ringkasan utilitas format */}
      <section className="rounded-box border border-base-300 bg-base-100 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-base-content">
            1. Utilitas Format (`lib/format.ts`)
          </h2>
          <p className="text-xs text-base-content/70 mt-0.5">
            Format uang bulat rupiah, angka, dan tanggal Bahasa Indonesia dengan angka sejajar (tabular).
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-box bg-base-200 p-3.5">
            <p className="text-xs text-base-content/60">Format Rupiah</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-base-content">
              {formatRupiah(675000)}
            </p>
          </div>
          <div className="rounded-box bg-base-200 p-3.5">
            <p className="text-xs text-base-content/60">Format Angka</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-base-content">
              {formatNumber(12500)} butir
            </p>
          </div>
          <div className="rounded-box bg-base-200 p-3.5">
            <p className="text-xs text-base-content/60">Format Tanggal</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-base-content">
              {formatDate('2026-11-28', 'long')}
            </p>
          </div>
        </div>
      </section>

      {/* 2. Modal & useConfirm */}
      <section className="rounded-box border border-base-300 bg-base-100 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-base-content">
            2. Modal & Konfirmasi (`useConfirm`)
          </h2>
          <p className="text-xs text-base-content/70 mt-0.5">
            Modal biasa muncul dari bawah di HP dan tengah di desktop. Modal konfirmasi selalu di tengah dengan ikon dan warna tema sesuai kondisi.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button variant="primary" onClick={openCreateModal}>
            Buka Modal Form (Tambah)
          </Button>
          <Button variant="warning" onClick={() => openConfirm('warning')}>
            Peringatan (Stok)
          </Button>
          <Button variant="danger" onClick={() => openConfirm('danger')}>
            Bahaya (Hapus)
          </Button>
          <Button variant="info" onClick={() => openConfirm('info')}>
            Informasi
          </Button>
          <Button variant="outline" onClick={() => openConfirm('confirm')}>
            Konfirmasi Biasa
          </Button>
        </div>
      </section>

      {/* 3. Form Fields & Password Strength */}
      <section className="rounded-box border border-base-300 bg-base-100 p-5 space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-base-content">
              3. Form Fields Reusable, Valibot, & Indikator Password
            </h2>
            <p className="text-xs text-base-content/70 mt-0.5">
              Fokuskan kolom password untuk melihat popover syarat (merah/hijau). Ketik password untuk melihat bar kekuatan Lemah, Sedang, atau Kuat.
            </p>
          </div>
        </div>

        {lastSubmittedInfo && (
          <div className="alert alert-success alert-soft text-sm flex items-center gap-2">
            <Info className="size-4 shrink-0" aria-hidden="true" />
            <span>{lastSubmittedInfo}</span>
          </div>
        )}

        <SampleEntityForm
          mode="create"
          onSuccess={(values) => {
            setLastSubmittedInfo(
              `Validasi Valibot lulus: ${values.nama} (${formatRupiah(values.hargaJual ?? 0)}, ${values.jumlah ?? 0} ${values.satuan}).`,
            )
          }}
        />
      </section>

      {/* 4. DataTable Reusable */}
      <section className="rounded-box border border-base-300 bg-base-100 p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-base-content">
              4. DataTable Reusable (20 Baris/Halaman + URL State)
            </h2>
            <p className="text-xs text-base-content/70 mt-0.5">
              Tampil sebagai tabel di desktop dan kartu di HP. Pencarian, filter status, dan nomor halaman tersimpan di URL.
            </p>
          </div>

          <div
            role="group"
            aria-label="Simulasi keadaan tabel"
            className="flex flex-wrap gap-1.5 rounded-box bg-base-200 p-1"
          >
            {(
              [
                { id: 'data', label: 'Berisi (25)' },
                { id: 'loading', label: 'Memuat' },
                { id: 'empty', label: 'Kosong' },
                { id: 'error', label: 'Error' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setTableMode(mode.id)}
                className={`btn btn-xs min-h-8 ${
                  tableMode === mode.id
                    ? 'btn-primary'
                    : 'btn-ghost text-base-content/75'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        <DataTable
          columns={columns}
          data={paginatedProducts}
          total={totalItems}
          page={currentPage}
          pageSize={DEFAULT_PAGE_SIZE}
          onPageChange={(nextPage) => updateSearch({ halaman: nextPage })}
          getRowId={(row) => row.id}
          isLoading={tableMode === 'loading'}
          isError={tableMode === 'error'}
          onRetry={() => setTableMode('data')}
          hasActiveSearch={search.q.length > 0 || search.status !== 'semua'}
          toolbar={
            <DataTableToolbar
              search={
                <DataTableSearch
                  value={search.q}
                  onChange={(q) => updateSearch({ q, halaman: 1 })}
                  placeholder="Cari nama barang..."
                  ariaLabel="Cari nama barang"
                />
              }
              filters={
                <div className="flex items-center gap-1 rounded-box bg-base-200 p-1">
                  {(
                    [
                      { value: 'semua', label: 'Semua' },
                      { value: 'aktif', label: 'Aktif' },
                      { value: 'nonaktif', label: 'Nonaktif' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        updateSearch({ status: opt.value, halaman: 1 })
                      }
                      className={`btn btn-xs min-h-8 ${
                        search.status === opt.value
                          ? 'btn-primary'
                          : 'btn-ghost text-base-content/75'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              }
            />
          }
          emptyState={{
            icon: <Package className="size-6" aria-hidden="true" />,
            title: 'Belum ada data barang',
            description:
              'Tambahkan barang pertama agar dapat mencatat barang masuk dan melayani kasir.',
            action: (
              <Button
                variant="primary"
                leftIcon={<Plus className="size-4" aria-hidden="true" />}
                onClick={openCreateModal}
              >
                Tambah Barang Pertama
              </Button>
            ),
          }}
          searchEmptyState={{
            onResetSearch: () =>
              updateSearch({ q: '', status: 'semua', halaman: 1 }),
          }}
        />
      </section>

      {/* 5. Empty State & Skeleton Varian Form */}
      <section className="rounded-box border border-base-300 bg-base-100 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-base-content">
            5. Skeleton Form & Empty State
          </h2>
          <p className="text-xs text-base-content/70 mt-0.5">
            Contoh tampilan skeleton untuk form dan empty-state terpisah.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Skeleton variant="form" rows={3} />
          <EmptyState
            icon={<Package className="size-6" aria-hidden="true" />}
            title="Belum ada riwayat barang masuk"
            description="Catat barang yang baru datang agar stok toko selalu sesuai."
            action={
              <Button variant="primary" onClick={openCreateModal}>
                Catat Barang Masuk
              </Button>
            }
          />
        </div>
      </section>

      {/* 6. Pilihan dengan Fungsi Tambah & Multi Input Karung */}
      <section className="rounded-box border border-base-300 bg-base-100 p-5 space-y-5">
        <div>
          <h2 className="text-base font-bold text-base-content">
            6. Pilihan Nama Barang (Creatable) & Multi Input Ukuran Karung
          </h2>
          <p className="text-xs text-base-content/70 mt-0.5">
            Komponen form reusable untuk model barang dua tingkat: pilih/tambah nama barang serta multi input ukuran karung untuk Tambah Barang dan Barang Masuk.
          </p>
        </div>

        <div className="max-w-lg">
          <CreatableSelectField
            label="Nama Barang (Pilihan dengan Fungsi Tambah)"
            options={demoProductNameOptions}
            selectedValue={demoSelectedNameId}
            createdLabel={demoCreatedName}
            hint={
              demoSelectedNameId
                ? `Terpilih ID: ${demoSelectedNameId}`
                : demoCreatedName
                  ? `Nama baru akan dibuat: "${demoCreatedName}"`
                  : 'Ketik nama baru (mis. Gula Pasir) untuk menguji tombol tambah.'
            }
            onSelectExisting={(val) => {
              setDemoSelectedNameId(val)
              setDemoCreatedName('')
            }}
            onCreateNew={(name) => {
              setDemoSelectedNameId('')
              setDemoCreatedName(name)
            }}
            onClear={() => {
              setDemoSelectedNameId('')
              setDemoCreatedName('')
            }}
          />
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <KarungMultiInputField
            mode="create-product"
            label="Multi Input Karung — Mode Tambah Barang"
            rows={demoKarungCreateRows}
            onChange={setDemoKarungCreateRows}
          />
          <KarungMultiInputField
            mode="stock-entry"
            label="Multi Input Karung — Mode Barang Masuk"
            rows={demoKarungEntryRows}
            onChange={setDemoKarungEntryRows}
          />
        </div>
      </section>

      {/* Modal Satu Form untuk Tambah dan Edit */}
      <Modal
        open={modal.open}
        onClose={closeModal}
        title={
          modal.barang ? 'Ubah Data Barang (Demo)' : 'Tambah Data Barang (Demo)'
        }
        description={
          modal.barang
            ? 'Form yang sama digunakan untuk mengubah data: kolom otomatis terisi data lama.'
            : 'Form yang sama digunakan untuk menambah data: seluruh kolom dimulai kosong.'
        }
      >
        <SampleEntityForm
          key={modal.barang?.id ?? 'create'}
          mode={modal.barang ? 'edit' : 'create'}
          initialData={modal.barang}
          onCancel={closeModal}
          onSuccess={(values) => {
            if (modal.barang) {
              const targetId = modal.barang.id
              setProducts((prev) =>
                prev.map((item) =>
                  item.id === targetId
                    ? {
                        ...item,
                        nama: values.nama,
                        satuan: values.satuan as MockProductRow['satuan'],
                        hargaJual: values.hargaJual ?? item.hargaJual,
                        stok: values.jumlah ?? item.stok,
                        diperbarui: values.tanggal,
                        teleponCatatan: values.telepon,
                      }
                    : item,
                ),
              )
              setLastSubmittedInfo(`Data "${values.nama}" berhasil diperbarui (simulasi).`)
            } else {
              const newItem: MockProductRow = {
                id: String(Date.now()),
                nama: values.nama,
                satuan: values.satuan as MockProductRow['satuan'],
                hargaJual: values.hargaJual ?? 0,
                stok: values.jumlah ?? 0,
                status: 'aktif',
                diperbarui: values.tanggal,
                teleponCatatan: values.telepon,
              }
              setProducts((prev) => [newItem, ...prev])
              setLastSubmittedInfo(`Data "${values.nama}" berhasil ditambahkan (simulasi).`)
            }
            closeModal()
          }}
        />
      </Modal>
    </div>
  )
}

function SampleEntityForm({
  mode,
  initialData,
  onCancel,
  onSuccess,
}: {
  mode: 'create' | 'edit'
  initialData?: MockProductRow | null
  onCancel?: () => void
  onSuccess: (values: SampleFormValues) => void
}) {
  const form = useForm({
    defaultValues: {
      nama: initialData?.nama ?? '',
      username: initialData ? 'kasir_toko' : '',
      password: initialData ? 'AmanSembako#2026' : '',
      satuan: initialData?.satuan ?? '',
      jumlah: initialData ? initialData.stok : (null as number | null),
      hargaJual: initialData ? initialData.hargaJual : (null as number | null),
      telepon: initialData?.teleponCatatan ?? '',
      tanggal: initialData?.diperbarui ?? toDateInputValue(),
    } satisfies SampleFormValues,
    validators: {
      onSubmit: sampleFormSchema,
    },
    onSubmit: async ({ value }) => {
      onSuccess(value)
    },
  })

  return (
    <EntityFormShell
      mode={mode}
      onSubmit={() => form.handleSubmit()}
      onCancel={onCancel}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <form.Field name="nama">
          {(field) => (
            <TextField
              field={field}
              label="Nama Barang"
              placeholder="Contoh: Beras Karung 25 kg"
              required
            />
          )}
        </form.Field>

        <form.Field name="satuan">
          {(field) => (
            <SelectField
              field={field}
              label="Satuan"
              options={SATUAN_OPTIONS}
              placeholder="Pilih satuan..."
              required
            />
          )}
        </form.Field>

        <form.Field name="hargaJual">
          {(field) => (
            <RupiahField
              field={field}
              label="Harga Jual"
              placeholder="Contoh: 15.000"
              required
            />
          )}
        </form.Field>

        <form.Field name="jumlah">
          {(field) => (
            <NumberField
              field={field}
              label="Jumlah / Stok"
              placeholder="Contoh: 10"
              min={1}
              required
            />
          )}
        </form.Field>

        <form.Field name="username">
          {(field) => (
            <TextField
              field={field}
              label="Username (untuk uji syarat password)"
              placeholder="Contoh: kasir1"
              required
            />
          )}
        </form.Field>

        <form.Subscribe selector={(state) => state.values.username}>
          {(username) => (
            <form.Field name="password">
              {(field) => (
                <PasswordField
                  field={field}
                  label="Password Akun"
                  placeholder="Minimal 8 karakter"
                  showStrength
                  username={username}
                  required
                />
              )}
            </form.Field>
          )}
        </form.Subscribe>

        <form.Field name="telepon">
          {(field) => (
            <PhoneField
              field={field}
              label="Nomor Telepon Pembeli"
              optional
            />
          )}
        </form.Field>

        <form.Field name="tanggal">
          {(field) => (
            <DateField
              field={field}
              label="Tanggal"
              required
            />
          )}
        </form.Field>
      </div>
    </EntityFormShell>
  )
}
