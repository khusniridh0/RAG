- Gunakan ripgrep (rg) untuk mencari teks berdasarkan kata kunci di direktori target. 
    (mis: rg -i --hidden "AI Elements" .agent)

- Selalu instal komponen shadcn melalui CLI sesuai dokumentasi resmi dan jangan membuatnya sendiri secara manual.
    (mis: pnpm dlx shadcn@latest add badge)

- Naming Conventions:
    * Nama folder & file: gunakan kebab-case (mis: `dashboard.jsx`, `button-primary.jsx`, `user-profile/`).
    * Functional Component: gunakan PascalCase (mis: `Dashboard`, `ButtonPrimary`).
    * Custom Hooks: diawali `use` dengan format camelCase (mis: `useAuth`, `useUserData`).
    * Event Handler: diawali `handle` dengan format camelCase (mis: `handleClick`, `handleInputChange`).
    * Variabel, state, & props: gunakan camelCase (mis: `namaLengkap`, `isLoading`, `userData`).
    * Konstanta global / konfigurasi tetap: gunakan SCREAMING_SNAKE_CASE (mis: `BASE_URL`, `MAX_RETRY`).
    * Key pada object data / payload API: gunakan snake_case (mis: `nama_lengkap`, `created_at`).
    * Variabel/parameter tidak terpakai atau internal helper: tambahkan leading underscore dengan camelCase (mis: `_namaLengkap`, `_event`).

- Arsitektur & Gaya Penulisan Kode (Code Style):
    * Atomic Design Structure: Susun komponen UI secara bertingkat ke dalam folder `atoms/`, `molecules/`, `organisms/`, `templates/`, dan `pages/` (komponen bawaan `shadcn` berada di `components/ui/` sebagai base atoms).
    * Modularitas (DRY): Fungsi, logika, atau konstanta yang digunakan lebih dari 2 kali wajib diekstrak menjadi modul terpisah ke dalam folder `utils/`, `hooks/`, atau `constants/`.
    * Keringkasan Baris (Concise Code): Utamakan penulisan satu baris (seperti `early return`, *arrow function* implisit, atau *ternary* sederhana) selama tidak mengorbankan keterbacaan kode; hindari *nested ternary*.
    * Pemisahan Logika (Separation of Concerns): Pisahkan logika kompleks atau pemanggilan API ke dalam *Custom Hooks* agar komponen tetap bersih dan fokus pada rendering UI.
    * Urutan Struktur Komponen: Susun isi file komponen secara konsisten: `Imports` → `Constants` → `Hooks & State` → `Handlers` → `JSX Return`.