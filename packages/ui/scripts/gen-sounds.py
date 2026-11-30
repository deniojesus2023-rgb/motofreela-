"""Gera os sons do MotoFreela (sintetizados, sem direitos de terceiros).

Uso: python3 packages/ui/scripts/gen-sounds.py
Saída: packages/ui/assets/sounds/*.wav (mono, 22 kHz, 16 bits) e cópia para o painel admin.
"""
import os, shutil, wave
import numpy as np

SR = 22050
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'sounds')
ADMIN = os.path.join(os.path.dirname(__file__), '..', '..', '..', 'apps', 'admin', 'public', 'sounds')


def t(d):
    return np.linspace(0, d, int(SR * d), endpoint=False)


def env(n, a=0.005, r=0.2):
    """Ataque curto e decaimento exponencial (som de sino)."""
    x = np.arange(n) / SR
    e = np.exp(-x / max(r, 1e-4))
    att = int(SR * a)
    if att:
        e[:att] *= np.linspace(0, 1, att)
    return e


def bell(f, d, r=None, harm=(1, 2.0, 3.01), amps=(1, 0.35, 0.12)):
    tt = t(d)
    s = sum(a * np.sin(2 * np.pi * f * h * tt) for h, a in zip(harm, amps))
    return s * env(len(tt), r=r or d / 3)


def square(f, d, r=None):
    tt = t(d)
    s = np.sign(np.sin(2 * np.pi * f * tt)) * 0.5 + np.sin(2 * np.pi * f * tt) * 0.5
    return s * env(len(tt), a=0.002, r=r or d / 2)


def silence(d):
    return np.zeros(int(SR * d))


def seq(*parts, gap=0.0):
    out = []
    for p in parts:
        out.append(p)
        if gap:
            out.append(silence(gap))
    return np.concatenate(out)


def mix(*parts):
    n = max(len(p) for p in parts)
    return sum(np.pad(p, (0, n - len(p))) for p in parts)


def save(name, x, gain=0.9):
    x = x / (np.max(np.abs(x)) or 1) * gain
    fade = int(SR * 0.01)
    x[-fade:] *= np.linspace(1, 0, fade)
    data = (x * 32767).astype(np.int16)
    os.makedirs(OUT, exist_ok=True)
    with wave.open(os.path.join(OUT, f'{name}.wav'), 'w') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())


N = {'C5': 523.25, 'E5': 659.25, 'G5': 783.99, 'A5': 880.0, 'B5': 987.77, 'C6': 1046.5, 'D6': 1174.66,
     'E6': 1318.5, 'G6': 1567.98, 'A4': 440.0, 'E4': 329.63, 'G4': 392.0, 'C4': 261.63}

# Nova entrega/turno (motoboy): chamativo, toca em repetição. Dois ataques rápidos + acorde.
burst = seq(square(N['E6'], 0.09), square(N['G6'], 0.09), square(N['E6'], 0.09), square(N['G6'], 0.16), gap=0.02)
chord = mix(bell(N['C6'], 0.55, r=0.2), bell(N['E6'], 0.55, r=0.2), bell(N['G6'], 0.55, r=0.2))
save('oferta', seq(burst, silence(0.05), chord, silence(0.25)), gain=0.98)

save('tique', bell(N['A5'], 0.07, r=0.02, harm=(1,), amps=(1,)), gain=0.6)
save('confirmar', seq(bell(N['G5'], 0.12, r=0.06), bell(N['C6'], 0.3, r=0.12)), gain=0.8)
save('encontrado', seq(bell(N['C5'], 0.11, r=0.07), bell(N['E5'], 0.11, r=0.07), bell(N['G5'], 0.11, r=0.07), bell(N['C6'], 0.6, r=0.25)), gain=0.85)
save('sucesso', seq(bell(N['E5'], 0.1, r=0.06), bell(N['G5'], 0.1, r=0.06), bell(N['E6'], 0.55, r=0.22)), gain=0.8)
coin = mix(bell(N['B5'] * 2, 0.08, r=0.04), bell(N['E6'] * 1.5, 0.08, r=0.03))
save('dinheiro', seq(coin, bell(N['E6'] * 1.5, 0.45, r=0.18, harm=(1, 2.76, 5.4), amps=(1, 0.4, 0.2))), gain=0.8)
save('alerta', seq(square(N['A5'], 0.16), square(N['E5'], 0.16), square(N['A5'], 0.16), square(N['E5'], 0.24), gap=0.03), gain=0.9)
save('atencao', seq(bell(N['G5'], 0.16, r=0.1), bell(N['E5'], 0.32, r=0.15)), gain=0.75)
buzz = square(110, 0.12, r=0.08) + square(116, 0.12, r=0.08)
save('erro', seq(buzz, silence(0.05), buzz), gain=0.7)
# Mensagem: "pop" com leve subida de tom.
tt = t(0.12)
pop = np.sin(2 * np.pi * (600 + 900 * tt / 0.12) * tt) * env(len(tt), a=0.002, r=0.03)
save('mensagem', pop, gain=0.7)
save('suave', bell(N['E4'], 0.4, r=0.15), gain=0.55)
save('aviso', bell(N['A5'], 0.45, r=0.18), gain=0.7)
tt = t(0.25)
sweep = np.sin(2 * np.pi * (500 + 1400 * (tt / 0.25) ** 2) * tt) * env(len(tt), a=0.01, r=0.09)
save('enviado', sweep, gain=0.6)
save('clique', bell(N['C6'] * 2, 0.04, r=0.01, harm=(1,), amps=(1,)), gain=0.5)

os.makedirs(ADMIN, exist_ok=True)
for f in os.listdir(OUT):
    shutil.copy(os.path.join(OUT, f), os.path.join(ADMIN, f))
print('sons gerados:', sorted(os.listdir(OUT)))
