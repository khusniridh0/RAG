import unittest

from src.chunking.chunker import (
    TokenCounter,
    check_quality,
    chunk_document,
    clean_docling_markdown,
    extract_metadata,
    extract_references,
    infer_era_ejaan,
    normalize_pasal_value,
)
from src.chunking.constants import (
    BAGIAN_BATANG_TUBUH,
    BAGIAN_LAMPIRAN,
    BAGIAN_PENJELASAN,
)


class FakeTokenCounter(TokenCounter):
    """Fast deterministic word-based token counter for unit tests (no HF download)."""

    def __init__(self) -> None:
        self._tokenizer = None

    def count(self, text: str, add_special_tokens: bool = True) -> int:
        if not text:
            return 2 if add_special_tokens else 0
        words = len(text.split())
        return words + (2 if add_special_tokens else 0)

    def truncate_to_tokens(
        self, text: str, max_tokens: int, add_ellipsis: bool = False
    ) -> str:
        if max_tokens <= 0 or not text:
            return ""
        words = text.split()
        if len(words) <= max_tokens:
            return text
        if add_ellipsis and max_tokens > 1:
            return " ".join(words[:max_tokens]) + "..."
        return " ".join(words[:max_tokens])


class ChunkerTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tok = FakeTokenCounter()

    def test_clean_docling_markdown_removes_noise_and_preserves_multicol_table(self) -> None:
        raw = "\n".join(
            [
                "<!-- image -->",
                "PRESIDEN REPUBLIK INDONESIA",
                "- 2 -",
                "| www.hukumonline.com |",
                "| Jenis | Nilai |",
                "| --- | --- |",
                "| Pajak | 11% |",
            ]
        )
        cleaned = clean_docling_markdown(raw)
        joined = "\n".join(cleaned)
        self.assertNotIn("<!-- image -->", joined)
        self.assertNotIn("PRESIDEN REPUBLIK INDONESIA", joined)
        self.assertNotIn("- 2 -", joined)
        self.assertNotIn("hukumonline.com", joined)
        self.assertIn("| Jenis | Nilai |", joined)
        self.assertIn("| Pajak | 11% |", joined)

    def test_quality_gate_rejects_empty_short_and_corrupted_text(self) -> None:
        ok_empty, info_empty = check_quality("   \n  ", [])
        self.assertTrue(ok_empty is False)
        self.assertEqual(info_empty["reason"], "alpha_words<30")

        ok_zero, info_zero = check_quality("", [])
        self.assertFalse(ok_zero)
        self.assertEqual(info_zero["reason"], "empty_file")

        short = "Pasal 1 ayat satu singkat sekali."
        ok_short, info_short = check_quality(short, [short])
        self.assertFalse(ok_short)
        self.assertIn("alpha_words", str(info_short["reason"]))

        bad_chars = "\ufffd" * 40 + " kata " * 40
        ok_corrupt, info_corrupt = check_quality(bad_chars, [bad_chars])
        self.assertFalse(ok_corrupt)
        self.assertIn("ufffd_ratio", str(info_corrupt["reason"]))

        good_text = " ".join(["undang"] * 45)
        ok_good, info_good = check_quality(good_text, [good_text])
        self.assertTrue(ok_good)
        self.assertGreaterEqual(int(info_good["alpha_words"]), 30)

    def test_extract_metadata_and_old_spelling_era(self) -> None:
        lines = [
            "UNDANG-UNDANG REPUBLIK INDONESIA",
            "NOMOR 27 TAHUN 2022",
            "TENTANG",
            "PELINDUNGAN DATA PRIBADI",
            "DENGAN RAHMAT TUHAN YANG MAHA ESA",
        ]
        nomor_uu, tahun_uu, tentang = extract_metadata("UU_27_2022.md", lines)
        self.assertEqual(nomor_uu, "27")
        self.assertEqual(tahun_uu, 2022)
        self.assertIn("PELINDUNGAN DATA PRIBADI", tentang)
        self.assertEqual(infer_era_ejaan(tahun_uu), "eyd")

        _, old_year, _ = extract_metadata(
            "uu_1_1946.md",
            ["UNDANG-UNDANG NOMOR 1 TAHUN 1946", "TENTANG PERATURAN HUKUM PIDANA"],
        )
        self.assertEqual(old_year, 1946)
        self.assertEqual(infer_era_ejaan(old_year), "ejaan_lama")

    def test_normalize_pasal_variants(self) -> None:
        self.assertEqual(normalize_pasal_value("Pasal 27A."), "27A")
        self.assertEqual(normalize_pasal_value("Fatsal 12"), "12")
        self.assertEqual(normalize_pasal_value("Pasal II"), "II")

    def test_extract_references(self) -> None:
        text = (
            "Ketentuan sebagaimana dimaksud dalam Pasal 10 ayat (1) dan menurut Pasal 15 "
            "berlaku bagi seluruh pengendali data pribadi di wilayah hukum Indonesia. "
            "Sanksi diatur dalam Pasal 27A Undang-Undang Nomor 11 Tahun 2008."
        )
        ref_pasal, ref_uu, ref_uu_pasal = extract_references(
            text, own_uu_key="27/2022", own_pasal="5"
        )
        self.assertIn("10", ref_pasal)
        self.assertIn("15", ref_pasal)
        self.assertIn("11/2008", ref_uu)
        self.assertIn("11/2008#27A", ref_uu_pasal)

    def test_chunk_document_segments_batang_tubuh_penjelasan_lampiran_and_budget(self) -> None:
        long_sentence = " ".join(["pelindungan", "data", "pribadi", "wajib", "dijamin"] * 25)
        raw_md = f"""
UNDANG-UNDANG REPUBLIK INDONESIA
NOMOR 27 TAHUN 2022
TENTANG
PELINDUNGAN DATA PRIBADI

DENGAN RAHMAT TUHAN YANG MAHA ESA

Menimbang: bahwa pelindungan data pribadi merupakan hak asasi warga negara.

MEMUTUSKAN:
Menetapkan: UNDANG-UNDANG TENTANG PELINDUNGAN DATA PRIBADI.

BAB I
KETENTUAN UMUM

Pasal 1
(1) Data Pribadi adalah data tentang orang perseorangan yang teridentifikasi.
(2) Pemrosesan data wajib memperhatikan ketentuan Pasal 27A ayat (1).

BAB II
HAK SUBJEK DATA

Pasal 27A
(1) {long_sentence}
(2) Ketentuan lebih lanjut diatur dalam Undang-Undang Nomor 11 Tahun 2008 Pasal 40.

PENJELASAN
ATAS
UNDANG-UNDANG REPUBLIK INDONESIA NOMOR 27 TAHUN 2022

II. PASAL DEMI PASAL

Pasal 1
Cukup jelas.

Pasal 27A
Huruf a
Yang dimaksud dengan data pribadi adalah informasi mengenai identitas perseorangan.

LAMPIRAN
Daftar klasifikasi data pribadi strategis yang wajib dilindungi oleh penyelenggara.
"""
        chunks, metrics = chunk_document(
            workspace_id="ws-1",
            document_id="doc-1",
            source_file="UU_27_2022.pdf",
            raw_text=raw_md,
            is_active=True,
            token_counter=self.tok,
            embed_token_budget=96,
            header_token_budget=24,
        )
        self.assertTrue(chunks)
        self.assertNotIn("reason", metrics)

        sections = {c.bagian_dokumen for c in chunks}
        self.assertIn(BAGIAN_BATANG_TUBUH, sections)
        self.assertIn(BAGIAN_PENJELASAN, sections)
        self.assertIn(BAGIAN_LAMPIRAN, sections)

        for chunk in chunks:
            self.assertEqual(chunk.workspace_id, "ws-1")
            self.assertEqual(chunk.document_id, "doc-1")
            self.assertLessEqual(chunk.token_count, 96)

        batang_pasal_27a = [
            c
            for c in chunks
            if c.bagian_dokumen == BAGIAN_BATANG_TUBUH and c.pasal_norm == "27A"
        ]
        self.assertTrue(batang_pasal_27a)
        self.assertTrue(any("11/2008" in c.ref_uu for c in batang_pasal_27a))

        penj_27a = [
            c
            for c in chunks
            if c.bagian_dokumen == BAGIAN_PENJELASAN and c.penjelasan_untuk_pasal == "27A"
        ]
        self.assertTrue(penj_27a)

    def test_penjelasan_sepasal_demi_sepasal_splits_per_pasal(self) -> None:
        raw_md = """
UNDANG-UNDANG REPUBLIK INDONESIA
NOMOR 1 TAHUN 1946
TENTANG
PERATURAN HUKUM PIDANA

MEMUTUSKAN:
Menetapkan: PERATURAN HUKUM PIDANA.

Pasal I
Segala peraturan hukum pidana yang ada pada tanggal 8 Maret 1942 dinyatakan berlaku sementara.

Pasal VII
Ketentuan mengenai perubahan istilah hukum pidana dalam kitab undang-undang berlaku tetap.

Pasal VIII
Perubahan angka dan susunan pasal dalam Kitab Undang-undang Hukum Pidana ditetapkan lengkap.

PENJELASAN
ATAS
UNDANG-UNDANG NOMOR 1 TAHUN 1946

I. PENJELASAN UMUM
Penjelasan umum mengenai berlakunya kembali peraturan hukum pidana Hindia-Belanda.

PENJELASAN SEPASAL DEMI SEPASAL.

Pasal I sampai VI.
Penjelasan telah diberikan dibagian penjelasan umum.

Pasal VII. Tidak perlu diterangkan lagi.

Pasal VIII.
No. 1 Pasal 105, 130, 132 dan 133 dihapuskan dari ketentuan pidana yang berlaku sementara.
"""
        chunks, metrics = chunk_document(
            workspace_id="ws-1",
            document_id="doc-1946",
            source_file="1323941_UNDANG-UNDANG NOMOR 1 TAHUN 1946.md",
            raw_text=raw_md,
            is_active=True,
            token_counter=self.tok,
            embed_token_budget=448,
            header_token_budget=48,
        )
        self.assertTrue(chunks)
        self.assertNotIn("reason", metrics)

        penj_chunks = [c for c in chunks if c.bagian_dokumen == BAGIAN_PENJELASAN]
        self.assertFalse(
            any("PENJELASAN SEPASAL DEMI SEPASAL" in c.text for c in penj_chunks)
        )

        penj_vii = [c for c in penj_chunks if c.penjelasan_untuk_pasal == "VII"]
        self.assertEqual(len(penj_vii), 1)
        self.assertEqual(penj_vii[0].pasal, "VII")
        self.assertEqual(penj_vii[0].pasal_raw, "Pasal VII")
        self.assertIn("Tidak perlu diterangkan lagi", penj_vii[0].text)

        penj_viii = [c for c in penj_chunks if c.penjelasan_untuk_pasal == "VIII"]
        self.assertEqual(len(penj_viii), 1)
        self.assertEqual(penj_viii[0].pasal, "VIII")
        self.assertEqual(penj_viii[0].pasal_raw, "Pasal VIII")
        self.assertIn("Pasal 105", penj_viii[0].text)

        # Range header stays untagged instead of being mislabeled as solely Pasal I
        penj_range = [c for c in penj_chunks if "Pasal I sampai VI" in c.text]
        self.assertEqual(len(penj_range), 1)
        self.assertIsNone(penj_range[0].penjelasan_untuk_pasal)
        self.assertNotIn("Pasal VII", penj_range[0].text)
        self.assertNotIn("Pasal VIII", penj_range[0].text)

    def test_extract_metadata_stops_at_markdown_table_menimbang(self) -> None:
        raw_lines = clean_docling_markdown(
            "\n".join(
                [
                    "<!-- image -->",
                    "## PRESIDEN REPUBLIK INDONESIA",
                    "## UNDANG-UNDANG NOMOR 8 TAHUN 1946 TENTANG",
                    "## PERATURAN HUKUM ACARA PIDANA GUNA PENGADILAN TENTARA.",
                    "## PRESIDEN REPUBLIK INDONESIA",
                    "| Menimbang | : | bahwa sebelum membentuk Undang-undang hukum acara |",
                    "|-----------|---|--------------------------------------------------|",
                    "| Mengingat | : | pasal 5 ayat 1 Undang-Undang Dasar;              |",
                ]
            )
        )
        nomor_uu, tahun_uu, tentang = extract_metadata(
            "1323948_undang-undang nomor 8 tahun 1946.md",
            raw_lines,
        )
        self.assertEqual(nomor_uu, "8")
        self.assertEqual(tahun_uu, 1946)
        self.assertEqual(
            tentang, "PERATURAN HUKUM ACARA PIDANA GUNA PENGADILAN TENTARA"
        )
        self.assertNotIn("|", tentang)
        self.assertNotIn("Menimbang", tentang)

        # Also stop on table separator rows directly under TENTANG
        sep_lines = clean_docling_markdown(
            "\n".join(
                [
                    "UNDANG-UNDANG NOMOR 14 TAHUN 1946 TENTANG",
                    "PEMILIHAN KEPALA DESA.",
                    "|---|---|---|",
                    "| Menimbang | : | bahwa perlu diperluas |",
                ]
            )
        )
        _, _, tentang_sep = extract_metadata("uu_14_1946.md", sep_lines)
        self.assertEqual(tentang_sep, "PEMILIHAN KEPALA DESA")
        self.assertNotIn("|", tentang_sep)


if __name__ == "__main__":
    unittest.main()
