"""게임 연기 대본(requests/acting.txt)으로 일감을 만든다. python act_job.py 나올폴더 시작번호 번호=본보기.wav@"본보기가 말하는 글" ...
대사마다 한국어 연기 대본 3번 + 영어 감정말 대본 1번. 본보기는 반드시 '과장된 연기' 소리여야 연기가 산다."""
import re, sys, os
H = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H, H + '/pc']
from make_job import say
from feel_job import table, script

def acting(path=H + '/requests/acting.txt'):
    A, s = {}, None
    for r in open(path, encoding='utf-8'):
        r = r.strip()
        if not r or r[0] == '#': continue
        if r[0] == '@': s, ko, en = [x.strip() for x in r[1:].split('|')]; A[s] = dict(ko=ko, en=en, lines={})
        else: k, t = [x.strip() for x in r.split('|', 1)]; A[s]['lines'][k] = t
    return A

def wins(path=H + '/requests/acting-win.txt'):
    W, s = {}, None
    for r in open(path, encoding='utf-8'):
        r = r.strip()
        if not r or r[0] == '#': continue
        if r[0] == '@': s = r[1:].strip(); W[s] = {}
        else: k, t = [x.strip() for x in r.split('|', 1)]; W[s]['win-' + k] = t
    return W

def key(k): return 'FINISHER' if k.startswith('FINISHER') else k
def plain(t): return re.sub(r'\s+', ' ', re.sub(r'\[[^\]]*\]', '', t)).strip()

def job(slug, voice, ref=None, seed=60000, ko=3, en=1):
    a = acting()[slug]; T = {key(l['slot']): l for l in table() if l['slug'] == slug}; miss = set(T) ^ set(a['lines'])
    if miss: raise SystemExit(f'{slug}: 대본과 대사가 안 맞음 {miss}')
    out = [f'voice\tvoices/{voice}.gguf\trefs/{voice}.wav\t{ref}'] if ref else []; out.append(f'use\t{voice}\tvoices/{voice}.gguf')
    for t in range(max(ko, en)):
        for n, (k, line) in enumerate(a['lines'].items()):
            if t < ko: out.append(say(f'out/act5-{slug}/{k}-k{t+1}.wav', f"[{a['ko']}] {line}", seed + n * 10 + t, voice, 10))
            if t < en: out.append(say(f'out/act5-{slug}/{k}-e{t+1}.wav', f"[{a['en']}, over-the-top theatrical acting] " + re.sub(r'\.(?=\s|$)', '!', script(T[k], 'e')), seed + 500 + n * 10 + t, voice, 10))
        for n, (k, line) in enumerate(wins().get(slug, {}).items()): out.append(say(f'out/act5-{slug}/{k}-k{t+1}.wav', f"[{a['ko']}] {line}", seed + 900 + n * 10 + t, voice, 10))
    return out + ['end']

if __name__ == '__main__':
    for s, a in acting().items(): print(s, len(a['lines']), sum(r.startswith('say') for r in job(s, 'x')))
