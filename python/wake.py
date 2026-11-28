import sys,json
try:
    import numpy as np
    import sounddevice as sd
    from openwakeword.model import Model
    config=json.loads(sys.stdin.readline())
    model=Model(wakeword_models=[config['model']],inference_framework='onnx')
    with sd.InputStream(samplerate=16000,channels=1,dtype='int16',blocksize=1280) as stream:
        print(json.dumps({'status':'ready'}),flush=True)
        while True:
            frame,overflow=stream.read(1280)
            if overflow:continue
            scores=model.predict(frame.flatten())
            if any(float(v)>=0.65 for v in scores.values()):
                print(json.dumps({'status':'wake'}),flush=True);break
except Exception as e:
    print(json.dumps({'status':'error','message':str(e)}),flush=True);sys.exit(1)
