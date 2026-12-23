"""Compiled regular expressions for tokenization and old Indonesian spelling."""

import re

OLD_SPELLING_MARKERS = re.compile(r"(?:oe|dj|tj|nj|sj|ch)")
TOKEN_RE = re.compile(r"[a-z0-9]+")
