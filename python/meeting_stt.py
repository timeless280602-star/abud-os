"""Transcribe a meeting recording with faster-whisper, streaming progress as JSON lines.

Usage: meeting_stt.py <audio-path> <language|auto> <out-json>
stdout lines: {"progress": 0.0-1.0, "seconds": <processed>, "duration": <total>, "device": "cpu|cuda"}
The final transcript is written to <out-json> as {"text", "segments":[{"start","end","text","speaker"?}], "duration", "device", "language", "speakers"}.
Errors are reported as {"error": "<code>"} with fixed codes; raw paths and audio never appear in output.
"""
import json
import sys


def emit(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=True) + '\n')
    sys.stdout.flush()


def load_model():
    from faster_whisper import WhisperModel
    try:
        import ctranslate2
        if ctranslate2.get_cuda_device_count() > 0:
            try:
                return WhisperModel('small', device='cuda', compute_type='float16'), 'cuda'
            except Exception:
                pass  # CUDA libraries missing; CPU still works.
    except Exception:
        pass
    return WhisperModel('small', device='cpu', compute_type='int8'), 'cpu'


def main():
    if len(sys.argv) != 4:
        return {'error': 'usage'}
    try:
        import faster_whisper  # noqa: F401
    except Exception:
        return {'error': 'dependency'}
    try:
        model, device = load_model()
    except Exception:
        return {'error': 'model'}
    language = None if sys.argv[2] == 'auto' else sys.argv[2]

    def run(model, device):
        segments, info = model.transcribe(sys.argv[1], language=language, vad_filter=True, beam_size=3)
        duration = float(getattr(info, 'duration', 0) or 0)
        out = []
        for s in segments:
            text = s.text.strip()
            if text:
                out.append({'start': round(s.start, 1), 'end': round(s.end, 1), 'text': text})
            if duration > 0:
                emit({'progress': min(1.0, s.end / duration), 'seconds': round(s.end, 1), 'duration': round(duration, 1), 'device': device})
        return out, duration, getattr(info, 'language', language or 'auto')

    try:
        try:
            out, duration, lang = run(model, device)
        except RuntimeError:
            # A GPU can be detected while CUDA libraries (cuBLAS/cuDNN) are missing; the failure only
            # appears when decoding starts. Fall back to CPU once instead of failing the whole job.
            if device != 'cuda':
                raise
            from faster_whisper import WhisperModel
            model, device = WhisperModel('small', device='cpu', compute_type='int8'), 'cpu'
            out, duration, lang = run(model, device)
        speakers = 0
        try:
            # RC30 (PRD-11): estimated speaker turns from the voice itself; never fails the transcript.
            import os
            sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
            import diarize
            from faster_whisper import decode_audio
            emit({'stage': 'diarize'})
            speakers = diarize.label_segments(decode_audio(sys.argv[1], sampling_rate=16000), out)
        except Exception:
            for x in out:
                x.pop('speaker', None)
        with open(sys.argv[3], 'w', encoding='utf-8') as f:
            json.dump({'text': ' '.join(x['text'] for x in out), 'segments': out, 'duration': duration, 'device': device,
                       'language': lang, 'speakers': speakers}, f, ensure_ascii=False)
        return {'done': True}
    except Exception:
        return {'error': 'audio'}


if __name__ == '__main__':
    emit(main())
