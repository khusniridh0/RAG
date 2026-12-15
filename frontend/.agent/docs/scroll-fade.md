# Shadcn Scroll Fade Utilities Reference

Dokumentasi dan panduan implementasi CSS utility `scroll-fade` (berdasarkan [ui.shadcn.com/docs/utils/scroll-fade](https://ui.shadcn.com/docs/utils/scroll-fade)).

---

## 1. Konsep & Cara Kerja

Utility `scroll-fade` menggunakan:
1. **CSS Masking (`mask-image`)** dengan gradasi linier dari `#000` (terlihat) ke `transparent` (pudar di batas scroll).
2. **Scroll-driven Animations (`animation-timeline: scroll(...)`)** untuk secara otomatis menampilkan efek pudar hanya saat konten bisa discroll ke arah tersebut (misal jika sudah di paling atas, fade atas otomatis 0px).
3. **Fallback `@supports not (animation-timeline: scroll())`** untuk browser yang belum mendukung scroll-driven animation agar tetap menampilkan mask fade statis yang halus.

---

## 2. Kelas Utility yang Tersedia

| Class | Arah Fade | Keterangan |
| :--- | :--- | :--- |
| `scroll-fade` / `scroll-fade-y` | Atas & Bawah (Vertical) | Pudar di tepi atas dan bawah saat discroll. |
| `scroll-fade-t` | Atas saja (Top) | Pudar di tepi atas saat discroll ke bawah. |
| `scroll-fade-b` | Bawah saja (Bottom) | Pudar di tepi bawah saat belum mentok ke bawah. |
| `scroll-fade-x` | Kiri & Kanan (Horizontal) | Pudar di tepi kiri dan kanan saat discroll horizontal. |
| `scroll-fade-none` | Reset / Disable | Menonaktifkan mask fade (`--scroll-fade-mask: none !important`). |

---

## 3. CSS Variables Kustomisasi

Anda bisa menyesuaikan ukuran fade per elemen menggunakan CSS inline atau kelas Tailwind:

- `--scroll-fade-size`: Ukuran umum fade (default: `min(12%, 40px)`).
- `--scroll-fade-t-size`: Ukuran fade atas.
- `--scroll-fade-b-size`: Ukuran fade bawah.
- `--scroll-fade-reveal`: Jarak scroll dalam px sebelum efek fade penuh muncul (default: `96px`).

### Contoh Kustomisasi Ukuran:
```jsx
// Memperbesar area fade menjadi 60px
<div className="scroll-fade [--scroll-fade-size:60px] overflow-y-auto">
  ...
</div>
```

---

## 4. Penggunaan di Komponen Project

### A. NavDocuments (`src/components/molecules/nav-documents.jsx`)
```jsx
<ScrollArea className="min-h-70 h-[calc(100vh-400px)] scroll-fade">
  {/* Daftar dokumen */}
</ScrollArea>
```

### B. MessageScroller (`src/components/ui/message-scroller.jsx`)
```jsx
<MessageScrollerPrimitive.Viewport className="... scroll-fade-b ...">
  {/* Daftar chat message */}
</MessageScrollerPrimitive.Viewport>
```

