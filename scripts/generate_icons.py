from pathlib import Path

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
ICON_DIR = ROOT / "icons"
ICON_DIR.mkdir(exist_ok=True)


def make_icon(size: int) -> None:
    scale = size / 128
    image = Image.new("RGBA", (size, size), "#202321")
    draw = ImageDraw.Draw(image)

    margin = round(10 * scale)
    radius = max(2, round(25 * scale))
    draw.rounded_rectangle(
        (margin, margin, size - margin - 1, size - margin - 1),
        radius=radius,
        fill="#262b29",
        outline="#46534e",
        width=max(1, round(3 * scale)),
    )

    box = (
        round(34 * scale),
        round(32 * scale),
        round(88 * scale),
        round(83 * scale),
    )
    draw.rounded_rectangle(
        box,
        radius=max(2, round(10 * scale)),
        outline="#8fe5c0",
        width=max(1, round(6 * scale)),
    )
    dot_radius = max(2, round(11 * scale))
    dot_x = round(88 * scale)
    dot_y = round(84 * scale)
    draw.ellipse(
        (dot_x - dot_radius, dot_y - dot_radius, dot_x + dot_radius, dot_y + dot_radius),
        fill="#8fe5c0",
        outline="#19342d",
        width=max(1, round(3 * scale)),
    )
    image.save(ICON_DIR / f"icon{size}.png")


for icon_size in (16, 32, 48, 128):
    make_icon(icon_size)
