# Rekap & Audit Endpoint API Model LLM

Dokumen ini berisi hasil audit perbandingan antara spesifikasi backend **FastAPI OpenAPI** (`http://localhost:8000/openapi.json`) dengan integrasi yang ada di frontend ([`src/pages/model/main-page.jsx`](file:///home/parkni/Dokumen/rag/frondend/src/pages/model/main-page.jsx)) dan service modul ([`src/services/models.js`](file:///home/parkni/Dokumen/rag/frondend/src/services/models.js)).

- **Sumber OpenAPI**: `http://localhost:8000/openapi.json` (Standalone Local RAG API v1.0.0)
- **Status Sinkronisasi**: **100% Selaras / Up-to-date** (Tidak ada endpoint baru atau breaking changes dari backend)
- **Total Endpoint di Backend**: 12 endpoint (11 kategori *Model Management*, 1 kategori *Root*)

---

## 1. Konfirmasi Hasil Pengecekan OpenAPI

Setelah dilakukan inspeksi langsung terhadap schema `http://localhost:8000/openapi.json`:
1. **Tidak ada penambahan endpoint baru** di backend.
2. **Tidak ada perubahan struktur schema (payload/parameter)** pada endpoint model yang sudah ada:
   - Schema `ModelConfigCreate` dan `ModelConfigUpdate` tetap mendukung semua parameter hardware (`n_ctx`, `n_threads`, `n_gpu_layers`, `n_batch`, `f16_kv`, `use_mmap`, `use_mlock`) dan inference (`temperature`, `top_p`, `top_k`, `max_tokens`, `repeat_penalty`, `presence_penalty`, `frequency_penalty`, `stop_sequences`).
   - Endpoint upload `POST /api/v1/models/files/upload` tetap menggunakan multipart chunking.
   - Endpoint hapus file fisik `DELETE /api/v1/models/files/{filename}` sudah terintegrasi dengan aksi hapus konfigurasi.

---

## 2. Endpoint yang SUDAH Digunakan (10 Endpoint)

Sebanyak **10 dari 11 endpoint** pada kategori *Model Management* telah aktif terintegrasi di frontend.

| No | Method | Endpoint Path | Operation ID | Fungsi di Frontend | Lokasi Pemanggilan di UI |
|---|:---:|---|---|---|---|
| 1 | `GET` | `/api/v1/models/files` | `list_model_files` | `getModelFiles()` | Inisialisasi awal, tombol Refresh, pasca-upload & pasca-hapus file. |
| 2 | `POST` | `/api/v1/models/files/upload` | `upload_model_file` | `uploadModelFile()` | Modal *Tambah Model* (Step 4 Upload file `.gguf` per chunk 8MB). |
| 3 | `DELETE` | `/api/v1/models/files/{filename}` | `delete_model_file` | `deleteModelFile()` | Context menu **Delete** (menghapus file fisik `.gguf` di disk backend). |
| 4 | `GET` | `/api/v1/models/configs` | `list_model_configs` | `getModelConfigs()` | Menampilkan daftar seluruh Card profil model pada grid utama. |
| 5 | `POST` | `/api/v1/models/configs` | `create_model_config` | `createModelConfig()` | Modal *Tambah Model* (menyimpan data hardware & inference ke database). |
| 6 | `PUT` | `/api/v1/models/configs/{config_id}` | `update_model_config` | `updateModelConfig()` | Modal **Change** (menyimpan perubahan tab Hardware & Inference). |
| 7 | `DELETE` | `/api/v1/models/configs/{config_id}` | `delete_model_config` | `deleteModelConfig()` | Context menu **Delete** (menghapus profil konfigurasi dari database). |
| 8 | `GET` | `/api/v1/models/active` | `get_active_model_status` | `getActiveModel()` | Menentukan badge status (*Active* / *Inactive*) & menu *Connect / Detach*. |
| 9 | `POST` | `/api/v1/models/load/{config_id}` | `load_model_from_config` | `loadModel()` | Context menu **Connect** (memuat model terpilih ke RAM/VRAM backend). |
| 10 | `POST` | `/api/v1/models/unload` | `unload_model` | `unloadModel()` | Context menu **Detach** & dijalankan otomatis sebelum menghapus model aktif. |

---

## 3. Endpoint yang TIDAK / BELUM Digunakan (2 Endpoint)

Terdapat **1 endpoint model** dan **1 endpoint root** yang tidak dipanggil di antarmuka pengguna:

| No | Method | Endpoint Path | Operation ID | Kategori | Alasan Belum / Tidak Digunakan |
|---|:---:|---|---|---|---|
| 1 | `GET` | `/api/v1/models/configs/{config_id}` | `get_model_config` | Model Management | **Sudah ada di service (`getModelConfig`), namun tidak dibutuhkan di UI**: Data detail profil sudah didapat secara lengkap dari `GET /api/v1/models/configs` saat halaman dimuat. Ketika pengguna membuka modal *Change*, form langsung diisi (*pre-filled*) dari state memori tanpa perlu request HTTP tambahan. |
| 2 | `GET` | `/` | `root` | Root | Endpoint health-check default FastAPI yang hanya mengembalikan `{"message": "Standalone Local RAG API is running"}`. Tidak diperlukan pada halaman manajemen model. |

---

## 4. Alur Integrasi End-to-End di Frontend

### A. Tampilan Daftar Model (Dashboard Grid)
- **`GET /api/v1/models/configs`**: Mengambil seluruh profil konfigurasi model dari database.
- **`GET /api/v1/models/files`**: Mengambil daftar file `.gguf` di disk `./models/` untuk menampilkan ukuran berkas (`size_human`).
- **`GET /api/v1/models/active`**: Mengecek ID model mana yang sedang aktif di-load ke RAM/VRAM.

### B. Alur Tambah Model (Wizard 4 Langkah)
1. **Langkah 1 (Basic Info)**: Input nama profil model.
2. **Langkah 2 (Hardware Settings)**: Konfigurasi CPU threads, GPU layers, Context size, Batch size, f16 KV, mmap, mlock dengan custom numeric control & tooltip penjelasan.
3. **Langkah 3 (Inference Settings)**: Konfigurasi Temperature, Top P, Top K, Max tokens, Penalty, dan Stop sequence.
4. **Langkah 4 (Upload & Simpan)**:
   - File fisik `.gguf` diunggah ke server via **`POST /api/v1/models/files/upload`**.
   - Setelah berkas selesai diunggah, profil konfigurasi disimpan ke DB via **`POST /api/v1/models/configs`**.
   - Tombol dinonaktifkan selama proses simpan dan dialog ditutup otomatis setelah `fetchData()` selesai.

### C. Alur Edit Model (Modal Change)
- Form langsung membaca data profil dari model yang diklik.
- Pengguna dapat mengubah parameter Hardware dan Inference.
- Perubahan disimpan ke backend via **`PUT /api/v1/models/configs/{config_id}`** tanpa perlu mengunggah ulang file `.gguf`.

### D. Alur Hapus Model (Context Menu Delete)
1. Jika model sedang aktif (`isActive === true`), frontend secara otomatis memanggil **`POST /api/v1/models/unload`** terlebih dahulu.
2. File model fisik `.gguf` dihapus dari server via **`DELETE /api/v1/models/files/{filename}`**.
3. Profil konfigurasi dihapus dari database via **`DELETE /api/v1/models/configs/{config_id}`**.
4. Melakukan refresh data via `fetchData()` dan menampilkan toast notifikasi sukses.

### E. Alur Load & Unload (Context Menu Connect & Detach)
- **Connect**: Memanggil **`POST /api/v1/models/load/{config_id}`** untuk memuat model ke memori backend.
- **Detach**: Memanggil **`POST /api/v1/models/unload`** untuk melepas model dari memori backend.
