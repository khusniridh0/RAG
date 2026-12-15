# Setup Frontend (`RAG/frontend`)

Panduan setup awal sebelum membangun halaman aplikasi.

## Ketentuan Project
- **Framework**: React + Vite (tetap menggunakan **JavaScript / `.jsx`**, tanpa TypeScript).
- **Package Manager**: `pnpm`.
- **UI Library**: `shadcn/ui` dengan preset `bfEOzwgOA` ([referensi](https://ui.shadcn.com/create?preset=bfEOzwgOA) dari `.agent/note.md`).
- **Aturan Komponen**: Selalu instal komponen `shadcn/ui` melalui CLI resmi (`pnpm dlx shadcn@latest add <nama-komponen>`), jangan membuat file komponen shadcn secara manual (lihat `.agent/rules.md`).
- **Tahap Awal**: Fokus pada setup environment & UI dengan data mock terlebih dahulu (belum integrasi backend/API dan belum membuat halaman aplikasi penuh).

---

## Langkah-langkah Setup

### 1. Instal Tailwind CSS v4
Pasang `tailwindcss` dan plugin Vite resminya:

```bash
pnpm add tailwindcss @tailwindcss/vite
```

### 2. Konfigurasi Path Alias (`@/*`)
Buat file `jsconfig.json` di root project agar editor dan `shadcn` CLI mengenali alias `@/`:

```json
{
  "compilerOptions": {
    "baseUrl": ".",
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["src"]
}
```

### 3. Konfigurasi `vite.config.js`
Tambahkan plugin `tailwindcss()` dan resolve alias `@` (menggunakan `fileURLToPath` karena `package.json` memakai `"type": "module"`):

```js
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
```

### 4. Siapkan Entry CSS (`src/index.css`)
Ganti isi `src/index.css` bawaan template Vite dengan import Tailwind CSS v4 agar `shadcn init` dapat mendeteksi CSS entry point dengan benar:

```css
@import "tailwindcss";
```

*(File `src/App.css` bawaan starter dapat dibersihkan atau dihapus saat halaman mulai dibangun.)*

### 5. Inisialisasi `shadcn/ui` dengan Preset
Jalankan CLI `shadcn` dengan preset `bfEOzwgOA`:

```bash
pnpm dlx shadcn@latest init --preset bfEOzwgOA
```

Jika diminta memilih konfigurasi saat init:
- **TypeScript**: Pilih **No** (atau pastikan `"tsx": false` di `components.json` setelah init selesai agar komponen ter-generate sebagai `.jsx` / `.js`).
- **CSS file**: `src/index.css`.
- **Import alias**: `@/*`.

Pastikan isi `components.json` memuat `"tsx": false` dan `"rsc": false`, serta alias mengarah ke `@/components`, `@/components/ui`, `@/lib/utils`, `@/hooks`.

### 6. Cek Hasil Setup & Verifikasi
Setelah init selesai, lakukan uji coba pemasangan komponen dasar via CLI (contoh `button`) serta pastikan lint dan build berjalan tanpa error:

```bash
pnpm dlx shadcn@latest info --json
pnpm lint
pnpm build
```

---

## Catatan untuk Tahap Berikutnya (Setelah Setup)
- Penambahan komponen `shadcn/ui` dan pola **AI Elements** (seperti `chat`, `message`, `message-scroller`, `trace`, `code-block`, `prompt-input`, `sources`, dll. di `.agent/note.md`) dilakukan lewat `pnpm dlx shadcn@latest add ...` sesuai kebutuhan halaman.
- Jika nantinya merender markdown / streaming response, tambahkan `typeset.css` dan import setelah `@import "tailwindcss";` sesuai catatan `shadcn/typeset` di `.agent/note.md`.
- Data sementara menggunakan mock data di sisi frontend sebelum dihubungkan ke backend RAG.
