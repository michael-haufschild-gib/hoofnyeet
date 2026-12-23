# /// script
# requires-python = ">=3.10"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1"]
# ///
"""Run with uv run scripts/prepare-fonts.py after changing a local font.

Keep every glyph, script, metric and shaping pair in the complete web
copies. Also build small Nunito faces for the English UI. Only internal
PostScript glyph labels are redundant. Font names and notices stay intact.
"""

from io import BytesIO
from pathlib import Path

from fontTools import subset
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


def compress(font: TTFont) -> BytesIO:
    result = BytesIO()
    font["post"].formatType = 3.0
    font.flavor = "woff2"
    font.flavorData = WOFF2FlavorData(transformedTables={"glyf", "loca", "hmtx"})
    font.save(result)
    return result


def encode(source: Path) -> bytes:
    with TTFont(source, lazy=True, recalcTimestamp=False, recalcBBoxes=False) as font:
        result = compress(font)
    with TTFont(source, lazy=True, recalcBBoxes=False) as original, TTFont(
        result, lazy=True, recalcBBoxes=False
    ) as web:
        if set(original.reader.keys()) != set(web.reader.keys()):
            raise ValueError(f"Changed table list in {source.name}")
        for tag in original.reader.keys():
            if unwrapped(original, tag) != unwrapped(web, tag):
                raise ValueError(f"Table {tag} changed in {source.name}")
        return result.getvalue()


def labels(source: Path) -> bytes:
    # Match the unicode-range split in app/globals.css. Keep combining
    # marks with Latin-1 and all symbols, including common ligatures.
    with TTFont(source, recalcTimestamp=False, recalcBBoxes=False) as font:
        wanted = {}
        for u, name in font.getBestCmap().items():
            if u < 0x100 or 0x300 <= u < 0x400 or u >= 0x2000:
                wanted[u] = name
            elif not (u < 0x530 or 0x1E00 <= u < 0x1F00):
                raise ValueError(f"Add U+{u:04X} to the Nunito fallback ranges")
        options = subset.Options(
            layout_features=["*"],
            name_IDs=["*"],
            name_languages=["*"],
            name_legacy=True,
            notdef_outline=True,
            recommended_glyphs=True,
        )
        keep = subset.Subsetter(options)
        keep.populate(unicodes=wanted.keys())
        keep.subset(font)
        names = font.getGlyphOrder()
        result = compress(font)
    with TTFont(source) as original, TTFont(result) as web:
        # Subsetting reindexes the glyphs. Compare outlines in the retained
        # order, including marks, components and shaping substitutions.
        source_names = dict(zip(web.getGlyphOrder(), names, strict=True))
        if {u: source_names[k] for u, k in web.getBestCmap().items()} != wanted:
            raise ValueError(f"Changed label coverage in {source.name}")
        ink, copy = original["glyf"], web["glyf"]
        for label, master in source_names.items():
            if (
                original["hmtx"][master] != web["hmtx"][label]
                or ink[master].getCoordinates(ink) != copy[label].getCoordinates(copy)
            ):
                raise ValueError(f"Glyph {master} changed in {source.name}")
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
        if source.stem.startswith("nunito-"):
            ui = target.with_name(source.stem + "-ui.woff2")
            data = labels(source)
            ui.write_bytes(data)
            print(f"{ui.name}: {len(data):,} bytes")


if __name__ == "__main__":
    main()
