"""Generate the x32 sound scheme's 13 original, soft musical cues.

Usage: python scripts/generate-cues.py [output-directory]
Without a directory, the WAVs in static/sounds/x32 are overwritten.

Requires music21 (10.5.3 used) and numpy (2.5.5 used). music21 holds each short
score and supplies timing and pitch frequencies; numpy synthesizes the audio.
No samples or external audio are used. Regeneration is optional; the WAVs are
checked into the repository.
"""
from pathlib import Path
import sys
import wave

import numpy as np
from music21 import chord, note, stream, tempo, volume

ROOT = Path(__file__).resolve().parents[1] / "static" / "sounds" / "x32"
SR = 22050
# name: bpm, seconds, peak dBFS, decay seconds, [(beat, pitches, beats, velocity)]
CUES = {
    "sent": (120, .42, -15, .13, [(0, "A4", .25, 60), (.16, "D5", .5, 72)]),
    "received": (120, .70, -12, .22, [(0, "F#5", .3, 70), (.26, "D5", .7, 64)]),
    "notification": (100, 1.6, -12, .36, [(0, "F#5 A5", .6, 58), (.6, "D5 F#5", 1.8, 60), (.6, "D4 A4", 1.8, 40)]),
    "typing": (120, .60, -22, .035, [(0, "D5", .1, 60), (.26, "A4", .1, 50), (.52, "B4", .1, 56)]),
    # Recording starts only after this cue ends, so keep it short.
    "voice_start": (120, .40, -16, .10, [(0, "A4", .2, 56), (.18, "E5", .4, 66)]),
    "voice_end": (120, .65, -15, .20, [(0, "E5", .2, 62), (.2, "A4 C#5", .8, 62)]),
    "voice_cancel": (120, .80, -16, .17, [(0, "A4", .25, 62), (.28, "F4", .25, 56), (.56, "D4", .8, 52)]),
    "call_connect": (120, 1.1, -13, .32, [(0, "D4", .5, 55), (.25, "A4", .5, 60), (.5, "D5 F#5", 1.2, 60)]),
    "call_end": (100, 1.5, -13, .38, [(0, "F#5", .5, 64), (.33, "D5", .5, 58), (.66, "A4 D4", 1.5, 54)]),
    "call_error": (100, 1.7, -14, .26, [(0, "A4", .4, 64), (.4, "F4", .5, 58), (1.2, "A4", .4, 58), (1.6, "D4 F4", 1, 54)]),
    "call_busy": (100, 2.4, -14, .20, [(0, "F4 A4", .6, 64), (1.2, "F4 A4", .6, 64), (2.4, "F4 A4", .6, 64)]),
    # Incoming and outgoing loop; both fade to silence before repeating.
    "call_outgoing": (72, 4.0, -15, .60, [(0, "D4 A4", 1.5, 56), (.75, "F#4 D5", 2, 50)]),
    "call_incoming": (84, 60 / 84 * 10, -10, .60, [
        (0, "F#5", 1, 68), (.5, "A5", .5, 62), (1, "D5", 1, 64), (2, "E5", .5, 62), (2.5, "F#5", .5, 66),
        (3, "A4", 1, 58), (4, "B4", 1, 62), (4.5, "D5", .5, 64), (5, "G5", 1, 68), (6, "F#5", .5, 64),
        (6.5, "E5", .5, 60), (7, "D5", 2, 62),
        (0, "D3 A3", 2, 44), (2, "A3 C#4", 2, 40), (4, "G3 B3", 2, 42), (6, "A3 E4", 1, 40), (7, "D3 A3 F#4", 2, 42),
    ]),
}


def build_score(bpm, events):
    score = stream.Stream()
    score.insert(0, tempo.MetronomeMark(number=bpm))
    for beat, pitches, beats, velocity in events:
        item = chord.Chord(pitches.split()) if " " in pitches else note.Note(pitches)
        item.quarterLength = beats
        item.volume = volume.Volume(velocity=velocity)
        score.insert(beat, item)
    return score


def tone(f, duration, decay, n):
    """Mallet/electric-piano voice: rounded attack, few fast-fading upper partials."""
    t = np.arange(n) / SR
    dec = decay * (440 / f) ** .35
    x = np.zeros(n)
    for harmonic, amplitude, k in ((1, 1, 1), (2, .16, .6), (3, .05, .35), (4, .035, .18)):
        x += amplitude * np.sin(2 * np.pi * f * harmonic * t) * np.exp(-t / (dec * k))
    x += .12 * np.sin(2 * np.pi * f * 1.0025 * t) * np.exp(-t / (dec * 1.2))
    attack = .012
    x *= np.where(t < attack, .5 - .5 * np.cos(np.pi * np.minimum(t / attack, 1)), 1)
    return x * np.exp(-np.clip((t - duration) / .25, 0, None) * 2)


def render(bpm, seconds, peak, decay, events):
    n = round(seconds * SR)
    dry = np.zeros(n)
    for entry in build_score(bpm, events).flatten().secondsMap:
        item = entry["element"]
        if not isinstance(item, (note.Note, chord.Chord)):
            continue
        start = round(entry["offsetSeconds"] * SR)
        gain = (item.volume.velocity / 127) ** 1.4
        for pitch in item.pitches:
            dry[start:] += gain * tone(pitch.frequency, entry["durationSeconds"], decay, n - start)
    wet = dry.copy()  # small, quiet room
    for ms, gain in ((23, .13), (41, .10), (67, .07), (103, .045)):
        delay = int(ms * SR / 1000)
        wet[delay:] += gain * dry[:-delay]
    fade = min(int(.3 * seconds * SR), int(.35 * SR))
    wet[-fade:] *= .5 + .5 * np.cos(np.linspace(0, np.pi, fade))
    return wet / np.abs(wet).max() * 10 ** (peak / 20)


def main():
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT
    out.mkdir(parents=True, exist_ok=True)
    for name, cue in CUES.items():
        samples = np.round(render(*cue) * 32767).astype("<i2")
        with wave.open(str(out / f"{name}.wav"), "wb") as wav:
            wav.setparams((1, 2, SR, 0, "NONE", "not compressed"))
            wav.writeframes(samples.tobytes())


if __name__ == "__main__":
    main()
