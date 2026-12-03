"""RC30 (PRD-11): who spoke when, estimated from the voice itself.

Numpy only, so it runs wherever faster-whisper runs (it already brings numpy). Each transcript segment gets
a voice fingerprint (mean and spread of MFCCs over voiced frames); segments are grouped by agglomerative
clustering on cosine distance. The labels are an estimate ("Pembicara 1", "Pembicara 2", ...), not identity.
"""
import numpy as np

SR = 16000


def _mel_filters(n_fft=512, n_mels=40, sr=SR, fmin=60.0, fmax=7600.0):
    def hz2mel(f):
        return 2595.0 * np.log10(1.0 + f / 700.0)

    def mel2hz(m):
        return 700.0 * (10 ** (m / 2595.0) - 1.0)
    mels = np.linspace(hz2mel(fmin), hz2mel(fmax), n_mels + 2)
    bins = np.floor((n_fft + 1) * mel2hz(mels) / sr).astype(int)
    fb = np.zeros((n_mels, n_fft // 2 + 1))
    for m in range(1, n_mels + 1):
        a, b, c = bins[m - 1], bins[m], bins[m + 1]
        for k in range(a, b):
            fb[m - 1, k] = (k - a) / max(1, b - a)
        for k in range(b, c):
            fb[m - 1, k] = (c - k) / max(1, c - b)
    return fb


_FB = _mel_filters()
_DCT = np.cos(np.pi / 40 * (np.arange(40)[None, :] + 0.5) * np.arange(20)[:, None])


def mfcc(samples):
    """20 MFCCs per 25 ms frame (10 ms hop) of 16 kHz mono audio, plus a voiced-frame mask."""
    x = np.asarray(samples, dtype=np.float64)
    if x.size < 400:
        return np.zeros((0, 20)), np.zeros(0, dtype=bool)
    x = np.append(x[0], x[1:] - 0.97 * x[:-1])
    n = 1 + (x.size - 400) // 160
    idx = np.arange(400)[None, :] + 160 * np.arange(n)[:, None]
    frames = x[idx] * np.hamming(400)
    power = np.abs(np.fft.rfft(frames, 512)) ** 2 / 512
    energy = frames.std(axis=1)
    logmel = np.log(np.maximum(power @ _FB.T, 1e-10))
    coeffs = logmel @ _DCT.T
    voiced = energy > max(1e-4, 0.25 * np.median(energy[energy > 0]) if np.any(energy > 0) else 1e-4)
    return coeffs, voiced


def frames_of(samples):
    c, voiced = mfcc(samples)
    c = c[voiced] if voiced.sum() >= 20 else c
    return c[:, 1:]  # c0 is loudness, not voice


def embedding(samples, center, scale):
    """Mean MFCC of a segment in units of the whole recording's spread (so it does not depend on segment count)."""
    c = frames_of(samples)
    if c.shape[0] < 10:
        return None
    return ((c - center) / scale).mean(axis=0)


def cluster(embs, threshold=0.9, max_speakers=6):
    """Average-linkage agglomerative clustering on the RMS distance between segment fingerprints."""
    n = len(embs)
    if n == 0:
        return []
    X = np.array(embs)
    d = np.sqrt(((X[:, None, :] - X[None, :, :]) ** 2).mean(axis=2))
    groups = [[i] for i in range(n)]
    while len(groups) > 1:
        best, pair = None, None
        for i in range(len(groups)):
            for j in range(i + 1, len(groups)):
                v = d[np.ix_(groups[i], groups[j])].mean()
                if best is None or v < best:
                    best, pair = v, (i, j)
        if best > threshold and len(groups) <= max_speakers:
            break
        i, j = pair
        groups[i] += groups[j]
        del groups[j]
    labels = [0] * n
    for k, g in enumerate(sorted(groups, key=min)):
        for i in g:
            labels[i] = k
    return labels


def label_segments(audio, segments, sr=SR):
    """Adds "speaker": "Pembicara N" to each segment (in place). Short segments take their neighbour's label."""
    embs, keep = [], []
    allf = frames_of(np.asarray(audio, dtype=np.float64)[: sr * 3600])
    if allf.shape[0] < 10:
        for s in segments:
            s['speaker'] = 'Pembicara 1'
        return 1 if segments else 0
    center, scale = allf.mean(axis=0), allf.std(axis=0) + 1e-6
    for i, s in enumerate(segments):
        a, b = int(s['start'] * sr), int(s['end'] * sr)
        e = embedding(audio[a:b], center, scale) if b - a >= sr * 1.0 else None
        if e is not None:
            embs.append(e)
            keep.append(i)
    labels = cluster(embs)
    by_index = dict(zip(keep, labels))
    last = 0
    for i, s in enumerate(segments):
        if i in by_index:
            last = by_index[i]
        s['speaker'] = 'Pembicara %d' % (by_index.get(i, last) + 1)
    return len(set(labels)) if labels else (1 if segments else 0)
