"""Generate the minimal scheme's isolated, non-musical feedback signals.

Requires music21==9.7.1. music21 supplies the frequency for a single pitch;
the renderer creates a short sine burst, with no score, sequence or melody.
Regeneration is optional; the WAVs are checked into the repository.
"""
from pathlib import Path
from math import sin, pi
from array import array
from music21.pitch import Pitch
import sys
import wave

ROOT = Path(__file__).resolve().parents[1] / "static" / "sounds" / "minimal"
RATE = 22050
# Per-event isolated tone and duration in seconds.
CUES = {"sent": ("E5", 0.075), "received": ("C5", 0.110), "notification": ("G5", 0.165)}
ROOT.mkdir(parents=True, exist_ok=True)
for cue, (pitch, seconds) in CUES.items():
    f = Pitch(pitch).frequency
    n = round(RATE * seconds)
    ramp = round(RATE * 0.012)
    samples = array("h", (round(0.24 * 32767 * min(1, i / ramp, (n-1-i) / ramp) * sin(2*pi*f*i/RATE)) for i in range(n)))
    if sys.byteorder != "little":
        samples.byteswap()
    with wave.open(str(ROOT / f"{cue}.wav"), "wb") as wav:
        wav.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        wav.writeframes(samples.tobytes())
