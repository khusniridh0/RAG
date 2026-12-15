export const MOCK_MODELS = [
  { id: 'gpt-4o', label: 'GPT-4o', provider_name: 'OpenAI' },
  { id: 'claude-3-7', label: 'Claude 3.7 Sonnet', provider_name: 'Anthropic' },
  { id: 'gemini-2-5', label: 'Gemini 2.5 Pro', provider_name: 'Google' },
  { id: 'llama-3-3', label: 'Llama 3.3 70B', provider_name: 'Meta' },
]

export const MOCK_CHART_DATA = [
  { bulan: 'Jan', query_count: 186, indexed_docs: 80 },
  { bulan: 'Feb', query_count: 305, indexed_docs: 140 },
  { bulan: 'Mar', query_count: 237, indexed_docs: 195 },
  { bulan: 'Apr', query_count: 273, indexed_docs: 230 },
  { bulan: 'Mei', query_count: 349, indexed_docs: 280 },
  { bulan: 'Jun', query_count: 412, indexed_docs: 340 },
]

export const MOCK_CHART_CONFIG = {
  query_count: {
    label: 'Query RAG',
    color: 'var(--chart-1)',
  },
  indexed_docs: {
    label: 'Dokumen Terindeks',
    color: 'var(--chart-2)',
  },
}

export const MOCK_DOCUMENTS = [
  {
    doc_id: 'DOC-001',
    file_name: 'arsitektur-rag-v2.pdf',
    chunk_count: 142,
    status_label: 'Indexed',
    updated_at: '2026-12-10',
  },
  {
    doc_id: 'DOC-002',
    file_name: 'panduan-embedding.md',
    chunk_count: 68,
    status_label: 'Indexed',
    updated_at: '2026-12-11',
  },
  {
    doc_id: 'DOC-003',
    file_name: 'kebijakan-keamanan.docx',
    chunk_count: 95,
    status_label: 'Processing',
    updated_at: '2026-12-12',
  },
  {
    doc_id: 'DOC-004',
    file_name: 'evaluasi-retrieval.csv',
    chunk_count: 310,
    status_label: 'Indexed',
    updated_at: '2026-12-12',
  },
]

export const MOCK_CAROUSEL_SLIDES = [
  {
    slide_id: 'ingest',
    title: '1. Ingestion',
    summary: 'Ekstrak teks PDF, Markdown, dan dokumen internal secara otomatis.',
  },
  {
    slide_id: 'chunk',
    title: '2. Chunking & Embedding',
    summary: 'Pecah dokumen menjadi potongan semantik beserta vektor embedding.',
  },
  {
    slide_id: 'retrieve',
    title: '3. Hybrid Retrieval',
    summary: 'Gabungkan vector search dan keyword BM25 untuk akurasi tinggi.',
  },
]

export const MOCK_CODE_SAMPLE = `async function queryRag(promptText) {
  const chunks = await vectorStore.similaritySearch(promptText, 4)
  return {
    answer: await llm.generate({ prompt: promptText, context: chunks }),
    sources: chunks.map((item) => item.metadata.source_name),
  }
}`
