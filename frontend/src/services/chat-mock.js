/**
 * Temporary 60-second chat simulation for UI testing.
 * Delete this file (and set USE_CHAT_MOCK = false / remove its imports in chats-page.jsx)
 * once real backend chat integration is ready.
 */

export const USE_CHAT_MOCK = true

export const MOCK_CHAT_DURATION_MS = 60_000
export const MOCK_THINKING_DURATION_MS = 15_000
export const MOCK_SOURCES_DELAY_MS = 3_000

export const MOCK_CHAT_MODEL = {
  is_loaded: true,
  active_config_id: 'mock-local-llm',
  config_name: 'Llama-3.2-3B-Instruct (Simulasi)',
  loaded_model_filename: 'llama-3.2-3b-instruct-q4_k_m.gguf',
}

export const MOCK_CHAT_SOURCES = [
  {
    index: 1,
    document_name: '1324064_undang-undang nomor 9 tahun 1948.pdf',
    snippet: `## Pasal 1.

- (1) Anggauta Komite Nasional Pusat tidak boleh merangkap jabatan Presiden atau Wakil Presiden Negara Republik Indonesia, Perdana Menteri, Wakil Perdana Menteri, Menteri, Menteri Muda, Ketua atau Anggauta Dewan Pertimbangan Agung, Ketua, Wakil Ketua Anggauta Badan Pemeriksa Keuangan, Ketua, Wakil Ketua atau Anggauta Mahkamah Agung atau Mahkamah Tentara Agung, Jaksa Agung, Presiden dan Anggauta Tentara dari pangkat Kolonel keatas.
- (2) Anggauta Badan Pekerja Komite Nasional Pusat tidak boleh merangkap jabatan pegawai Negeri, Anggauta Badan Executief Badan Perwakilan Daerah dan pegawai daerah otonomi.`,
  },
  {
    index: 2,
    document_name: '1324064_undang-undang nomor 9 tahun 1948.pdf',
    snippet: `## Pasal 2.

Sebelum mulai memangku tugas-kewajibannya maka, dihadapan Presiden Negara Republik Indonesia atau dalam suatu rapat Komite Nasional Pusat dihadapan Ketuanya yang untuk ini dikuasakan oleh Presiden Negara Republik Indonesia, anggauta-anggauta Komite Nasional Pusat mengucapkan sumpah (pernyataan dan janji) kebersihan hati dan sumpah (janji).`,
  },
  {
    index: 3,
    document_name: 'ringkasan_evaluasi_rag_2026.md',
    snippet: `### Konfigurasi Retrieval

- Metode pencarian: Hybrid (Dense Vector + BM25)
- Parameter default: \`top_k = 4\`, \`score_threshold = 0.4\`
- Reranker digunakan untuk menyusun ulang konteks sebelum dikirim ke model LLM lokal.`,
  },
]

const MOCK_RESPONSE_TEMPLATE = `Berdasarkan dokumen yang ditemukan dalam ruang kerja aktif, berikut adalah ringkasan terstruktur untuk pertanyaan Anda [1]:

## 1. Pokok Pengaturan Utama

1. **Larangan Rangkap Jabatan:** Anggauta Komite Nasional Pusat tidak diperkenankan merangkap jabatan strategis tertentu seperti Presiden, Wakil Presiden, Menteri, maupun pejabat tinggi lembaga peradilan dan militer mulai pangkat Kolonel ke atas [1].
2. **Ketentuan Badan Pekerja:** Anggauta Badan Pekerja juga tidak boleh merangkap jabatan sebagai pegawai negeri atau pegawai daerah otonomi guna menjaga independensi fungsi [1].
3. **Kewajiban Sumpah Jabatan:** Sebelum memulai tugasnya, setiap anggauta wajib mengucapkan sumpah kebersihan hati dan janji jabatan di hadapan Presiden atau Ketua yang dikuasakan [2].

> Integritas lembaga dijaga melalui pemisahan jabatan yang tegas serta kewajiban pengucapan sumpah sebelum memangku tugas-kewajiban [2].

## 2. Perbandingan Ringkas Ketentuan

| Aspek | Subjek | Ketentuan Utama | Referensi |
| --- | --- | --- | --- |
| Rangkap Jabatan Tinggi | Anggauta KNIP | Dilarang merangkap jabatan eksekutif/yudikatif/militer tertentu | [1] |
| Jabatan Administratif | Badan Pekerja | Dilarang merangkap pegawai negeri & daerah otonomi | [1] |
| Sumpah / Janji | Seluruh Anggauta | Wajib diucapkan sebelum mulai memangku tugas | [2] |
| Retrieval Konteks | Sistem RAG | Hybrid search dengan \`top_k = 4\` | [3] |

## 3. Contoh Konfigurasi Pipeline (Simulasi)

\`\`\`json
{
  "retrieval_mode": "hybrid",
  "top_k": 4,
  "score_threshold": 0.4,
  "citation_tracking": true
}
\`\`\`

### Catatan Tambahan

- Anda dapat mengklik lencana sitasi seperti [1], [2], atau [3] untuk membuka panel referensi di sisi kanan.
- Simulasi ini dijalankan tepat selama **60 detik** (15 detik fase berpikir + 45 detik streaming bertahap).
- Seluruh interaksi UI seperti *like/dislike*, salin teks, dan *reset* percakapan sudah aktif dan siap diuji.`

const _sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Simulation aborted', 'AbortError'))
      return
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', handleAbort)
      resolve()
    }, ms)

    const handleAbort = () => {
      clearTimeout(timer)
      reject(new DOMException('Simulation aborted', 'AbortError'))
    }

    signal?.addEventListener('abort', handleAbort, { once: true })
  })

const _tokenize = (text) => {
  return text.match(/\S+\s*|\n+/g) || [text]
}

export const simulateChatStream = async ({
  onSources,
  onDelta,
  onDone,
  onError,
  signal,
  totalDurationMs = MOCK_CHAT_DURATION_MS,
  thinkingDurationMs = MOCK_THINKING_DURATION_MS,
}) => {
  const startedAt = Date.now()
  const sourcesDelay = Math.min(MOCK_SOURCES_DELAY_MS, thinkingDurationMs)

  try {
    // Phase 1: Initial search delay before sources appear
    await _sleep(sourcesDelay, signal)
    onSources?.(MOCK_CHAT_SOURCES)

    // Phase 2: Remaining thinking time until thinkingDurationMs
    const remainingThinking = Math.max(0, thinkingDurationMs - (Date.now() - startedAt))
    if (remainingThinking > 0) {
      await _sleep(remainingThinking, signal)
    }

    // Phase 3: Stream tokens evenly so total duration lands right at totalDurationMs (60s)
    const tokens = _tokenize(MOCK_RESPONSE_TEMPLATE)
    const streamingStartAt = Date.now()
    const targetEndAt = startedAt + totalDurationMs
    const streamingBudgetMs = Math.max(1000, targetEndAt - streamingStartAt)

    for (let i = 0; i < tokens.length; i += 1) {
      onDelta?.(tokens[i])
      const targetTime =
        streamingStartAt + ((i + 1) / tokens.length) * streamingBudgetMs
      const waitMs = targetTime - Date.now()
      if (waitMs > 0) {
        await _sleep(waitMs, signal)
      }
    }

    const finalRemaining = targetEndAt - Date.now()
    if (finalRemaining > 0) {
      await _sleep(finalRemaining, signal)
    }

    onDone?.({
      message_id: `mock-asst-${Date.now()}`,
      finish_reason: 'stop',
    })
  } catch (err) {
    if (signal?.aborted || err?.name === 'AbortError') return
    onError?.(err)
  }
}
