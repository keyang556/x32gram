#!/usr/bin/env python3
"""Generate the short functional NVGram and Sona Telegram event tones.

Source: upstream synthesis implementations pinned in
static/licenses/NVGram-Sona-sounds.md. No other application code or audio.
"""
# The NVGram portion is derived from MIT-licensed code, copyright 2026
# Ashu Choudhury. The Sona portion is derived from GPL-3.0-or-later code.
# SPDX-License-Identifier: GPL-3.0-or-later
import math
from pathlib import Path
import struct
import wave

RATE = 48000

def save(path, samples):
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(RATE)
        f.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, x)) * 32767)) for x in samples))

# NVGram's functional UI earcons, not the duplicate Telegram assets.
def nvgram(notes):
    for hz, seconds in notes:
        n = max(1, int(RATE * seconds))
        attack = min(n, max(1, int(RATE * 0.006)))
        for i in range(n):
            t = i / RATE
            env = i / attack if i < attack else math.exp(-3.2 * (i - attack) / max(1, n - attack))
            yield 0 if hz <= 0 else 0.38 * env * (0.82 * math.sin(2 * math.pi * hz * t) + 0.18 * math.sin(4 * math.pi * hz * t))

# Sona Telegram's locally generated call signals (bells and telephone tones).
# The small bell pattern is an incoming-call alert, not a music track.
def sona(duration, bells, tones):
    out = [0.0] * int(duration * RATE)
    for start, seconds, hz, loud in bells:
        for i in range(int(seconds * RATE)):
            at, t = int(start * RATE) + i, i / RATE
            if at < len(out):
                fade = math.exp(-t * 9) * min(1, t * 400) * min(1, (seconds - t) * 50)
                out[at] += loud * fade * (math.sin(2 * math.pi * hz * t) + 0.25 * math.sin(4 * math.pi * hz * t))
    for start, seconds, frequencies, loud in tones:
        for i in range(int(seconds * RATE)):
            t = i / RATE
            fade = min(1, t * 50, (seconds - t) * 50)
            out[int(start * RATE) + i] += loud * fade * sum(math.sin(2 * math.pi * hz * t) for hz in frequencies)
    return out

def main():
    base = Path(__file__).resolve().parent.parent / "static" / "sounds"
    for name, notes in {
        "sent": ((587.33, 0.045), (0.0, 0.025), (880.0, 0.075)),
        "voice_start": ((659.25, 0.045), (0.0, 0.015), (880.0, 0.055)),
        "voice_cancel": ((523.25, 0.045), (0.0, 0.015), (349.23, 0.065)),
    }.items():
        save(base / "nvgram" / (name + ".wav"), nvgram(notes))
    ring = [(at + n * 0.13, 0.5, hz, 0.24) for at in (0.0, 0.75) for n, hz in enumerate((659.3, 784.0, 987.8, 784.0))]
    for name, spec in {
        "ring": (3.6, ring, []),
        "calling": (5.0, [], [(0.0, 1.6, (440, 480), 0.09)]),
        "connected": (0.35, [(0.0, 0.2, 659.3, 0.16), (0.1, 0.25, 987.8, 0.16)], []),
        "ended": (0.45, [(0.0, 0.25, 659.3, 0.16), (0.13, 0.3, 440.0, 0.16)], []),
        "busy": (2.1, [], [(n * 0.7, 0.35, (480, 620), 0.09) for n in range(3)]),
    }.items():
        save(base / "sona" / (name + ".wav"), sona(*spec))

if __name__ == "__main__":
    main()
