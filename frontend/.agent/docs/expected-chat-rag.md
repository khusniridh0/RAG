# Spesifikasi Teknis: RAG Chat & Streaming Inference (Expected Chat RAG API)

Dokumen ini mendefinisikan rancangan kontrak API (*API Contract*), arsitektur *pipeline*, dan format pertukaran data antara **Frontend Chat Page** ([`src/pages/chats/main-page.jsx`](file:///home/parkni/Dokumen/rag/frondend/src/pages/chats/main-page.jsx)) dan **Backend FastAPI** untuk fitur percakapan RAG (*Retrieval-Augmented Generation*) berbasis model lokal GGUF, SQLite, dan Vector Database (ChromaDB).

> **Status Dokumen**: Telah diselaraskan dengan masukan teknis backend ([`feedback-chat-rag.md`](file:///home/parkni/Dokumen/rag/frondend/.agent/feedback-chat-rag.md)).

---

## 1. Arsitektur Alur Percakapan RAG (*End-to-End Pipeline*)

```mermaid
sequenceDiagram
    autonumber
    actor User as Pengguna (Frontend)
    participant UI as Chat Page (React)
    participant API as FastAPI Backend (RAG Router)
    participant DB as SQLite (Documents & History)
    participant Chroma as ChromaDB (Vector Store)
    participant LLM as Active Model (Llama-cpp GGUF)

    User->>UI: Ketik pertanyaan & kirim
    Note over UI: Ambil activeDocumentIds dari DocumentContext<br/>& info model aktif dari ModelContext
    UI->>API: POST /api/v1/chat/completions (stream=true, document_ids)
    
    alt Model Belum Dimuat di Memori
        API-->>UI: HTTP 400 Bad Request {"detail": {"error_code": "NO_ACTIVE_MODEL", "message": "..."}}
        UI-->>User: Tampilkan notifikasi & tombol pintas ke halaman Model
    end

    alt Penentuan Dokumen Fokus (Retrieval Filter)
        opt document_ids == null
            API->>DB: Query ID dokumen aktif (Document.is_active == True & status == 'ready')
            DB-->>API: active_ids
        end
        API->>Chroma: Vector search (query_vector) dengan where={"doc_id": {"$in": active_ids}}
        Chroma-->>API: Top-K context chunks + similarity scores
        API-->>UI: SSE Event: "sources" (Metadata sitasi [1], [2] untuk Drawer)
        API->>API: Susun Augmented System Prompt + Rujukan Sitasi
    else Mode Percakapan Bebas (0 Dokumen Aktif)
        API->>API: Susun Standard System Prompt (Tanpa konteks dokumen)
        API-->>UI: SSE Event: "sources" (Array kosong [])
    end

    API->>LLM: Stream inference token via worker thread / queue (Non-blocking)
    loop Streaming Token
        LLM-->>API: Token baru
        API-->>UI: SSE Event: "delta" (Teks token real-time)
        UI-->>User: Efek mengetik otomatis (MessageScroller)
    end

    API->>DB: Simpan pesan user & asisten (content + sources) ke tabel chat_messages
    API-->>UI: SSE Event: "done" (Statistik tokens, waktu inferensi, finish_reason)
    UI-->>User: Tampilan jawaban final + Lencana sitasi interaktif
```

---

## 2. Ringkasan Endpoint Chat (`/api/v1/chat`)

| No | Method | Endpoint Path | Status Code | Deskripsi & Tujuan |
|---|:---:|---|:---:|---|
| 1 | `POST` | `/api/v1/chat/completions` | `200 OK` | Mengirim pertanyaan dan menerima inferensi jawaban (mendukung streaming SSE & non-stream). |
| 2 | `GET` | `/api/v1/chat/history` | `200 OK` | Mengambil seluruh riwayat percakapan sebelumnya yang tersimpan di database. |
| 3 | `DELETE` | `/api/v1/chat/history` | `200 OK` | Menghapus seluruh riwayat percakapan (aksi *"New Chat / Clear"*). |

---

## 3. Spesifikasi Detail Endpoint

### 3.1. Inferensi Chat (`POST /api/v1/chat/completions`)

* **Method**: `POST`
* **URL**: `/api/v1/chat/completions`
* **Headers**:
  * `Content-Type: application/json`
  * `Accept: text/event-stream` (jika `stream: true`) atau `application/json` (jika `stream: false`)

#### Request Body (`application/json`):

```json
{
  "messages": [
    {
      "role": "user",
      "content": "Berapa alokasi anggaran riset dan pengembangan untuk divisi AI tahun 2024?"
    }
  ],
  "document_ids": [
    "doc_8f1a2b3c",
    "doc_3a4b5c6d"
  ],
  "stream": true,
  "model_config_id": null,
  "retrieval_k": 4,
  "score_threshold": 0.40,
  "temperature": 0.7,
  "top_p": 0.9,
  "max_tokens": 1024
}
```

#### Aturan Pengelolaan `document_ids`:
1. **Nilai `null` (Default)**: Backend otomatis mengambil dokumen dari SQLite yang memiliki status `is_active == True` dan `status == "ready"`.
2. **Nilai Array ID `["doc_1", "doc_2"]`**: Backend hanya mencari chunk dari dokumen-dokumen ini.
3. **Nilai Array Kosong `[]`**: Backend beralih ke **General Chat Mode** tanpa pencarian ChromaDB (`sources = []`).

---

### 3.2. Format Respons Streaming Server-Sent Events (SSE)

Jika `stream: true`, backend mengalirkan respons menggunakan `Content-Type: text/event-stream; charset=utf-8`:

#### 1. Event `sources` (Dikirim pertama kali sebelum token kata):
```http
event: sources
data: {
  "sources": [
    {
      "index": 1,
      "document_id": "doc_8f1a2b3c",
      "document_name": "Annual-Financial-Report-2024.pdf",
      "category": "Finance",
      "chunk_index": 12,
      "page_number": 8,
      "score": 0.884,
      "snippet": "Alokasi anggaran belanja modal untuk Divisi Riset & Pengembangan AI pada tahun buku 2024 ditetapkan sebesar Rp 24,5 Miliar..."
    }
  ]
}
```

#### 2. Event `delta` (Potongan token kata real-time):
```http
event: delta
data: {"delta": "Berdasarkan"}

event: delta
data: {"delta": " laporan keuangan tahun 2024 [1], total alokasi adalah Rp 24,5 Miliar."}
```

#### 3. Event `done` (Statistik generasi):
```http
event: done
data: {
  "finish_reason": "stop",
  "usage": {
    "prompt_tokens": 420,
    "completion_tokens": 86,
    "total_tokens": 506,
    "eval_duration_sec": 1.45,
    "tokens_per_second": 59.3
  }
}
```

---

### 3.3. Penanganan Error Standar (`NO_ACTIVE_MODEL`)

Jika dipanggil saat belum ada model yang aktif di memori:
* **Status**: `400 Bad Request`
* **Body**:
```json
{
  "detail": {
    "error_code": "NO_ACTIVE_MODEL",
    "message": "Belum ada model LLM yang dimuat ke memori. Silakan aktifkan model terlebih dahulu melalui menu Models."
  }
}
```

---

### 3.4. Ambil Riwayat Percakapan (`GET /api/v1/chat/history`)

Digunakan oleh Frontend saat halaman chat pertama kali dimuat (*on mount*) untuk memulihkan percakapan sebelumnya.

* **Method**: `GET`
* **URL**: `/api/v1/chat/history`
* **Response Body (`200 OK`)**:
```json
{
  "messages": [
    {
      "id": "msg_1a2b3c4d",
      "role": "user",
      "content": "Berapa alokasi anggaran riset dan pengembangan divisi AI?",
      "sources": null,
      "created_at": "2026-10-25T14:30:00Z"
    },
    {
      "id": "msg_5e6f7g8h",
      "role": "assistant",
      "content": "Berdasarkan laporan keuangan tahun 2024 [1], alokasi anggaran adalah Rp 24,5 Miliar.",
      "sources": [
        {
          "index": 1,
          "document_id": "doc_8f1a2b3c",
          "document_name": "Annual-Financial-Report-2024.pdf",
          "category": "Finance",
          "chunk_index": 12,
          "page_number": 8,
          "score": 0.884,
          "snippet": "Alokasi anggaran belanja modal untuk Divisi Riset..."
        }
      ],
      "created_at": "2026-10-25T14:30:02Z"
    }
  ]
}
```

---

### 3.5. Hapus Riwayat Percakapan (`DELETE /api/v1/chat/history`)

Dipanggil saat user menekan tombol **"New Chat"** atau **"Clear History"** di antarmuka chat.

* **Method**: `DELETE`
* **URL**: `/api/v1/chat/history`
* **Response Body (`200 OK`)**:
```json
{
  "message": "Chat history cleared successfully",
  "deleted_count": 14
}
```

---

## 4. Implementasi Backend yang Disepakati

Berdasarkan masukan dari tim backend:
1. **Standarisasi Embedding Query**:
   Backend akan selalu menggunakan `EmbeddingService.embed_text(user_query)` untuk menghasilkan vektor sebelum memanggil `collection.query(query_embeddings=[query_vector])`.
2. **Sinkronisasi `is_active`**:
   Filter dokumen di ChromaDB menggunakan `where={"doc_id": {"$in": active_ids}}` yang bersumber dari query SQLite `Document.is_active == True, Document.status == 'ready'`.
3. **Non-blocking Streaming**:
   Generasi token dari `llama-cpp-python` dijalankan pada thread pool (`anyio.to_thread.run_sync` atau `asyncio.Queue`) sehingga tidak memblokir event loop FastAPI.
4. **Persistensi Database**:
   Setiap pertukaran pesan disimpan otomatis ke tabel SQLite `chat_messages`.

---

## 5. Rencana Pekerjaan Sisi Frontend

1. **Service API (`src/services/chat.js`)**:
   - `getChatHistory()`: Mengambil pesan tersimpan dari `GET /api/v1/chat/history`.
   - `clearChatHistory()`: Menghapus riwayat melalui `DELETE /api/v1/chat/history`.
   - `streamChatCompletions()`: Parser pembaca SSE stream dengan event `sources`, `delta`, `done`, dan error `NO_ACTIVE_MODEL`.
2. **Integrasi Chat Page (`src/pages/chats/main-page.jsx`)**:
   - Membaca `activeModel` dari `ModelContext` (menghapus teks statis `"Qwen-2.5-3B"`).
   - Menambahkan tombol **"New Chat / Clear"** di toolbar atas.
   - Menyimpan `sources` pada setiap pesan asisten sehingga sitasi `[1]`, `[2]` dapat membuka cuplikan Drawer secara dinamis.
   - Menangani pesan peringatan jika belum ada model yang aktif di memori.
