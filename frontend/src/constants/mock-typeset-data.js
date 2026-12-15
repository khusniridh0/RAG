export const TYPESET_PRESETS = [
  {
    preset_id: 'default',
    label: 'Default (.typeset)',
    class_name: 'typeset',
    size_px: 16,
    leading_num: 1.75,
    flow_em: 1.25,
    summary: 'Pengaturan bawaan seimbang untuk konten umum.',
  },
  {
    preset_id: 'chat',
    label: 'Chat (.typeset-chat)',
    class_name: 'typeset typeset-chat',
    size_px: 14,
    leading_num: 1.6,
    flow_em: 1.0,
    summary: 'Rhythm rapat untuk gelembung percakapan AI.',
  },
  {
    preset_id: 'docs',
    label: 'Docs (.typeset-docs)',
    class_name: 'typeset typeset-docs',
    size_px: 15,
    leading_num: 1.75,
    flow_em: 1.5,
    summary: 'Proporsi baca nyaman untuk halaman dokumentasi.',
  },
  {
    preset_id: 'reading',
    label: 'Reading (.typeset-reading)',
    class_name: 'typeset typeset-reading',
    size_px: 18,
    leading_num: 1.9,
    flow_em: 2.0,
    summary: 'Font serif dengan ruang antar paragraf lebih lega.',
  },
  {
    preset_id: 'compact',
    label: 'Compact (.typeset-compact)',
    class_name: 'typeset typeset-compact',
    size_px: 14,
    leading_num: 1.6,
    flow_em: 1.0,
    summary: 'Mode padat untuk panel informasi atau sidebar.',
  },
  {
    preset_id: 'large',
    label: 'Large (.typeset-large)',
    class_name: 'typeset typeset-large',
    size_px: 16,
    leading_num: 2.0,
    flow_em: 2.0,
    summary: 'Mode aksesibilitas dengan line-height dan jarak lebih longgar.',
  },
]

export const MOCK_STREAMING_BLOCKS = [
  {
    block_id: 'b1',
    block_type: 'heading',
    text_body: 'Ringkasan Evaluasi Hybrid Retrieval',
  },
  {
    block_id: 'b2',
    block_type: 'paragraph',
    text_body:
      'Setiap blok baru hanya memakai margin-block-start sehingga blok sebelumnya tidak bergeser saat streaming berlangsung.',
  },
  {
    block_id: 'b3',
    block_type: 'list',
    items_list: [
      'Dense vector menangkap makna semantik pertanyaan.',
      'BM25 menjaga presisi pada istilah teknis atau kode ID.',
      'Reranker menyusun ulang top-5 kandidat sebelum dikirim ke LLM.',
    ],
  },
  {
    block_id: 'b4',
    block_type: 'quote',
    text_body:
      'Append-stability memastikan tampilan respons tetap tenang saat token terus bertambah.',
  },
]

export const MOCK_TYPESET_BENCHMARK_ROWS = [
  {
    method_name: 'Vector Only',
    top_k: 5,
    recall_pct: '81.4%',
    precision_pct: '76.2%',
    latency_ms: '62 ms',
    notes_text: 'Cepat untuk pertanyaan konseptual',
  },
  {
    method_name: 'BM25 Keyword',
    top_k: 5,
    recall_pct: '74.0%',
    precision_pct: '83.5%',
    latency_ms: '28 ms',
    notes_text: 'Unggul untuk kode error & nama fungsi',
  },
  {
    method_name: 'Hybrid + Reranker',
    top_k: 5,
    recall_pct: '92.8%',
    precision_pct: '89.1%',
    latency_ms: '142 ms',
    notes_text: 'Direkomendasikan untuk produksi',
  },
]
