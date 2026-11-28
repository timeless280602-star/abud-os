"""Offline-first speech recognition. Report fixed error codes, never raw paths or audio."""
import json
import sys
from pathlib import Path


def main():
    try:
        from faster_whisper import WhisperModel
    except Exception:
        return {'error': 'dependency'}
    try:
        model = WhisperModel('small', device='cpu', compute_type='int8',
                             local_files_only='--cached-only' in sys.argv[3:])
    except Exception:
        return {'error': 'model'}
    try:
        language = None if sys.argv[2] == 'auto' else sys.argv[2]
        options = dict(language=language, vad_filter=True, beam_size=3)
        if '--vocabulary-file' in sys.argv[3:]:
            index = sys.argv.index('--vocabulary-file', 3)
            with Path(sys.argv[index + 1]).open(encoding='utf-8') as hint:
                vocabulary = hint.read(501).strip()
            if len(vocabulary) > 500:
                return {'error': 'audio'}
            if vocabulary:
                options['initial_prompt'] = vocabulary
        segments, _ = model.transcribe(sys.argv[1], **options)
        return {'text': ' '.join(s.text.strip() for s in segments)}
    except Exception:
        return {'error': 'audio'}


if __name__ == '__main__':
    print(json.dumps(main(), ensure_ascii=True))
