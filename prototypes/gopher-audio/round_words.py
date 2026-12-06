"""Audition gopher words drawn only from w, b, a, l, o, p, c, g, m."""
import argparse
from pathlib import Path

import speech_audition as audition

ALPHABET = set("wbalopcgm")
LINES = (
    ("Jerry", "Wabalo? Gomapa?", "wɑˈbɑlO? ɡOˈmɑpə?", .21),
    ("Frank", "Wom. Colamo wab.", "wɑm. kOˈlɑmO wɑb.", .20),
    ("Jerry", "Bocapa, palowa!", "ˈbOkəpə pəˈlOwə!", .15),
    ("Frank", "Palowa. Gomapa.", "pəˈlOwə. ɡOˈmɑpə.", .25),
)

if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for name in ("models", "portraits", "out"):
        p.add_argument("--" + name, required=True, type=Path)
    args = p.parse_args()
    written = {ch for _, caption, _, _ in LINES for ch in caption.lower() if ch.isalpha()}
    assert written == ALPHABET
    audition.LINES = LINES
    audition.TAKES = (("A", "New words / original voices",
                      {"Jerry": ("am_fenrir", 1.03, 1.0),
                       "Frank": ("am_michael", 1.04, 1.0)}),)
    audition.render(args.models, args.portraits, args.out)
    (args.out / "Gopher voice audition - two takes.mp4").rename(args.out / "Gopher language - new words.mp4")
