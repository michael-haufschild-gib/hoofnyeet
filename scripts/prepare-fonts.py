# /// script
# requires-python = ">=3.10"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1"]
# ///
"""Run with uv run scripts/prepare-fonts.py after changing a local font.

Use WOFF2 as a lossless wrapper. Preserve all scripts, shaping, names,
notices and glyphs, including letters outside the current UI.
"""

from io import BytesIO
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.ttLib.woff2 import compress


def unwrapped(font: TTFont, tag: str) -> bytes:
    data = bytearray(font.getTableData(tag))
    if tag == "head":
        # WOFF2 recomputes checkSumAdjustment and sets the compressed flag.
        data[8:12] = bytes(4)
        data[16] &= 0xF7
    return bytes(data)


def encode(source: Path) -> bytes:
    result = BytesIO()
    compress(source, result, transform_tables=set())
    with TTFont(source, lazy=True) as original, TTFont(result, lazy=True) as web:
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
