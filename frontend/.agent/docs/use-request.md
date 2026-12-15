# Panduan & Contoh Penggunaan Service Request (`src/services/request.js`)

Modul ini adalah HTTP client berbasis native `fetch` dengan standar **arrow function** yang mendukung:
- Metode HTTP standar: `GET`, `POST`, `PUT`, `DELETE`.
- Autentikasi otomatis dengan Bearer token dari `localStorage` (jika tersedia).
- Pengiriman payload JSON maupun `FormData` (Upload file otomatis tanpa merusak `Content-Type`).
- Streaming real-time **POST SSE (Server-Sent Events)** dengan dua mode: **Callback** dan **Async Generator**.

---

## 1. Import Modul

Anda bisa mengimpor metode secara terpisah atau menggunakan objek default `api`:

```javascript
// Opsi A: Import fungsi terpisah
import { get, post, put, del, postSSE } from "@/services/request";

// Opsi B: Import sebagai satu objek api
import api from "@/services/request";
```

---

## 2. Metode `GET`

Digunakan untuk mengambil data. Mendukung query params secara otomatis melalui opsi `params`.

### Contoh: Mengambil Daftar Dokumen dengan Query Params
```javascript
import api from "@/services/request";

const fetchDocuments = async () => {
  try {
    const response = await api.get("/documents", {
      params: {
        page: 1,
        limit: 10,
        search: "arsitektur",
        status: "active",
      },
    });

    console.log("Data dokumen:", response);
    return response;
  } catch (error) {
    console.error("Gagal memuat dokumen:", error.message, error.status);
  }
};
```

---

## 3. Metode `POST`

### Contoh A: Mengirim Data JSON
```javascript
import api from "@/services/request";

const createProject = async () => {
  try {
    const payload = {
      name: "Proyek RAG Finansial",
      icon: "Folder",
      description: "Analisis laporan keuangan Q3",
    };

    const newProject = await api.post("/projects", payload);
    console.log("Proyek berhasil dibuat:", newProject);
  } catch (error) {
    console.error("Gagal membuat proyek:", error.data || error.message);
  }
};
```

### Contoh B: Upload File (`FormData`)
Saat mengirim `FormData`, modul otomatis tidak menyetel header `Content-Type: application/json` sehingga browser secara otomatis mengatur boundary multipart.

```javascript
import api from "@/services/request";

const uploadDocument = async (file) => {
  try {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("category", "SOP");

    const result = await api.post("/documents/upload", formData);
    console.log("File berhasil diunggah:", result);
  } catch (error) {
    console.error("Gagal upload file:", error.message);
  }
};
```

---

## 4. Metode `PUT`

Digunakan untuk memperbarui data (mendukung JSON dan `FormData`).

```javascript
import api from "@/services/request";

const updateDocumentTitle = async (documentId, newTitle) => {
  try {
    const updated = await api.put(`/documents/${documentId}`, {
      title: newTitle,
    });
    console.log("Dokumen diperbarui:", updated);
  } catch (error) {
    console.error("Gagal memperbarui:", error.message);
  }
};
```

---

## 5. Metode `DELETE`

Bisa dipanggil dengan `api.delete(...)` atau `api.del(...)`.

```javascript
import api from "@/services/request";

const removeDocument = async (documentId) => {
  try {
    await api.delete(`/documents/${documentId}`);
    console.log("Dokumen berhasil dihapus");
  } catch (error) {
    console.error("Gagal menghapus dokumen:", error.message);
  }
};
```

---

## 6. Metode `POST SSE` (Server-Sent Events / AI Streaming)

Metode ini dirancang untuk fitur chat LLM / RAG streaming.

### Mode A: Berbasis Callback (Sangat Cocok untuk React Component)

```jsx
import { useState, useRef } from "react";
import api from "@/services/request";

const ChatComponent = () => {
  const [messages, setMessages] = useState([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const abortControllerRef = useRef(null);

  const handleSend = async (userPrompt) => {
    // 1. Tambahkan pesan user dan siapkan pesan asisten kosong
    const assistantId = `asst-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { role: "user", content: userPrompt },
      { id: assistantId, role: "assistant", content: "" },
    ]);

    setIsStreaming(true);
    abortControllerRef.current = new AbortController();

    try {
      await api.postSSE(
        "/chat/completions",
        {
          model: "qwen-2.5-3b",
          prompt: userPrompt,
        },
        {
          signal: abortControllerRef.current.signal,
          onMessage: (chunk) => {
            // chunk bisa berupa string token atau object JSON tergantung respons server
            const token = typeof chunk === "string" ? chunk : chunk.content || chunk.delta || "";

            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantId
                  ? { ...msg, content: msg.content + token }
                  : msg
              )
            );
          },
          onError: (err) => {
            console.error("Error streaming:", err);
          },
          onComplete: () => {
            console.log("Streaming balasan AI selesai");
            setIsStreaming(false);
          },
        }
      );
    } catch (err) {
      console.error("Request gagal:", err);
      setIsStreaming(false);
    }
  };

  // Fungsi untuk membatalkan proses streaming sewaktu-waktu
  const handleStopStreaming = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setIsStreaming(false);
    }
  };

  return (
    <div>
      {/* Render tampilan chat */}
      {isStreaming && (
        <button onClick={handleStopStreaming}>Hentikan Streaming</button>
      )}
    </div>
  );
};
```

---

### Mode B: Berbasis Async Generator (`for await...of`)

Jika Anda tidak menyertakan callback `onMessage`, `postSSE` otomatis mengembalikan **Async Generator**.

```javascript
import api from "@/services/request";

const streamAIResponse = async (prompt) => {
  try {
    const stream = api.postSSE("/chat/completions", {
      model: "qwen-2.5-3b",
      prompt,
    });

    for await (const chunk of stream) {
      // Menangani potongan token satu per satu saat tiba
      console.log("Chunk token masuk:", chunk);
    }

    console.log("Stream selesai!");
  } catch (error) {
    console.error("Error stream:", error);
  }
};
```

---

## 7. Konfigurasi Tambahan

### A. Base URL (`.env`)
Anda dapat mengatur URL dasar API di file `.env`:
```env
VITE_API_BASE_URL=http://localhost:8000/api
```
Jika tidak diisi, request akan menggunakan relative path (contoh: `/documents` $\rightarrow$ `http://localhost:5173/documents`).

### B. Header Khusus / Override Token
```javascript
const response = await api.get("/special-endpoint", {
  headers: {
    "X-Custom-Header": "NilaiKhusus",
    "Authorization": "Bearer token_khusus_di_sini", // Override token default
  },
});
```

### C. Struktur Objek Error
Jika server mengembalikan status HTTP error (misal 400, 401, 500):
```javascript
try {
  await api.post("/data", {});
} catch (error) {
  console.log(error.message); // Pesan error string
  console.log(error.status);  // HTTP Status Code (misal 400 atau 404)
  console.log(error.data);    // Payload JSON respons dari server
}
```

