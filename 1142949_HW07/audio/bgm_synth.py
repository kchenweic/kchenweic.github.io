# 百鬼夜行 BGM 合成器（離線，numpy）
# 用法：python3 bgm_synth.py main|end out.wav
import sys, numpy as np
from scipy import signal

SR = 44100
rng = np.random.default_rng(7)

def tt(d): return np.arange(int(d * SR)) / SR
def env_exp(d, tau): return np.exp(-tt(d) / tau)

def hz(semi_from_d2):  # D2 = 73.42
    return 73.416 * 2 ** (semi_from_d2 / 12)

# 陰旋（都節）D: D Eb G A Bb
INSCALE = [0, 1, 5, 7, 8]
def deg(n, octv=0):
    o, i = divmod(n, 5)
    return INSCALE[i] + 12 * (o + octv)

class Bus:
    def __init__(s, n): s.L = np.zeros(n); s.R = np.zeros(n)
    def add(s, x, t, g=1.0, pan=0.0):
        i = max(0, int(t * SR))
        if i >= len(s.L): return
        x = x[: len(s.L) - i]
        gl = g * np.sqrt((1 - pan) / 2); gr = g * np.sqrt((1 + pan) / 2)
        s.L[i:i + len(x)] += x * gl; s.R[i:i + len(x)] += x * gr

def lp(x, f, o=2): b, a = signal.butter(o, f / (SR / 2)); return signal.lfilter(b, a, x)
def hp(x, f, o=2): b, a = signal.butter(o, f / (SR / 2), 'high'); return signal.lfilter(b, a, x)
def bp(x, f, q):
    lo, hi = f / (1 + .5 / q), f * (1 + .5 / q)
    b, a = signal.butter(2, [lo / (SR / 2), min(hi / (SR / 2), .99)], 'band'); return signal.lfilter(b, a, x)

# ---------- 樂器 ----------
def odaiko(v=1.0):
    d = 1.6; t = tt(d)
    f = 42 + 58 * np.exp(-t / .06)
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * env_exp(d, .45)
    body += .35 * np.sin(ph * 2.3) * env_exp(d, .12)
    click = lp(rng.standard_normal(len(t)) * env_exp(d, .012), 1800) * 1.2
    skin = bp(rng.standard_normal(len(t)), 180, 2) * env_exp(d, .09) * .8
    x = body + click + skin
    return np.tanh(x * 1.6 * v) * .9

def bigdrum(v=1.0):  # 大鼓：更低、更長、帶皮面拍擊
    d = 2.4; t = tt(d)
    f = 32 + 70 * np.exp(-t / .05)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) * env_exp(d, .7) * 1.2 + .4 * np.sin(ph * 1.6) * env_exp(d, .2)
    x += lp(rng.standard_normal(len(t)) * env_exp(d, .015), 2500) * 1.6
    x += bp(rng.standard_normal(len(t)), 120, 1.5) * env_exp(d, .25) * 1.2
    return np.tanh(x * 1.8 * v)

def tanggu(v=1.0):  # 堂鼓：中型皮鼓，音頭亮、帶鼓腔共鳴
    d = .7; t = tt(d)
    f = 118 + 120 * np.exp(-t / .025)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) * env_exp(d, .16) + .45 * np.sin(ph * 1.59) * env_exp(d, .07) + .25 * np.sin(ph * 2.14) * env_exp(d, .05)
    x += bp(rng.standard_normal(len(t)), 900, 1.2) * env_exp(d, .03) * 1.4
    x += lp(rng.standard_normal(len(t)) * env_exp(d, .006), 4000) * 1.2
    return np.tanh(x * 1.5 * v) * .8

def templebell(v=1.0, d=12.0):  # 寺廟大鐘：撞木一擊，長長的嗡鳴與拍頻
    f0 = hz(-12) * 1.0; t = tt(d); x = np.zeros_like(t)
    for r, a, tau in [(1, 1, 6), (1.006, .8, 6), (2.0, .6, 4), (2.42, .45, 3.2), (3.0, .3, 2.2), (4.15, .25, 1.4), (5.43, .18, .9), (6.8, .1, .6)]:
        x += a * np.sin(2 * np.pi * f0 * r * t + rng.random() * 6) * np.exp(-t / tau)
    x += lp(rng.standard_normal(len(t)), 600) * np.exp(-t / .05) * 1.5   # 撞木悶響
    return x * v * .55

def shime(v=1.0):
    d = .3; t = tt(d)
    f = 360 + 200 * np.exp(-t / .01)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(d, .05)
    x += bp(rng.standard_normal(len(t)), 2500, 1.5) * env_exp(d, .02) * 1.4
    return x * v * .55

def kane(v=1.0):  # 小金屬鉦
    d = .5; t = tt(d)
    x = sum(np.sin(2 * np.pi * f * t) * a for f, a in [(1850, 1), (2710, .6), (4120, .4)]) * env_exp(d, .09)
    return x * v * .11

def bell(f0=73.4, d=9.0, v=1.0):  # 梵鐘
    t = tt(d); x = np.zeros_like(t)
    for r, a, tau in [(1, 1, 4.5), (2.0, .55, 3), (2.76, .5, 2.2), (4.07, .3, 1.5), (5.4, .25, 1), (8.9, .12, .5)]:
        x += a * np.sin(2 * np.pi * f0 * r * t + rng.random() * 6) * np.exp(-t / tau) * (1 + .15 * np.sin(2 * np.pi * (.7 + r * .3) * t))
    x += lp(rng.standard_normal(len(t)), 900) * np.exp(-t / .03) * .8
    return x * v * .45

def gong(d=6.0, v=1.0):
    t = tt(d)
    n = rng.standard_normal(len(t))
    sw = np.minimum(t / .35, 1) ** 2 * np.exp(-np.maximum(t - .35, 0) / 1.8)
    x = (bp(n, 300, 1) * .7 + bp(n, 900, 1.5) * .6 + bp(n, 2400, 2) * .35) * sw
    x += np.sin(2 * np.pi * 55 * t) * np.exp(-t / 2) * .6
    return x * v * .9

def rev_swell(d=1.5, v=1.0):  # 倒放吸氣
    t = tt(d); n = rng.standard_normal(len(t))
    x = (bp(n, 1500, .8) + bp(n, 400, 1) * .6) * (t / d) ** 3
    return x * v * .6

def shamisen(semi, d=.9, v=1.0):
    t = tt(d); f = hz(semi); x = np.zeros_like(t)
    for k in range(1, 16):
        if f * k > 9000: break
        x += np.sin(2 * np.pi * f * k * t * (1 + .0006 * k)) / k ** .8 * np.exp(-t * (2.5 + k * 1.3))
    x = np.tanh(x * 2.2)  # 撥子與 sawari 的粗糙
    x += bp(rng.standard_normal(len(t)), 3200, 2) * env_exp(d, .006) * 1.5  # 撥子咔
    return x * v * .32

def shakuhachi(notes, v=1.0):
    # notes: [(dur, semi, bend)]
    tot = sum(n[0] for n in notes); t = tt(tot); f = np.zeros_like(t); a = np.zeros_like(t)
    i = 0
    for d, s, bend in notes:
        n = int(d * SR); seg = np.arange(n) / SR
        fs = hz(s) * 2 ** ((bend * np.maximum(0, 1 - seg / .25)) / 12)
        vib = 1 + .006 * np.sin(2 * np.pi * 5.2 * seg) * np.minimum(seg / .5, 1)
        f[i:i + n] = fs * vib
        aa = np.minimum(seg / .12, 1) * np.minimum((d - seg) / .15, 1)
        a[i:i + n] = np.clip(aa, 0, 1) * (1 + .3 * np.sin(2 * np.pi * .8 * seg))
        i += n
    ph = 2 * np.pi * np.cumsum(f) / SR
    tone = np.sin(ph) + .25 * np.sin(2 * ph) + .12 * np.sin(3 * ph)
    breath = hp(rng.standard_normal(len(t)), 1200) * .35
    x = (tone + breath * (1 + np.sin(ph) * .5)) * a
    return lp(x, 5000) * v * .22

def choir(semis, d, vowel_from='u', vowel_to='a', v=1.0):
    t = tt(d); src = np.zeros_like(t)
    for s in semis:
        for det in (-.12, 0, .1):
            f = hz(s) * 2 ** (det / 12) * (1 + .004 * np.sin(2 * np.pi * (4.5 + det) * t + rng.random() * 6))
            src += signal.sawtooth(2 * np.pi * np.cumsum(f) / SR)
    F = {'u': [(320, 1), (800, .5), (2300, .15)], 'a': [(700, 1), (1150, .7), (2600, .25)], 'o': [(450, 1), (850, .6), (2500, .15)]}
    def form(vw): return sum(bp(src, f, 5) * g for f, g in F[vw])
    m = np.clip(t / d, 0, 1)
    x = form(vowel_from) * (1 - m) + form(vowel_to) * m
    e = np.minimum(t / 1.2, 1) * np.minimum((d - t) / 1.0, 1)
    return x * np.clip(e, 0, 1) * v * .08

def strings(semis, d, v=1.0, trem=0.0):
    t = tt(d); x = np.zeros_like(t)
    for s in semis:
        for det in (-.15, .15):
            x += signal.sawtooth(2 * np.pi * hz(s) * 2 ** (det / 12) * t + rng.random() * 6)
    x = lp(x, 1800, 2)
    e = np.clip(np.minimum(t / (d * .6), 1) * np.minimum((d - t) / .4, 1), 0, 1) ** 1.5
    if trem: e = e * (.6 + .4 * np.sign(np.sin(2 * np.pi * trem * t)))
    return x * e * v * .05

def drone(d, v=1.0):
    t = tt(d)
    x = np.sin(2 * np.pi * hz(-12) * t) + .5 * np.sin(2 * np.pi * hz(-12) * 2.003 * t) + .3 * np.sin(2 * np.pi * hz(-5) * t)
    x *= .7 + .3 * np.sin(2 * np.pi * .07 * t)
    return x * v * .12

# ---------- 曲式 ----------
def render(kind):
    if kind == 'main':      # v8：和風戰鬥，第一拍就全員齊下
        bpm, bars, bpb = 128, 64, 4
    else:
        bpm, bars, bpb = 150, 48, 4
    beat = 60 / bpm; bar = beat * bpb
    L = bars * bar; TAIL = 9.0
    n = int((L + TAIL) * SR)
    B = Bus(n); R = Bus(n)  # B 主、R 送殘響
    def put(x, t, g=1, pan=0, rv=.25):
        B.add(x, t, g, pan); R.add(x, t, g * rv, pan)

    # 段落強度
    def sect(b):
        if kind == 'main':
            if b < 2 or 30 <= b < 32 or b >= 62: return 1   # 只有短短的換氣段
            return 2
        else:
            if b < 4: return 1
            if b < 40: return 2
            return 3
    # 低音持續
    put(drone(L + 2), 0, 1, 0, .3)

    riff_main = [0, 1, 0, -2, 3, 2, 1, 2]           # 度數
    riff_end = [0, 0, 1, 0, 3, 2, 1, 0, 0, 0, 1, 0, 4, 3, 2, 1]
    for b in range(bars):
        t0 = b * bar; s = sect(b)
        # 太鼓
        if kind == 'main':
            if s == 0:
                if b % 2 == 0: put(odaiko(.8), t0, 1, 0, .4)
                if b % 4 == 3: put(rev_swell(bar * .5), t0 + bar * .5, .7, 0, .3)
            elif s in (1, 2):
                pat = [1, 0, 0, 0, 1, 0, .6, 0] if s == 1 else [1, 0, .5, 0, 1, .5, .8, .6]
                for i, v in enumerate(pat):
                    if v: put(odaiko(v), t0 + i * beat / 2, 1, (-.25 if i % 2 else .2), .3)
                for i in range(8 if s == 1 else 16):
                    st = beat / 2 if s == 1 else beat / 4
                    acc = 1 if i % 4 == 0 else .5
                    put(shime(acc), t0 + i * st + rng.normal(0, .004), 1, .45, .15)
                if s == 2:
                    put(kane(1), t0, 1, -.5, .3); put(kane(.6), t0 + beat * 2, 1, -.5, .3)
                if b % 8 == 7:  # 過門
                    for i in range(8): put(odaiko(.5 + i * .07), t0 + bar - beat * 2 + i * beat / 4, 1, (i % 2) * .4 - .2, .3)
            else:
                if b % 2 == 0: put(odaiko(.9 - (b - 40) * .06), t0, 1, 0, .4)
                if b == 47:
                    put(rev_swell(bar), t0, .9, 0, .3)
        else:
            pat16 = [1, 0, .5, .4, 1, 0, .5, 0, 1, .4, .5, .4, 1, .6, .8, .9]
            for i, v in enumerate(pat16):
                if s >= 2 and v: put(odaiko(v * .95), t0 + i * beat / 4, 1, (i % 2) * .4 - .2, .25)
                elif s < 2 and i % 4 == 0: put(odaiko(.8), t0 + i * beat / 4, 1, 0, .3)
            for i in range(16):
                put(shime(1 if i % 4 == 0 else .55), t0 + i * beat / 4 + rng.normal(0, .003), 1, .45, .1)
            put(kane(1), t0, 1, -.5, .3); put(kane(.7), t0 + beat, 1, -.5, .3); put(kane(.7), t0 + beat * 2.5, 1, -.5, .3)
            if b % 4 == 3:
                for i in range(6): put(odaiko(.6 + i * .08), t0 + bar - beat * 1.5 + i * beat / 4, 1, 0, .3)
        # 大鼓：每小節第一拍重擊，高潮段第三拍再一擊
        if kind == 'main':
            if s in (1, 2): put(bigdrum(1.0), t0, 1.25, 0, .45)
            if s == 2: put(bigdrum(.85), t0 + beat * 2, 1.25, 0, .45)
            if s in (0, 3) and b % 4 == 0: put(bigdrum(.9), t0, 1.2, 0, .5)
        else:
            put(bigdrum(1.0), t0, 1.25, 0, .4)
            if s >= 2: put(bigdrum(.8), t0 + beat * 2, 1.2, 0, .4)
        # 鐘聲：遠寺梵鐘（低）＋高一點的鐘（五度上方），常常出現
        if kind == 'main':
            if b % 4 == 2: put(bell(hz(7) / 2, 8, .7), t0, 1, (.4 if b % 8 == 2 else -.4), .6)
            if s == 2 and b % 2 == 1: put(bell(hz(0), 5, .45), t0 + beat * 2, 1, -.3, .5)
        else:
            if b % 4 == 0: put(bell(hz(0) / 2, 7, .8), t0, 1, 0, .5)
            if b % 4 == 2: put(bell(hz(7) / 2, 5, .55), t0, 1, .4, .5)
        # 堂鼓：行進段每小節後半一串滾奏，高潮段每拍重音
        if kind == 'main':
            if s == 1:
                for i in range(6): put(tanggu(.55 + i * .08), t0 + beat * 2.5 + i * beat / 4, 1.1, -.3, .25)
            elif s == 2:
                for i in range(4): put(tanggu(1.0), t0 + i * beat, 1.15, -.3, .25)
                for i in range(8): put(tanggu(.5 + i * .06), t0 + beat * 3 + i * beat / 8, 1.0, -.3, .2)
            elif s == 0 and b % 4 == 3:
                for i in range(10): put(tanggu(.3 + i * .07), t0 + beat * 1.5 + i * beat * .25, 1, -.3, .3)
        else:
            for i in range(4): put(tanggu(.9 if i % 2 == 0 else .7), t0 + i * beat + beat / 2, 1.1, -.3, .2)
            if b % 2 == 1:
                for i in range(8): put(tanggu(.5 + i * .06), t0 + beat * 3 + i * beat / 8, 1.0, -.3, .2)
        # 寺廟大鐘
        if kind == 'main':
            if b % 4 == 0: put(templebell(1.0, 9), t0, 1.4, 0, .5)
            if b % 8 == 4 and s in (1, 2): put(templebell(.8, 9), t0, 1.2, .2, .6)
        else:
            if b % 2 == 0: put(templebell(.9, 6), t0, 1.35, 0, .45)
        # 梵鐘／銅鑼
        if kind == 'main':
            if b % 4 == 0: put(bell(hz(0) / 2, 8, .8), t0, 1, 0, .4)
            if b % 16 == 0: put(gong(6, 1.2), t0, 1, 0, .4)

            if b % 16 == 8: put(gong(5, .8), t0 - .35, 1, 0, .4)
        else:
            if b % 8 == 0: put(gong(5, 1.1), t0 - .35, 1, 0, .4)
            if b % 16 == 0: put(bell(hz(0) / 2, 8, .8), t0, 1, 0, .4)
        # 三味線
        if (kind == 'main' and s in (1, 2)) or (kind == 'end' and s >= 2):
            riff = riff_main if kind == 'main' else riff_end
            step = beat / 2 if kind == 'main' else beat / 4
            for i, d_ in enumerate(riff[: int(bar / step)]):
                put(shamisen(deg(d_ + 5) + (12 if s == 2 and kind == 'main' and b % 2 else 0), .8, 1 if i % 4 == 0 else .7), t0 + i * step, 1, -.35, .2)
        # 合唱、弦樂（每 4 小節換一次和聲）
        if b % 4 == 0:
            chords = [[0, 7, 13], [1, 8, 13], [-4, 5, 12], [-2, 3, 10]]
            ch = chords[(b // 4) % 4]
            d4 = bar * 4
            if kind == 'main':
                if s == 0: put(choir([c - 0 for c in ch[:2]], d4, 'u', 'o', .8), t0, 1, 0, .6); put(strings([c + 12 for c in ch] + [ch[0] + 13], d4, .8), t0, 1, .2, .6)
                elif s == 1: put(choir(ch, d4, 'o', 'a', 1), t0, 1, 0, .5); put(strings([c + 12 for c in ch], d4, .7), t0, 1, .2, .5)
                elif s == 2: put(choir([c + 12 for c in ch] + [ch[0]], d4, 'a', 'a', 1.3), t0, 1, 0, .5); put(strings([c + 12 for c in ch] + [c + 24 for c in ch], d4, 1.1, trem=bpm / 60 * 4), t0, 1, .2, .4)
                else: put(choir(ch[:2], d4, 'a', 'u', .8), t0, 1, 0, .6); put(strings([ch[0] + 12, ch[0] + 13], d4, .8), t0, 1, .2, .6)
            else:
                put(choir([c + 12 for c in ch] + [ch[0]], d4, 'o', 'a', 1.2), t0, 1, 0, .5)
                put(strings([c + 12 for c in ch] + [c + 24 for c in ch], d4, 1.0, trem=bpm / 60 * 4), t0, 1, .2, .4)
        # 尺八
        if kind == 'main' and b % 8 == 4 and s == 2:
            ph = [(1.2, deg(10), -2), (.6, deg(11), 0), (1.8, deg(10), -1), (.8, deg(9), 0), (2.6, deg(8), -2), (1.5, deg(7), 0)]
            if s == 2: ph = [(d, s_ + 12 - 12, bd) for d, s_, bd in ph]
            put(shakuhachi(ph, 1.2 if s == 2 else 1), t0, 1, .3, .7)
        if kind == 'end' and b % 8 == 4:
            ph = [(.4, deg(12), -1), (.4, deg(11), 0), (.8, deg(13), -2), (1.6, deg(12), 0)]
            put(shakuhachi(ph, 1.3), t0, 1, .3, .6)

    # 殘響（暗）
    ir_t = tt(3.5)
    def mkir(seed):
        r = np.random.default_rng(seed).standard_normal(len(ir_t)) * np.exp(-ir_t / .9)
        return lp(r, 3000) * .03
    wetL = signal.fftconvolve(R.L, mkir(1))[:n]; wetR = signal.fftconvolve(R.R, mkir(2))[:n]
    Lx = B.L + wetL; Rx = B.R + wetR
    # 無縫循環：把尾巴疊回開頭
    N = int(L * SR)
    Lx[:n - N] += Lx[N:]; Rx[:n - N] += Rx[N:]
    Lx = Lx[:N]; Rx = Rx[:N]
    st = np.stack([Lx, Rx], 1)
    st = hp(st.T, 28).T
    # 簡易壓縮＋軟限幅
    rms = np.sqrt((st ** 2).mean()); st = st / rms * .36   # 先拉到固定平均音量（v8 更大聲）
    st = np.tanh(st * 1.3) * .9
    return st

if __name__ == '__main__':
    kind, out = sys.argv[1], sys.argv[2]
    import wave
    st = render(kind)
    pcm = (np.clip(st, -1, 1) * 32767).astype('<i2')
    with wave.open(out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    print(kind, st.shape[0] / SR, 's')
