"""Rebuild the optional offline audio assets with Python 3, numpy, scipy and soundfile."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from time import sleep
from urllib.request import urlopen

import numpy as np
import soundfile as sf
from scipy.signal import butter, resample_poly, sosfilt

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "node_modules/.cache/studio/sources"
OUT = ROOT / "public/audio/acoustic-studio"
REV = "9f04cf9a734527edfbb0a4eee1f674e45bbf71bc"
BASE = f"https://raw.githubusercontent.com/sfzinstruments/virtuosity_drums/{REV}/Samples"


def repeats(*counts):
    return [[f"{v}_rr{n}" for n in range(1, count + 1)] for v, count in counts]


# Each group contains alternate performances at a similar playing strength.
# Shells without recorded round robins use neighbouring real velocity layers.
# instrument: articulation, main microphone, layers, slot length (ms), pan
KIT = {
    "kick": ("kick_snon", "kickmic", repeats((2, 2), (3, 2), (4, 2)), 800, 0),
    "snare": ("snare_center", "snaremic", [[7, 8, 9, 10], [19, 21, 20, 22], [30, 32, 31, 33]], 950, 0),
    "closed-hat": ("hh_closed", "oh", repeats((2, 4), (3, 4), (4, 4)), 360, -.24),
    "open-hat": ("hh_open", "oh", repeats((2, 2), (3, 3), (4, 3)), 1400, -.24),
    "tom-high": ("htom_center", "mid", [[4, 5], [9, 10], [14, 15]], 1150, -.32),
    "tom-mid": ("htom_center", "mid", [[3, 6], [8, 11], [13, 16]], 1250, 0),
    "tom-low": ("ltom_center", "mid", [[4, 5], [9, 10], [14, 15]], 1400, .36),
    "ride": ("ride_ride", "oh", repeats((1, 2), (2, 4), (3, 2)), 2400, .32),
    "crash": ("crash_crash", "oh", repeats((2, 2), (3, 2)), 3200, -.38),
}


def path(mic, articulation, take):
    return f"{mic}/{articulation.split('_')[0]}/{mic}_{articulation}_vl{take}.flac"


def download(name):
    dest = CACHE / name
    if dest.exists():
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    for attempt in range(4):
        try:
            with urlopen(f"{BASE}/{name}", timeout=45) as response:
                data = response.read()
            if not data.startswith(b"fLaC"):
                raise ValueError(f"Invalid FLAC: {name}")
            dest.write_bytes(data)
            return
        except OSError:
            if attempt == 3:
                raise
            sleep(2 ** attempt)


def fetch():
    files = [path(mic, art, take) for art, main, layers, _, _ in KIT.values()
             for layer in layers for take in layer for mic in (main, "room")]
    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(download, files))
    print(f"{len(files)} microphone recordings ready.")


RATE = 44100
# Match early energy between alternate strikes. The player applies the actual
# written velocity and the instrument fader after selecting a performance.
RMS = {"kick": .31, "snare": .18, "closed-hat": .10, "open-hat": .13,
       "tom-high": .22, "tom-mid": .23, "tom-low": .25, "ride": .13, "crash": .18}


def rms(x):
    return np.sqrt(np.mean(x ** 2))


def render(name, art, mic, take, ms, pan):
    direct, rate = sf.read(CACHE / path(mic, art, take), always_2d=True)
    room, room_rate = sf.read(CACHE / path("room", art, take), always_2d=True)
    assert rate == room_rate == 48000 and room.shape[1] == 2
    length = min(len(direct), len(room))
    cutoff = {"kick": 30, "closed-hat": 600, "open-hat": 450, "ride": 390, "crash": 220}.get(name, 55)
    highpass = butter(2, cutoff, "highpass", fs=rate, output="sos")
    direct = sosfilt(highpass, direct[:length], axis=0)
    room = sosfilt(highpass, room[:length], axis=0)
    # Trim both mics together, retaining the natural arrival delay of the room.
    envelope = np.max(np.abs(direct), axis=1)
    onset = np.argmax(envelope > .05 * envelope.max())
    start = max(0, onset - 48)
    direct, room = direct[start:], room[start:]
    # Narrow the main stereo pair before positioning it from the drummer's seat.
    center = direct.mean(axis=1, keepdims=True)
    dry = center + .34 * (direct - center)
    dry /= np.sqrt(np.mean(dry[:6000] ** 2, axis=0))
    dry = np.broadcast_to(dry, (len(dry), 2)) * np.sqrt([1 - pan, 1 + pan])
    # Room mics face the player. Keep the ambience broad but below the direct hit.
    wet = room[:, ::-1] / rms(room[:6000])
    mix = dry + (.15 if name == "kick" else .22) * wet
    # The kit has two toms. Tune separate high-tom takes down four semitones
    # for the middle voice, preserving the original rate during playback.
    up, down = (463, 400) if name == "tom-mid" else (147, 160)
    mix = resample_poly(mix, up, down, axis=0)
    slot = np.zeros((ms * RATE // 1000, 2))
    n = min(len(mix), len(slot) - RATE // 100)
    mix = mix[:n]
    mix[:16] *= np.linspace(0, 1, 16)[:, None]
    tail = min(n // 2, int(RATE * .65))
    mix[-tail:] *= np.cos(np.linspace(0, np.pi / 2, tail))[:, None] ** 2
    # Gently round only the highest transients. Do not flatten the natural tail.
    gain = RMS[name] / rms(mix[:RATE // 8])
    for _ in range(4):
        x = mix * gain
        excess = np.maximum(np.abs(x) - .56, 0)
        result = x + np.sign(x) * (.37 * np.tanh(excess / .37) - excess)
        gain *= RMS[name] / rms(result[:RATE // 8])
    slot[:n] = result
    return slot


def build():
    fetch()
    OUT.mkdir(parents=True, exist_ok=True)
    lines = [
        "// Generated by scripts/build-acoustic-studio.py. Each layer lists its number of takes.",
        'import type { DrumInstrument } from "../../../domain/rhythm/drums";',
        "",
        "export const STUDIO_BANKS = {",
    ]
    for name, (art, mic, layers, ms, pan) in KIT.items():
        takes = [render(name, art, mic, v, ms, pan) for layer in layers for v in layer]
        sf.write(OUT / f"{name}.wav", np.concatenate(takes), RATE, subtype="PCM_16")
        counts = [len(layer) for layer in layers]
        lines.append(f'  "{name}": {{ slotMs: {ms}, layers: {counts} }},')
        print(name, len(takes))
    lines.append("} as const satisfies Record<DrumInstrument, { slotMs: number; layers: readonly number[] }>;")
    (ROOT / "src/features/drums/audio/studioBanks.ts").write_text(
        "\n".join(lines) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    build()
