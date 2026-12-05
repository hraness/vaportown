"""Rebuild the music desk's GPU text from the same WOFF2 files as the HTML.

Run with Python 3 and Pillow built with WOFF2-capable FreeType.
"""

from hashlib import sha256
from json import dumps
from pathlib import Path
from string import ascii_letters, digits, punctuation

from PIL import Image, ImageDraw, ImageFont, PngImagePlugin

web = Path(__file__).resolve().parents[1] / "apps/web"
destination = web / "music/musicbox"
alphabet = sorted(set(" " + ascii_letters + digits + punctuation + "♯♭ø·–éÉèÈœ"))
atlas = Image.new("RGBA", (1024, 1024))
draw = ImageDraw.Draw(atlas)
faces = []
metadata = PngImagePlugin.PngInfo()
x = y = 2
row_height = 0

for style, size in [("Regular", 42), ("Bold", 64)]:
    filename = f"OpenMonoNerd-{style}.woff2"
    source = web / "public/fonts" / filename
    font = ImageFont.truetype(source, size)
    digest = sha256(source.read_bytes()).hexdigest()
    metadata.add_text(filename, digest)
    glyphs = {}
    for char in alphabet:
        left, top, right, bottom = font.getbbox(char, anchor="ls")
        width, height = right - left + 4, bottom - top + 4
        if x + width + 2 > atlas.width:
            x, y, row_height = 2, y + row_height + 2, 0
        if y + height + 2 > atlas.height:
            raise ValueError("Music desk glyphs exceed the shader's 1024px atlas")
        origin_x, baseline = 2 - left, 2 - top
        draw.text((x + origin_x, y + baseline), char, font=font, anchor="ls", fill="white")
        glyphs[char] = [x, y, width, height, origin_x, baseline, font.getlength(char)]
        row_height = max(row_height, height)
        x += width + 2
    faces.append({"size": size, "source": filename, "sha256": digest, "glyphs": glyphs})

atlas.save(destination / "type.png", pnginfo=metadata, optimize=True)
(destination / "type.json").write_text(dumps(faces, ensure_ascii=False, separators=(",", ":")) + "\n")
