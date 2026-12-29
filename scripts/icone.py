"""Esporta l'icona di Rep nei formati per browser, iPhone e installazione.

Sorgente: scripts/icona-master.png (renderizzata da scripts/icona-master.svg).
Il simbolo rispetta gia' la zona sicura circolare Android, quindi anche la
versione maskable usa la tela piena senza bordi aggiunti.
Uso: python3 scripts/icone.py  (serve solo Pillow)
"""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
SOURCE = Path(__file__).resolve().parent / "icona-master.png"


def esporta(sorgente: Image.Image, lato: int) -> Image.Image:
    return sorgente.resize((lato, lato), Image.Resampling.LANCZOS)


if __name__ == "__main__":
    PUBLIC.mkdir(exist_ok=True)
    with Image.open(SOURCE) as originale:
        sorgente = originale.convert("RGB")
    if sorgente.width != sorgente.height:
        raise ValueError("L'icona sorgente deve essere quadrata")
    for nome, lato in [
        ("favicon.png", 32),
        ("apple-touch-icon.png", 180),
        ("icon-192.png", 192),
        ("icon-512.png", 512),
        ("icon-maskable-512.png", 512),
    ]:
        esporta(sorgente, lato).save(PUBLIC / nome, optimize=True)
    print("Icone generate in", PUBLIC)
