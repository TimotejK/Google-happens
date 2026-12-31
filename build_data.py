#!/usr/bin/env python3
"""
Pretvori ../Gugl-Se-Zgodi-2026/top_100_slo_google_2026.csv in
../Gugl-Se-Zgodi-2026/illustrations.py v statično datoteko data.js
za GitHub Pages (brez fetch/CORS težav).
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

WEB_DIR = Path(__file__).resolve().parent
PRINT_DIR = WEB_DIR.parent / "Gugl-Se-Zgodi-2026"
OUT_JS = WEB_DIR / "data.js"

sys.path.insert(0, str(PRINT_DIR))

from generate_game import CATEGORIES, format_sl_volume, load_and_validate_cards  # noqa: E402
from illustrations import ILLUSTRATIONS, card_back_emblem_svg  # noqa: E402


def main() -> None:
    rows = load_and_validate_cards()
    cards = []
    for row in rows:
        rank = int(row["rang"])
        vol = int(row["mesecna_iskanja_ocena"])
        icon_id = row["ikona_id"].strip()
        cards.append(
            {
                "rank": rank,
                "term": row["iskalni_pojem"].strip(),
                "volume": vol,
                "volumeLabel": format_sl_volume(vol),
                "category": row["kategorija"].strip(),
                "desc": row["kratek_opis"].strip(),
                "source": row["vir_podatka"].strip(),
                "iconId": icon_id,
                "svg": ILLUSTRATIONS[icon_id],
            }
        )

    payload = {
        "categories": CATEGORIES,
        "cards": cards,
        "backEmblemSvg": card_back_emblem_svg(),
    }

    js_text = (
        "// Avtomatsko generirano z build_data.py — ne urejaj ročno.\n"
        f"window.GAME_DATA = {json.dumps(payload, ensure_ascii=False, separators=(',', ':'))};\n"
    )
    OUT_JS.write_text(js_text, encoding="utf-8")
    print(f"OK: Ustvarjen {OUT_JS.name} ({len(cards)} kart, {OUT_JS.stat().st_size:,} bajtov)")


if __name__ == "__main__":
    main()
