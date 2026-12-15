export const MOCK_AI_CHAT_TURNS = [
  {
    turn_id: 't1',
    role_name: 'user',
    text_body: 'Bagaimana strategi chunking terbaik untuk dokumen PDF teknis?',
  },
  {
    turn_id: 't2',
    role_name: 'assistant',
    text_body:
      'Gunakan recursive character splitting berukuran 512 token dengan overlap 64 token agar konteks antar paragraf tetap terjaga.',
    source_count: 2,
  },
]

export const MOCK_AI_SUGGESTIONS = [
  'Ringkas dokumen arsitektur-rag-v2.pdf',
  'Bandingkan Vector Search vs Hybrid BM25',
  'Evaluasi metrik faithfulness dataset QA',
]

export const MOCK_AI_PLAN_STEPS = [
  { step_id: 'p1', title_text: 'Ekstrak query & entitas utama', status_code: 'done' },
  { step_id: 'p2', title_text: 'Ambil top-5 chunk dari vector store', status_code: 'done' },
  { step_id: 'p3', title_text: 'Rerank kandidat dengan cross-encoder', status_code: 'running' },
  { step_id: 'p4', title_text: 'Susun jawaban dengan sitasi inline', status_code: 'pending' },
]

export const MOCK_AI_FILE_TREE = [
  {
    node_id: 'src',
    name_label: 'src',
    node_type: 'folder',
    children_nodes: [
      { node_id: 'route', name_label: 'route.jsx', node_type: 'file', change_type: 'modified' },
      { node_id: 'global', name_label: 'global.css', node_type: 'file', change_type: 'modified' },
      { node_id: 'typeset', name_label: 'typeset.css', node_type: 'file', change_type: 'added' },
    ],
  },
]

export const MOCK_AI_SOURCES = [
  {
    source_id: 'src-1',
    title_text: 'arsitektur-rag-v2.pdf',
    section_label: 'Bab 3: Hybrid Retrieval',
    relevance_score: 0.94,
  },
  {
    source_id: 'src-2',
    title_text: 'panduan-embedding.md',
    section_label: 'Chunk Overlap Strategy',
    relevance_score: 0.89,
  },
]

export const MOCK_TERMINAL_OUTPUT = `$ pnpm build
vite v8.4.2 building client environment for production...
✓ 16 modules transformed.
dist/assets/index.js   219.34 kB
✓ built in 162ms`

export const MOCK_STACK_TRACE = `ToolExecutionError: VectorStore timeout after 5000ms
    at HybridRetriever.query (src/services/retriever.js:42:11)
    at async RagPipeline.execute (src/services/pipeline.js:18:19)`

export const MOCK_TEST_SUITES = [
  { suite_name: 'retriever.test.js', passed_count: 8, failed_count: 0 },
  { suite_name: 'chunker.test.js', passed_count: 5, failed_count: 1 },
]
