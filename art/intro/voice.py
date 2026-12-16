import sys, json, numpy as np, soundfile as sf
sys.path.insert(0, '/home/claude/intro'); from script import SCENES
from kokoro_onnx import Kokoro
k = Kokoro('/home/claude/kokoro/kokoro-v1.0.onnx', '/home/claude/kokoro/voices-v1.0.bin')  # v1.65.1: full-quality model (int8 sounded flatter)
ARG = sys.argv[1] if len(sys.argv) > 1 else 'af_heart'   # a voice name, or a blend like af_heart+af_bella:0.6
if '+' in ARG: n1, rest = ARG.split('+'); n2, w = rest.split(':'); VOICE = k.get_voice_style(n1) * float(w) + k.get_voice_style(n2) * (1 - float(w))
else: VOICE = ARG
LANG = 'en-gb' if ARG.startswith(('bf_', 'bm_')) else 'en-us'
SR = 24000; LEAD = 0.6
byname = dict(SCENES)
from script import LESSONS
only = sys.argv[2:]  # optional: lesson ids to (re)make
for lid, title, scenes in LESSONS:
    if only and lid not in only: continue
    out = [np.zeros(int(SR * LEAD), np.float32)]; t = LEAD; timing = []
    for name in scenes:
        sc = {'scene': name, 'start': t, 'lines': []}
        for line in byname[name]:
            line, gap, speed = line if isinstance(line, tuple) else (line, 0.35, 1.04)
            a, sr = k.create(line, voice=VOICE, speed=speed, lang=LANG); assert sr == SR
            sc['lines'].append({'text': line, 'start': t, 'end': t + len(a) / SR}); out.append(a.astype(np.float32)); t += len(a) / SR
            out.append(np.zeros(int(SR * gap), np.float32)); t += gap
        sc['end'] = t; timing.append(sc)
    sf.write(f'/home/claude/intro/voice-{lid}.wav', np.concatenate(out), SR)
    json.dump({'id': lid, 'title': title, 'scenes': timing}, open(f'/home/claude/intro/timing-{lid}.json', 'w'), indent=1)
    print('%-11s %5.1f s' % (lid, t), flush=True)
