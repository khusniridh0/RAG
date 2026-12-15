# Panduan Integrasi API: Pengelolaan Model (Untuk Frontend)

Dokumen ini ditujukan untuk tim Frontend sebagai acuan integrasi API pengelolaan model LLM lokal GGUF. Seluruh request dapat menggunakan utility `src/services/request.js` yang sudah ada di frontend.

**Base URL**: `http://localhost:8000/api/v1`

---

## 1. Ringkasan Endpoint

| No  | Kategori    | Method   | Endpoint                   | Fungsi                                  |
| --- | ----------- | -------- | -------------------------- | --------------------------------------- |
| 1   | File Model  | `GET`    | `/models/files`            | Ambil daftar file `.gguf` di server     |
| 2   | File Model  | `POST`   | `/models/files/upload`     | Upload file model `.gguf` baru          |
| 3   | File Model  | `DELETE` | `/models/files/{filename}` | Hapus file model dari server            |
| 4   | Konfigurasi | `GET`    | `/models/configs`          | Ambil daftar profil konfigurasi di DB   |
| 5   | Konfigurasi | `POST`   | `/models/configs`          | Buat profil konfigurasi baru            |
| 6   | Konfigurasi | `GET`    | `/models/configs/{id}`     | Ambil detail 1 profil konfigurasi       |
| 7   | Konfigurasi | `PUT`    | `/models/configs/{id}`     | Update profil konfigurasi               |
| 8   | Konfigurasi | `DELETE` | `/models/configs/{id}`     | Hapus profil konfigurasi                |
| 9   | Runtime     | `GET`    | `/models/active`           | Cek status model yang aktif di RAM/VRAM |
| 10  | Runtime     | `POST`   | `/models/load/{config_id}` | Load model ke RAM/VRAM                  |
| 11  | Runtime     | `POST`   | `/models/unload`           | Unload model dari RAM/VRAM              |

---

## 2. Detail Endpoint & Contoh Request/Response

### A. File Model

#### 1. List File Model

Mendapatkan file `.gguf` yang tersedia di folder server beserta status apakah sedang dimuat ke memori.

- **Method**: `GET`
- **Endpoint**: `/models/files`
- **Contoh Response**: `200 OK`

```json
[
  {
    "filename": "qwen2.5-3b-instruct-q4_k_m.gguf",
    "size_bytes": 1929903264,
    "size_human": "1.80 GB",
    "modified_at": "2026-10-01T10:13:00",
    "is_currently_loaded": false
  }
]
```

- **Contoh di Frontend**:

```javascript
import { get } from "@/services/request";

const fetchModelFiles = async () => {
  const files = await get("/api/v1/models/files");
  return files;
};
```

---

#### 2. Upload File Model

Mengunggah file model GGUF baru. Backend memproses file ini dengan streaming chunk 8MB sehingga upload file besar (1GB - 10GB) aman.

- **Method**: `POST`
- **Endpoint**: `/models/files/upload`
- **Header**: `Content-Type: multipart/form-data`
- **Body**: `FormData` dengan key `file` (wajib ekstensi `.gguf`).
- **Contoh Response**: `201 Created`

```json
{
  "message": "Model 'qwen2.5-3b-instruct-q4_k_m.gguf' berhasil diunggah.",
  "filename": "qwen2.5-3b-instruct-q4_k_m.gguf",
  "size_bytes": 1929903264,
  "size_human": "1.80 GB"
}
```

- **Contoh di Frontend**:

```javascript
import { post } from "@/services/request";

const uploadModel = async (fileObj) => {
  const formData = new FormData();
  formData.append("file", fileObj);

  const res = await post("/api/v1/models/files/upload", formData);
  return res;
};
```

---

#### 3. Hapus File Model

Menghapus file fisik `.gguf`. Jika file tersebut sedang dimuat di memori, backend otomatis melakukan `unload` terlebih dahulu.

- **Method**: `DELETE`
- **Endpoint**: `/models/files/{filename}`
- **Contoh Response**: `200 OK`

```json
{
  "message": "File model 'qwen2.5-3b-instruct-q4_k_m.gguf' berhasil dihapus dari sistem.",
  "filename": "qwen2.5-3b-instruct-q4_k_m.gguf"
}
```

- **Contoh di Frontend**:

```javascript
import { delete as del } from "@/services/request";

const deleteModel = async (filename) => {
  return await del(`/api/v1/models/files/${filename}`);
};
```

---

### B. Profil Konfigurasi Model (CRUD)

User dapat menyimpan konfigurasi model ke database (misal profil _"Default RAG"_, _"Mode Cepat CPU"_, dll).

#### 1. List Profil Konfigurasi

- **Method**: `GET`
- **Endpoint**: `/models/configs`
- **Contoh Response**: `200 OK`

```json
[
  {
    "id": "e4f8d9b2-3c21-4f1a-b629-87a6d8e20f11",
    "name": "Qwen 2.5 - Default RAG",
    "model_filename": "qwen2.5-3b-instruct-q4_k_m.gguf",
    "is_active": true,
    "n_ctx": 4096,
    "n_gpu_layers": 0,
    "n_threads": 4,
    "n_batch": 512,
    "f16_kv": true,
    "use_mmap": true,
    "use_mlock": false,
    "temperature": 0.2,
    "top_p": 0.9,
    "top_k": 40,
    "max_tokens": 1024,
    "repeat_penalty": 1.1,
    "presence_penalty": 0.0,
    "frequency_penalty": 0.0,
    "stop_sequences": ["<|im_end|>"],
    "created_at": "2026-10-16T05:00:00",
    "updated_at": "2026-10-16T05:00:00"
  }
]
```

---

#### 2. Buat Profil Konfigurasi Baru

- **Method**: `POST`
- **Endpoint**: `/models/configs`
- **Body JSON**:

```json
{
  "name": "Qwen 2.5 - Mode Akurat",
  "model_filename": "qwen2.5-3b-instruct-q4_k_m.gguf",
  "is_active": false,
  "n_ctx": 4096,
  "n_gpu_layers": 0,
  "n_threads": 4,
  "n_batch": 512,
  "f16_kv": true,
  "use_mmap": true,
  "use_mlock": false,
  "temperature": 0.1,
  "top_p": 0.9,
  "top_k": 40,
  "max_tokens": 1024,
  "repeat_penalty": 1.1,
  "presence_penalty": 0.0,
  "frequency_penalty": 0.0,
  "stop_sequences": ["<|im_end|>"]
}
```

- **Catatan Validasi**:
  - `model_filename`: Wajib nama file yang valid dari `/models/files`.
  - `n_ctx`: Integer antara `512` - `65536`.
  - `n_gpu_layers`: `0` (CPU) atau `-1` (GPU full offload).
  - `n_threads`: `1` - `64` (disarankan sesuai jumlah core CPU).
  - `temperature`: Float `0.0` - `2.0` (`0.1` - `0.3` sangat disarankan untuk RAG).
  - `stop_sequences`: Array string opsional (bisa `null`).

---

#### 3. Update Profil Konfigurasi

- **Method**: `PUT`
- **Endpoint**: `/models/configs/{id}`
- **Body JSON**: Kirim hanya field yang ingin diubah (partial update didukung).

```json
{
  "temperature": 0.15,
  "n_threads": 6
}
```

---

#### 4. Hapus Profil Konfigurasi

- **Method**: `DELETE`
- **Endpoint**: `/models/configs/{id}`
- **Response**: `204 No Content`

---

### C. Runtime Model (Load, Unload, Status)

#### 1. Cek Model yang Sedang Dimuat (Active Status)

Gunakan endpoint ini untuk indikator status model di navbar / header frontend (misal badge hijau: _"Model Aktif: qwen2.5-3b"_).

- **Method**: `GET`
- **Endpoint**: `/models/active`
- **Contoh Response (Saat ada model dimuat)**:

```json
{
  "is_loaded": true,
  "loaded_model_filename": "qwen2.5-3b-instruct-q4_k_m.gguf",
  "active_config_id": "e4f8d9b2-3c21-4f1a-b629-87a6d8e20f11",
  "config_name": "Qwen 2.5 - Default RAG",
  "n_ctx": 4096,
  "n_gpu_layers": 0,
  "n_threads": 4,
  "loaded_at": "2026-10-16T05:30:15"
}
```

- **Contoh Response (Saat belum ada model dimuat)**:

```json
{
  "is_loaded": false,
  "loaded_model_filename": null,
  "active_config_id": null,
  "config_name": null,
  "n_ctx": null,
  "n_gpu_layers": null,
  "n_threads": null,
  "loaded_at": null
}
```

---

#### 2. Load Model ke Memori

Memuat model ke RAM/VRAM menggunakan profil konfigurasi yang sudah tersimpan di database.

- **Method**: `POST`
- **Endpoint**: `/models/load/{config_id}`
- **Response**: `200 OK` (Mengembalikan object `ActiveModelStatus` yang baru aktif).

---

#### 3. Unload Model dari Memori

Melepaskan model dari memori untuk mengosongkan penggunaan RAM.

- **Method**: `POST`
- **Endpoint**: `/models/unload`
- **Response**: `200 OK` (Mengembalikan object `ActiveModelStatus` dengan `is_loaded: false`).

---

## 3. Rekomendasi Tampilan UI di Frontend

1. **Komponen Upload**: Drag-and-drop box dengan filter file `.gguf`. Tampilkan progress bar saat upload berjalan.
2. **Tabel Model**: Menampilkan kolom Nama File, Ukuran (GB), Terakhir Diubah, Status (Dimuat / Tidak), dan Aksi (Hapus).
3. **Form Konfigurasi**:
   - Tab 1: **Pengaturan Resource** (`n_ctx`, `n_threads`, `n_gpu_layers`).
   - Tab 2: **Parameter Inferensi** (`temperature`, `top_p`, `max_tokens`, `repeat_penalty`).
4. **Tombol Aksi Cepat**: Tombol **"Aktifkan Model"** (Load) dan **"Nonaktifkan Model"** (Unload) dengan dialog konfirmasi.
