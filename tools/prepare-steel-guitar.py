"""Build the bundled guitar from Meta Steel Guitar v1.0.0 (CC0).

Run with Python, NumPy, SciPy and soundfile >= 0.13:
    python tools/prepare-steel-guitar.py meta-open-sound-meta-steel-guitar-wav.zip
"""

import hashlib
import io
from pathlib import Path
import re
import sys
import zipfile

import numpy as np
from scipy import signal
import soundfile as sf

DEST = Path(__file__).resolve().parents[1] / "public/audio/steel-guitar"
RATE = 48000


def pitch_ratio(audio, midi):
    # Estimate the tuning of the sustained part from the strongest low partial.
    segment = audio[int(.09 * RATE):int(.54 * RATE)]
    spectrum = abs(np.fft.rfft(segment * np.hanning(len(segment)), 262144))
    hz = np.fft.rfftfreq(262144, 1 / RATE)
    fundamental = 440 * 2 ** ((midi - 69) / 12)
    peaks = []
    for harmonic in range(1, 5):
        expected = fundamental * harmonic
        start, end = np.searchsorted(hz, [expected * .962, expected * 1.039])
        peak = start + np.argmax(spectrum[start:end])
        peaks.append((spectrum[peak], hz[peak] / expected))
    return max(peaks)[1]


def prepare(data, midi, target):
    stereo, rate = sf.read(io.BytesIO(data), always_2d=True)
    if rate != RATE:
        raise ValueError("Unexpected source rate")
    audio = stereo.mean(axis=1)
    # Remove recording lead-in, keeping the pick transient intact.
    onset = np.argmax(abs(audio) > .025 * max(abs(audio[:RATE])))
    audio = audio[max(0, onset - 144):][:4 * RATE]
    ratio = pitch_ratio(audio, midi)
    if abs(1200 * np.log2(ratio)) > 45:
        raise ValueError(f"Check source pitch for {target}")
    audio = signal.resample(audio, round(len(audio) * ratio))[:int(3.6 * RATE)]
    audio[:48] *= np.linspace(0, 1, 48)
    audio[-9600:] *= np.linspace(1, 0, 9600)
    rms = np.sqrt(np.mean(audio[:24000] ** 2))
    audio *= min(.115 / rms, .86 / np.max(abs(audio)))
    sf.write(target, audio, RATE, bitrate_mode="VARIABLE", compression_level=.35)
    decoded, _ = sf.read(target)
    cents = 1200 * np.log2(pitch_ratio(decoded, midi))
    print(f"{target.name} onset={onset / 48:.1f}ms source={1200*np.log2(ratio):+.1f}ct "
          f"encoded={cents:+.1f}ct peak={np.max(abs(decoded)):.3f} duration={len(decoded)/RATE:.2f}")


def build(archive):
    DEST.mkdir(parents=True, exist_ok=True)
    checksums = {name: digest for digest, name in
                 (line.split() for line in archive.read("SHA256SUMS").decode().splitlines())}
    channel = 0
    count = 0
    for line in archive.read("meta-steel-guitar.sfz").decode().splitlines():
        if master := re.match(r"<master> lochan=(\d+)", line):
            channel = int(master[1])
        region = re.match(r"<region> key=(\d+) sample=(\S+)", line)
        if not region or channel < 2 or "_Vel02_" not in region[2]:
            continue
        midi, name = int(region[1]), region[2]
        data = archive.read(name)
        if hashlib.sha256(data).hexdigest() != checksums[name]:
            raise ValueError(f"Checksum mismatch for {name}")
        # SFZ channels 2..7 correspond to guitar strings 6..1.
        prepare(data, midi, DEST / f"s{8-channel}-{midi}.mp3")
        count += 1
    if count != 125:
        raise ValueError(f"Expected 125 samples, got {count}")
    (DEST / "LICENSE.txt").write_bytes(archive.read("LICENSE"))


if __name__ == "__main__":
    with zipfile.ZipFile(sys.argv[1]) as source:
        build(source)
