# Spesifikasi Teknis: API Feedback & Rating Respons Chat RAG (`expected-chat-feedback.md`)

Dokumen ini mendefinisikan rancangan kontrak API (*API Contract*), arsitektur penyimpanan database, dan format pertukaran data antara **Frontend Chat** ([`src/pages/chats/main-page.jsx`](file:///home/parkni/Dokumen/rag/frondend/src/pages/chats/main-page.jsx)) dan **Backend FastAPI** untuk fitur **Rating Respons Asisten (Like & Dislike)**.

---

## 1. Latar Belakang & Tujuan Bisnis

Pada antarmuka chat respons model AI, terdapat tombol interaktif **Like (`ThumbsUp`)** dan **Dislike (`ThumbsDown`)**. 

Fitur ini bertujuan untuk:
1. **Penyimpanan Permanen (*Persistent State*):** Status Like/Dislike tidak hilang saat halaman di-refresh atau saat pengguna membuka kembali riwayat percakapan.
2. **Evaluasi Kualitas RAG (*RAG Evaluation*):** Menilai performa relevansi dokumen yang diretrieve dari vector database (ChromaDB) terhadap jawaban model lokal.
3. **Bahan Analitik (*Analytics Dashboard*):** Menjadi metrik kepuasan pengguna (*Satisfaction Rate*) di modul analitik.
4. **Dataset Evaluasi / RLHF:** Menjadi data log untuk menyempurnakan prompt template dan pemilihan konfigurasi model di masa depan.

---

## 2. Alur Interaksi (*Sequence Diagram*)

```mermaid
sequenceDiagram
    autonumber
    actor User as Pengguna (Frontend)
    participant UI as Chat Page (React)
    participant API as FastAPI Backend (/chat/messages)
    participant DB as SQLite (chat_messages)

    User->>UI: Klik tombol Like / Dislike pada bubble asisten
    Note over UI: Optimistic update UI (warna tombol langsung berubah)
    
    UI->>API: POST /api/v1/chat/messages/{message_id}/feedback<br/>{"rating": "like"}
    
    alt Pesan Ditemukan
        API->>DB: UPDATE chat_messages SET rating = 'like', feedback_at = NOW()<br/>WHERE id = message_id
        DB-->>API: Update berhasil
        API-->>UI: 200 OK {"status": "success", "message_id": "...", "rating": "like"}
        UI-->>User: Tampilkan toast "Terima kasih atas tanggapan Anda"
    else Pesan Tidak Ditemukan
        API-->>UI: 404 Not Found {"detail": "Message not found"}
        UI-->>User: Rollback UI & tampilkan toast error
    end

    opt Pengguna Membatalkan Rating (Toggle Off)
        User->>UI: Klik tombol Like sekali lagi
        UI->>API: POST /api/v1/chat/messages/{message_id}/feedback<br/>{"rating": null}
        API->>DB: UPDATE chat_messages SET rating = NULL WHERE id = message_id
        API-->>UI: 200 OK {"status": "success", "rating": null}
    end
```

---

## 3. Spesifikasi Detail Endpoint

### 3.1. Submit / Update Rating Pesan (`POST /api/v1/chat/messages/{message_id}/feedback`)

Endpoint ini digunakan untuk mengirim rating (Like, Dislike, atau pembatalan rating).

* **Method:** `POST` (atau `PUT`)
* **URL:** `/api/v1/chat/messages/{message_id}/feedback`
* **Path Parameters:**
  * `message_id` *(string, required)*: ID pesan respons asisten (contoh: `msg_8f1a2b3c4d`).
* **Headers:**
  * `Content-Type: application/json`

#### Request Body (`application/json`):
```json
{
  "rating": "like",
  "reason": "Jawaban sangat akurat dan menyertakan sitasi yang tepat"
}
```

* **Field Specifications:**
  * `rating` *(string | null, required)*: Nilai rating yang diberikan.
    * Nilai yang valid: `"like"`, `"dislike"`, atau `null` (jika user mengklik ulang untuk membatalkan tanggapan).
  * `reason` *(string, optional, default: null)*: Catatan opsional jika di masa mendatang ada dialog input alasan ketika user memilih Dislike.

#### Response Body:

* **Status `200 OK` (Berhasil):**
```json
{
  "status": "success",
  "message_id": "msg_8f1a2b3c4d",
  "rating": "like",
  "updated_at": "2026-10-25T14:35:20Z"
}
```

* **Status `400 Bad Request` (Validasi Gagal):**
```json
{
  "detail": "Nilai rating tidak valid. Gunakan 'like', 'dislike', atau null."
}
```

* **Status `404 Not Found` (Pesan Tidak Ada):**
```json
{
  "detail": "Pesan dengan ID msg_8f1a2b3c4d tidak ditemukan."
}
```

---

### 3.2. Pembaruan pada Endpoint Riwayat Chat (`GET /api/v1/chat/history`)

Agar status Like/Dislike tetap muncul saat halaman di-*refresh*, objek pesan yang dikembalikan oleh endpoint `GET /api/v1/chat/history` perlu ditambahkan kolom `rating`.

* **Method:** `GET`
* **URL:** `/api/v1/chat/history`

#### Contoh Response Body yang Diperbarui:
```json
{
  "messages": [
    {
      "id": "msg_user_1",
      "role": "user",
      "content": "Berapa alokasi anggaran riset dan pengembangan divisi AI?",
      "sources": null,
      "rating": null,
      "created_at": "2026-10-25T14:30:00Z"
    },
    {
      "id": "msg_asst_1",
      "role": "assistant",
      "content": "Berdasarkan laporan keuangan tahun 2024 [1], alokasi anggaran adalah Rp 24,5 Miliar.",
      "rating": "like",
      "sources": [
        {
          "index": 1,
          "document_id": "doc_8f1a2b3c",
          "document_name": "Annual-Financial-Report-2024.pdf",
          "category": "Finance",
          "page_number": 14,
          "score": 0.89,
          "snippet": "Alokasi belanja divisi AI dan R&D sebesar Rp 24.500.000.000 disetujui pada Q1 2024."
        }
      ],
      "created_at": "2026-10-25T14:30:05Z"
    }
  ]
}
```

---

## 4. Rekomendasi Skema Database (SQLite / SQLAlchemy)

Pada model tabel `ChatMessage` di database SQLite backend, cukup tambahkan 2 kolom nullable:

```python
from sqlalchemy import Column, String, Text, DateTime, ForeignKey
from datetime import datetime

class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(String, primary_key=True, index=True)
    role = Column(String, nullable=False) # 'user' | 'assistant'
    content = Column(Text, nullable=False)
    sources = Column(Text, nullable=True) # JSON serialized sources
    
    # Kolom Tambahan untuk Feedback:
    rating = Column(String, nullable=True) # 'like' | 'dislike' | None
    feedback_reason = Column(Text, nullable=True)
    feedback_at = Column(DateTime, nullable=True)
    
    created_at = Column(DateTime, default=datetime.utcnow)
```

---

## 5. Rekomendasi Implementasi Handler FastAPI

```python
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from typing import Optional, Literal
from datetime import datetime

class FeedbackRequest(BaseModel):
    rating: Optional[Literal["like", "dislike"]] = None
    reason: Optional[str] = None

@router.post("/chat/messages/{message_id}/feedback")
async def update_message_feedback(
    message_id: str,
    payload: FeedbackRequest,
    db: Session = Depends(get_db)
):
    msg = db.query(ChatMessage).filter(ChatMessage.id == message_id).first()
    if not msg:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Pesan dengan ID {message_id} tidak ditemukan."
        )
    
    # Hanya pesan asisten yang dapat diberikan rating
    if msg.role != "assistant":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Hanya pesan respon asisten yang dapat diberikan feedback."
        )

    msg.rating = payload.rating
    msg.feedback_reason = payload.reason
    msg.feedback_at = datetime.utcnow() if payload.rating else None
    
    db.commit()
    db.refresh(msg)

    return {
        "status": "success",
        "message_id": msg.id,
        "rating": msg.rating,
        "updated_at": msg.feedback_at
    }
```

---

## 6. Integrasi Frontend Selesai Siap Pakai

Di sisi Frontend ([`src/pages/chats/main-page.jsx`](file:///home/parkni/Dokumen/rag/frondend/src/pages/chats/main-page.jsx)):
* UI tombol Like & Dislike sudah siap dengan state aktif, warna visual (`emerald` & `rose`), serta penanganan *toggle*.
* Begitu endpoint ini tersedia di backend, frontend tinggal menyambungkan pemanggilan fungsi `api.post('/chat/messages/${id}/feedback', { rating })` di service chat.

