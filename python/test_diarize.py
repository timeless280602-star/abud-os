"""Synthetic check for diarize.py: two voices with different pitch and formants must get two labels."""
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import diarize  # noqa: E402

SR = 16000


def voice(f0, formants, seconds, seed):
    rng = np.random.default_rng(seed)
    t = np.arange(int(SR * seconds)) / SR
    vib = 1 + 0.02 * np.sin(2 * np.pi * 5 * t)
    src = sum(np.sin(2 * np.pi * f0 * k * vib * t) / k for k in range(1, 30))
    spec = np.fft.rfft(src)
    freqs = np.fft.rfftfreq(src.size, 1 / SR)
    env = sum(np.exp(-((freqs - f) / 120.0) ** 2) * g for f, g in formants)
    out = np.fft.irfft(spec * (env + 0.02), n=src.size)
    syll = (np.sin(2 * np.pi * 3 * t) > -0.3).astype(float)
    out = out * syll + 0.002 * rng.standard_normal(src.size)
    return out / (np.abs(out).max() + 1e-9) * 0.5


def test_two_speakers():
    a = lambda s: voice(110, [(700, 1.0), (1200, 0.6), (2600, 0.3)], 3, s)
    b = lambda s: voice(230, [(400, 1.0), (2300, 0.8), (3200, 0.4)], 3, s)
    parts = [a(1), b(2), a(3), b(4), a(5)]
    audio = np.concatenate(parts)
    segs, t = [], 0.0
    for p in parts:
        d = p.size / SR
        segs.append({'start': t, 'end': t + d, 'text': 'x'})
        t += d
    n = diarize.label_segments(audio, segs)
    labels = [s['speaker'] for s in segs]
    assert n == 2, labels
    assert labels[0] == labels[2] == labels[4] and labels[1] == labels[3] and labels[0] != labels[1], labels


def test_one_speaker_and_short():
    a = voice(140, [(600, 1.0), (1500, 0.5)], 3, 9)
    segs = [{'start': 0, 'end': 1.4, 'text': 'a'}, {'start': 1.4, 'end': 1.6, 'text': 'b'}, {'start': 1.6, 'end': 3.0, 'text': 'c'}]
    diarize.label_segments(a, segs)
    assert {s['speaker'] for s in segs} == {'Pembicara 1'}
    assert diarize.label_segments(np.zeros(10), []) == 0


if __name__ == '__main__':
    test_two_speakers()
    test_one_speaker_and_short()
    print('diarize ok')
