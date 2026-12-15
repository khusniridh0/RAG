# Catatan & Masukan Teknis Backend: Implementasi RAG Chat (`expected-chat-rag.md`)

Dokumen ini berisi tinjauan teknis, optimasi arsitektur, dan rekomendasi implementasi backend untuk spesifikasi [expected-chat-rag.md](file:///home/parkni/Dokumen/rag/backend/.agent/expected-chat-rag.md).

---

## 1. Evaluasi Umum
Rancangan pada `expected-chat-rag.md` sudah **sangat matang dan sesuai standar industri (OpenAI-compatible completions format)**.
Pola alur:
1. `event: sources` (metadata sitasi `[1]`, `[2]` dikirim di awal).
2. `event: delta` (stream token per token secara real-time).
3. `event: done` (statistik token dan finish reason).
Pola ini sangat ideal untuk integrasi dengan komponen Frontend (`FormatInline`, `MessageScroller`, dan `Drawer`).

---

## 2. Poin-Poin Masukan & Rekomendasi Solusi Teknis Backend

### Masukan 1: Sinkronisasi Status `is_active` antara SQLite dan ChromaDB
* **Isu**: 
  Pada spesifikasi tertulis:
  ```python
  where_filter = {"is_active": True}
  ```
  Status `is_active` adalah kolom relasional yang tersimpan di tabel SQLite `documents`, sedangkan chunk di ChromaDB hanya menyimpan metadata statis (`doc_id`, `filename`, `category`, `page_number`).
* **Solusi Rekomendasi**:
  Jika client tidak mengirimkan `document_ids` (bernilai `null`), backend akan mengambil daftar ID dokumen yang sedang aktif dari SQLite terlebih dahulu:
  ```python
  active_docs = db.query(Document.id).filter(Document.is_active == True, Document.status == "ready").all()
  active_ids = [d[0] for d in active_docs]
  
  if not active_ids:
      # Tidak ada dokumen aktif -> otomatis beralih ke General Chat Mode tanpa context
      where_filter = None
  else:
      where_filter = {"doc_id": {"$in": active_ids}}
  ```
  Dengan cara ini, fitur **Manage Sources (Fokus Dokumen)** yang baru saja kita buat di Frontend otomatis tersinkronisasi sempurna dengan pencarian RAG.

---

### Masukan 2: Standarisasi Embedding Query User
* **Isu**: 
  Pada contoh kode tertulis `query_texts=[user_query]`. ChromaDB bawaan secara default menggunakan model embedding internal jika menggunakan `query_texts`, yang bisa berbeda representasi vektornya dengan model embedding kita.
* **Solusi Rekomendasi**:
  Selalu lakukan pra-vektorisasi pertanyaan user menggunakan `EmbeddingService.embed_text(user_query)` (`all-MiniLM-L6-v2`), lalu kirimkan ke ChromaDB melalui parameter `query_embeddings`:
  ```python
  query_vector = EmbeddingService.embed_text(user_query)
  results = collection.query(
      query_embeddings=[query_vector],
      n_results=req.retrieval_k,
      where=where_filter,
      include=["documents", "metadatas", "distances"]
  )
  ```
  Ini menjamin skor kemiripan kosinus (*cosine similarity score*) 100% konsisten dengan vektor chunk dokumen yang tersimpan.

---

### Masukan 3: Non-Blocking Streaming untuk `llama-cpp-python`
* **Isu**: 
  Proses generasi token oleh `llama-cpp-python` di CPU adalah operasi berat (*CPU-bound & blocking*). Jika dijalankan langsung di loop `async def`, server FastAPI dapat mengalami *event-loop lag* saat melayani request lain (misalnya upload file atau cek status).
* **Solusi Rekomendasi**:
  Jalankan generator inferensi LLM di dalam thread pool terpisah menggunakan `anyio.to_thread.run_sync` atau antrean `asyncio.Queue` (producer-consumer pattern) agar streaming token mengalir sangat mulus ke browser tanpa membebani server utama.

---

### Masukan 4: Penyimpanan Riwayat Percakapan (Persistence History)
* **Isu**: 
  Jika pesan chat hanya disimpan di memori state React, saat pengguna me-refresh halaman atau membuka dari perangkat lain, seluruh riwayat percakapan akan hilang.
* **Solusi Rekomendasi**:
  Sediakan tabel `chat_messages` di database SQLite:
  - `id`: UUID
  - `role`: `'user'` / `'assistant'`
  - `content`: Teks pesan
  - `sources`: JSON string daftar sitasi rujukan
  - `created_at`: Timestamp
  Tambahkan 2 endpoint pendukung:
  1. `GET /api/v1/chat/history` — Mengambil riwayat percakapan sebelumnya saat halaman pertama kali dibuka.
  2. `DELETE /api/v1/chat/history` — Membersihkan seluruh riwayat chat saat user menekan tombol *"New Chat / Clear"*.

---

### Masukan 5: Penanganan Kasus Model Belum Di-load
* **Rekomendasi**:
  Jika client memanggil `POST /api/v1/chat/completions` saat belum ada model yang dimuat di RAM/VRAM:
  - Backend mengembalikan status HTTP `400 Bad Request` dengan error payload yang terstruktur:
    ```json
    {
      "detail": {
        "error_code": "NO_ACTIVE_MODEL",
        "message": "Belum ada model LLM yang dimuat ke memori. Silakan aktifkan model terlebih dahulu melalui menu Models."
      }
    }
    ```
  - Ini memudahkan tim Frontend untuk langsung menampilkan dialog pintas atau mengarahkan user ke halaman pemilihan model.

---

## 3. Kesimpulan & Langkah Eksekusi

Spesifikasi pada `expected-chat-rag.md` sudah sangat siap dieksekusi dengan mengintegrasikan 5 poin optimasi teknis di atas:
1. Menyiapkan tabel DB `chat_messages`.
2. Membangun modul RAG Service (`app/services/rag_service.py`) yang menggabungkan:
   - Filter dokumen aktif dari SQLite.
   - Vector search ChromaDB via `EmbeddingService`.
   - Prompt augmenting dengan sitasi `[1]`, `[2]`.
   - Non-blocking streaming generator via `llama-cpp-python`.
3. Membangun router endpoint `POST /api/v1/chat/completions` (SSE & non-streaming) dan endpoint riwayat chat.

