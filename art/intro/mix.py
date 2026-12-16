# mix.py <lesson>: voice + anthem for one lesson with a 3 s title sting at each end.
# Music: full for the opening sting, eases down to a steady bed (no rising in the pauses), back to full for the closing sting, fades out.
import sys, json, subprocess, numpy as np, soundfile as sf
L = sys.argv[1]; SR = 48000; STING = 3.0; BED = 0.04  # bed = 4% of full (about 28 dB under), Yash 16 Dec
ANTHEM = '/home/claude/yash09vedak-droid/gravity-kart/client/public/music/chaos-club-anthem.mp3'
V = ("aresample=48000,highpass=f=70,equalizer=f=180:t=q:w=1:g=2.5,equalizer=f=3000:t=q:w=1.2:g=2,equalizer=f=7500:t=q:w=1:g=-2,"
     "acompressor=threshold=-20dB:ratio=2.5:attack=8:release=160:makeup=2,aecho=0.85:0.7:24|41:0.08|0.05,loudnorm=I=-16:TP=-2:LRA=11,aresample=48000")
def run(*a): subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *a], check=True)
run('-i', f'voice-{L}.wav', '-af', V, '-ac', '1', f'vpol-{L}.wav')
import os
if not os.path.exists('anthem48.wav'): run('-i', ANTHEM, '-af', 'loudnorm=I=-16:TP=-2:LRA=11,aresample=48000', '-ac', '2', 'anthem48.wav')
T = json.load(open(f'timing-{L}.json'))['scenes']; content = T[-1]['end'] + 0.6  # = render.py TOTAL
total = STING + content + STING
v, _ = sf.read(f'vpol-{L}.wav'); m, _ = sf.read('anthem48.wav')
n = int(total * SR); voice = np.zeros(n); i0 = int(STING * SR); voice[i0:i0 + len(v)] = v[: n - i0]
OPEN, CLOSE = 16.0, 56.75  # anthem seconds: its loudest steady stretches (chosen by level analysis)
t = np.arange(n) / SR; c_end = STING + content
loop = np.tile(m, (n // len(m) + 3, 1)); a0 = int(OPEN * SR); main = loop[a0:a0 + n]
sw = c_end - 1.2; b0 = int((CLOSE - 1.2) * SR); endm = np.zeros_like(main); k0 = int(sw * SR); seg = m[b0:b0 + n - k0]; endm[k0:k0 + len(seg)] = seg
def ramp(x, a, b): return np.clip((x - a) / (b - a), 0, 1)
s = lambda x: x * x * (3 - 2 * x)
wx = s(ramp(t, sw, sw + 0.5))[:, None]; music = main * (1 - wx) + endm * wx  # swap to the closing section while still quiet
env = 1 - (1 - BED) * s(ramp(t, STING - 0.25, STING + 0.55))         # down as the voice section starts
env = env + (1 - BED) * s(ramp(t, c_end - 0.35, c_end + 0.35))      # back up for the closing sting
env *= 1 - s(ramp(t, total - 0.9, total))                            # fade out at the very end
mix = music * env[:, None] + voice[:, None] * 1.0
peak = np.abs(mix).max(); mix *= min(1.0, 0.95 / peak)
sf.write(f'mix-{L}.wav', mix.astype(np.float32), SR)
print(L, 'total %.1f s, voice starts %.1f s, closing sting %.1f s, peak %.2f' % (total, STING + T[0]['lines'][0]['start'], c_end, peak))
