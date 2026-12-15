# Spesifikasi API: Pengelolaan Dokumen RAG (Expected Manage Documents API)

Dokumen ini mendefinisikan rancangan kontrak API (*API Contract*) antara **Frontend** ([`src/components/molecules/nav-main.jsx`](file:///home/parkni/Dokumen/rag/frondend/src/components/molecules/nav-main.jsx) & [`src/components/molecules/nav-documents.jsx`](file:///home/parkni/Dokumen/rag/frondend/src/components/molecules/nav-documents.jsx)) dan **Backend FastAPI** untuk pengelolaan dokumen RAG, termasuk fitur **Manage Sources (Fokus Dokumen)** dan **Rename Kategori**.

---

## 1. Arsitektur & Siklus Pengelolaan Dokumen

Dalam sistem RAG, setiap dokumen yang diunggah memiliki 3 komponen penyimpanan yang saling terhubung:
1. **File Storage Fisik** (`./data/documents/`): Menyimpan file asli (PDF, TXT, MD, DOCX) untuk kebutuhan preview/unduh.
2. **Database Metadata** (SQLite/PostgreSQL): Menyimpan profil dokumen, kategori, ukuran, waktu upload, status pemrosesan, dan **status aktif/fokus (`is_active`)**.
3. **Vector Database** (ChromaDB / Qdrant / FAISS): Menyimpan potongan teks (*chunks*) beserta vektor embedding dan metadata pencarian.

```
[ Frontend Client ]
        │
        ▼ (Upload PDF + Category)
[ FastAPI Backend ] ───► Simpan File Fisik (Storage Disk)
        │
        ├──────────────► Simpan Metadata (Database: Status = "processing", is_active = true)
        │
        ▼ (Background Task: Text Extraction -> Chunking -> Embedding)
[ Vector Database ] ───► Simpan Chunks & Embedding + Metadata Tagging
        │
        ▼ (Update Status = "ready", chunks_count = N)
[ Database Metadata ]
```

---

## 2. Ringkasan Endpoint (`/api/v1/documents`)

| No | Method | Endpoint Path | Status Code | Deskripsi & Tujuan |
|---|:---:|---|:---:|---|
| 1 | `GET` | `/api/v1/documents` | `200 OK` | Mengambil seluruh daftar dokumen (mencakup status `is_active`, filter & pencarian). |
| 2 | `POST` | `/api/v1/documents/upload` | `202 Accepted` / `201 Created` | Mengunggah satu atau beberapa berkas dokumen dengan kategori tertentu (otomatis `is_active: true`). |
| 3 | `GET` | `/api/v1/documents/{doc_id}` | `200 OK` | Mengambil data detail satu dokumen beserta statistik chunk. |
| 4 | `GET` | `/api/v1/documents/{doc_id}/file` | `200 OK` | Menyajikan/streaming berkas dokumen asli (preview di tab baru / unduh). |
| 5 | `PUT` | `/api/v1/documents/{doc_id}` | `200 OK` | Memperbarui nama alias, memindahkan kategori, atau mengubah status `is_active`. |
| 6 | `DELETE` | `/api/v1/documents/{doc_id}` | `200 OK` | Menghapus berkas fisik, metadata DB, dan seluruh vektor chunk terkait. |
| 7 | `PUT` | `/api/v1/documents/status` | `200 OK` | **[Manage Sources]** Menyimpan status aktif/non-aktif dokumen secara massal saat user klik tombol **Save**. |
| 8 | `GET` | `/api/v1/documents/categories` | `200 OK` | Mengambil ringkasan daftar kategori unik dan jumlah dokumen di dalamnya. |
| 9 | `PUT` | `/api/v1/documents/categories/rename` | `200 OK` | Mengubah nama kategori secara massal pada seluruh dokumen dan chunk ChromaDB terkait. |
| 10 | `POST` | `/api/v1/documents/{doc_id}/reindex` *(Opsional)* | `202 Accepted` | Menjadwalkan ulang proses ekstraksi chunk dan embedding. |

---

## 3. Spesifikasi Detail Endpoint

### 3.1. Ambil Seluruh Daftar Dokumen
Mengambil daftar dokumen yang sudah terdaftar untuk ditampilkan pada sidebar kiri dokumen grouped-by-category beserta status keaktifannya.

* **Method**: `GET`
* **URL**: `/api/v1/documents`
* **Query Parameters (Opsional)**:
  * `category` (*string*): Filter dokumen berdasarkan kategori (contoh: `?category=Finance`).
  * `status` (*string*): Filter status pemrosesan (`ready`, `processing`, `failed`).
  * `is_active` (*boolean*): Filter dokumen yang aktif/tidak aktif sebagai rujukan RAG.
  * `search` (*string*): Pencarian berdasarkan nama file.
* **Response Body (`200 OK`)**:
```json
{
  "total": 2,
  "documents": [
    {
      "id": "doc_8f1a2b3c",
      "name": "Annual-Financial-Report-2024.pdf",
      "category": "Finance",
      "file_type": "pdf",
      "size_bytes": 2450120,
      "size_human": "2.4 MB",
      "status": "ready",
      "is_active": true,
      "chunks_count": 28,
      "download_url": "/api/v1/documents/doc_8f1a2b3c/file",
      "created_at": "2026-10-21T10:00:00Z",
      "updated_at": "2026-10-21T10:00:00Z"
    },
    {
      "id": "doc_9c2d3e4f",
      "name": "HR-Policy-and-Guidelines.pdf",
      "category": "Human Resources",
      "file_type": "pdf",
      "size_bytes": 1048576,
      "size_human": "1.0 MB",
      "status": "processing",
      "is_active": true,
      "chunks_count": 0,
      "download_url": "/api/v1/documents/doc_9c2d3e4f/file",
      "created_at": "2026-10-21T14:20:00Z",
      "updated_at": "2026-10-21T14:20:00Z"
    }
  ]
}
```

---

### 3.2. Upload Dokumen Baru
Digunakan pada modal **Add Sources** ([`nav-main.jsx`](file:///home/parkni/Dokumen/rag/frondend/src/components/molecules/nav-main.jsx)) setelah memilih kategori pada Step 1 dan memilih berkas pada Step 2.

> **Aturan Default Status**: Setiap dokumen yang baru berhasil diunggah secara default harus memiliki status **`is_active: true`** di database agar langsung otomatis menjadi sumber rujukan.

* **Method**: `POST`
* **URL**: `/api/v1/documents/upload`
* **Content-Type**: `multipart/form-data`
* **Form Data Fields**:
  * `files` (*Binary / List[UploadFile]*, Wajib): Satu atau beberapa file dokumen (PDF/TXT/MD/DOCX, maks 10MB per file).
  * `category` (*string*, Wajib): Nama kategori (contoh: `"Finance"` atau nama kategori baru jika memilih *Other*).
* **Response Body (`202 Accepted` / `201 Created`)**:
```json
{
  "message": "2 files accepted for background indexing",
  "data": [
    {
      "id": "doc_3a4b5c6d",
      "name": "Employee-Handbook-v2.pdf",
      "category": "Human Resources",
      "size_bytes": 1548200,
      "size_human": "1.5 MB",
      "status": "processing",
      "is_active": true,
      "chunks_count": 0,
      "created_at": "2026-10-21T22:30:00Z"
    }
  ]
}
```

---

### 3.3. Unduh / Preview Berkas Asli
Digunakan pada saat user mengklik aksi **Download / Open in new tab**.

* **Method**: `GET`
* **URL**: `/api/v1/documents/{doc_id}/file`
* **Response**:
  * `Content-Type`: `application/pdf` (atau tipe mime sesuai file asli).
  * Header `Content-Disposition`: `inline; filename="Annual-Financial-Report-2024.pdf"` agar bisa dibuka langsung di browser tab.

---

### 3.4. Edit Informasi Dokumen
Digunakan pada modal **Edit File** ([`nav-documents.jsx`](file:///home/parkni/Dokumen/rag/frondend/src/components/molecules/nav-documents.jsx)) ketika user mengubah nama, memindahkan kategori dokumen, atau status aktifnya.

* **Method**: `PUT` (atau `PATCH`)
* **URL**: `/api/v1/documents/{doc_id}`
* **Content-Type**: `application/json`
* **Request Body**:
```json
{
  "name": "Annual-Financial-Report-2024-Final.pdf",
  "category": "Executive",
  "is_active": true
}
```
* **Response Body (`200 OK`)**:
```json
{
  "id": "doc_8f1a2b3c",
  "name": "Annual-Financial-Report-2024-Final.pdf",
  "category": "Executive",
  "is_active": true,
  "updated_at": "2026-10-21T22:35:00Z"
}
```

> **Catatan Penting Backend**: Jika `category` diubah, backend wajib memperbarui metadata `category` pada setiap vektor chunk dokumen ini di Vector DB agar pencarian filter RAG tetap sinkron.

---

### 3.5. Hapus Dokumen (*Clean Cascade Delete*)
Digunakan pada context menu **Delete** dokumen.

* **Method**: `DELETE`
* **URL**: `/api/v1/documents/{doc_id}`
* **Response Body (`200 OK`)**:
```json
{
  "message": "Document successfully deleted",
  "doc_id": "doc_8f1a2b3c",
  "deleted_chunks": 28
}
```

> **Aturan Wajib Backend**:
> 1. Hapus file fisik dari storage disk.
> 2. Hapus entri dokumen dari database metadata.
> 3. Hapus seluruh vektor terkait di Vector DB (`collection.delete(where={"doc_id": doc_id})`).

---

### 3.6. Simpan Status Fokus Dokumen Massal (*Manage Sources Batch Update*)
Digunakan ketika user masuk ke mode **Manage Sources** (via klik kanan kategori di sidebar), mengubah centang dokumen rujukan, lalu menekan tombol **Save** di header sidebar.

* **Method**: `PUT` (atau `PATCH`)
* **URL**: `/api/v1/documents/status`
* **Content-Type**: `application/json`
* **Request Body**:
```json
{
  "active_document_ids": [
    "doc_8f1a2b3c",
    "doc_3a4b5c6d"
  ]
}
```
*(Dokumen yang ID-nya terdaftar di `active_document_ids` diatur `is_active = true`, sedangkan dokumen yang tidak ada di daftar ini diatur `is_active = false`).*

* **Response Body (`200 OK`)**:
```json
{
  "message": "Document active sources status updated successfully",
  "active_count": 2,
  "inactive_count": 3,
  "total": 5
}
```

---

### 3.7. Ubah Nama Kategori Massal (*Batch Rename Category*)
Digunakan ketika user memilih **Rename Category** di context menu klik kanan kategori.

* **Method**: `PUT`
* **URL**: `/api/v1/documents/categories/rename`
* **Content-Type**: `application/json`
* **Request Body**:
```json
{
  "old_name": "Finance",
  "new_name": "Accounting & Finance"
}
```
* **Response Body (`200 OK`)**:
```json
{
  "message": "Category renamed successfully",
  "old_name": "Finance",
  "new_name": "Accounting & Finance",
  "updated_documents": 3,
  "updated_chunks": 84
}
```

---

### 3.8. Ringkasan Kategori (*Categories Overview*)
Digunakan untuk mengisi opsi Combobox pada saat memilih kategori di modal tambah atau edit dokumen.

* **Method**: `GET`
* **URL**: `/api/v1/documents/categories`
* **Response Body (`200 OK`)**:
```json
{
  "categories": [
    { "name": "Finance", "count": 3 },
    { "name": "Human Resources", "count": 2 },
    { "name": "Marketing", "count": 2 },
    { "name": "AI & Research", "count": 10 }
  ]
}
```

---

## 4. Hubungan dengan Vector Database & Pencarian RAG

Saat user menanyakan sesuatu di halaman Chat, dokumen yang menjadi rujukan adalah dokumen yang berstatus `is_active: true` (atau dokumen yang ID-nya dikirimkan oleh frontend).

Pastikan saat melakukan similarity search di ChromaDB:
```python
# Ambil ID dokumen yang aktif dari database atau dari request client
active_ids = ["doc_8f1a2b3c", "doc_3a4b5c6d"]

if active_ids:
    where_filter = {"doc_id": {"$in": active_ids}}
else:
    where_filter = None  # Cari ke semua dokumen jika tidak ada filter

results = collection.query(
    query_embeddings=[query_vector],
    n_results=4,
    where=where_filter
)
```

Dengan demikian:
1. Status keaktifan dokumen tersimpan rapi dan permanen di modul **Manage Documents** (`/api/v1/documents`).
2. Tampilan sidebar frontend dan pencarian inferensi RAG selalu konsisten dan selaras.
