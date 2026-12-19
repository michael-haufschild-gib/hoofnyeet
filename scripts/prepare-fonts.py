# /// script
# requires-python = ">=3.10"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1"]
# ///
"""Run with uv run scripts/prepare-fonts.py after changing a local font.

Keep every glyph, script, metric and shaping pair. Omit PostScript glyph
labels from the web copies. Font names, credits and notices stay intact.
"""

from io import BytesIO
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.ttLib.woff2 import WOFF2FlavorData


def unwrapped(font: TTFont, tag: str) -> bytes:
    if tag == "glyf":
        # Canonicalize repeated point flags. The WOFF2 transform can store
        # the same contour as separate runs in the display face.
        font["glyf"].ensureDecompiled()
    data = bytearray(font.getTableData(tag))
    if tag == "post":
        # Only the type and optional list of internal glyph names differ.
        return data[4:32]
    if tag == "head":
        # WOFF2 recomputes checkSumAdjustment and sets the compressed flag.
        data[8:12] = bytes(4)
        data[16] &= 0xF7
    return bytes(data)


def encode(source: Path) -> bytes:
    result = BytesIO()
    with TTFont(source, lazy=True, recalcTimestamp=False, recalcBBoxes=False) as font:
        font["post"].formatType = 3.0
        font.flavor = "woff2"
        font.flavorData = WOFF2FlavorData(transformedTables={"glyf", "loca", "hmtx"})
        font.save(result)
    with TTFont(source, lazy=True, recalcBBoxes=False) as original, TTFont(
        result, lazy=True, recalcBBoxes=False
    ) as web:
        if set(original.reader.keys()) != set(web.reader.keys()):
            raise ValueError(f"Changed table list in {source.name}")
        for tag in original.reader.keys():
            if unwrapped(original, tag) != unwrapped(web, tag):
                raise ValueError(f"Table {tag} changed in {source.name}")
        return result.getvalue()


def main():
    root = Path(__file__).resolve().parents[1]
    for source in sorted((root / "assets/source-fonts").glob("*.ttf")):
        # Vite embeds the title face in CSS to avoid a second round trip.
        directory = "assets/lettering" if source.stem == "lilita-one" else "public/fonts"
        target = root / directory / (source.stem + ".woff2")
        target.parent.mkdir(exist_ok=True, parents=True)
        data = encode(source)
        target.write_bytes(data)
        print(f"{target.name}: {source.stat().st_size:,} → {len(data):,} bytes")


if __name__ == "__main__":
    main()
