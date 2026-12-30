"""여러 캐릭터의 후보를 골라 들어 보는 파일로: castpub.py auditions.json 소리들폴더 나올폴더 [이름=s1-910,s4-940 …]"""
import base64, glob, html, json, os, subprocess, sys
import numpy as np, soundfile as sf
from judge import fit
from make_voice import polish
from publish import FONT, trimmed
from PIL import Image, ImageDraw, ImageFont
from resemblyzer import VoiceEncoder, preprocess_wav
import torch


def mask(src, dst):
    """방독면을 쓴 목소리: 높은 소리를 막고 700~1200Hz 를 살짝 울린다."""
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-af', 'highpass=f=140,equalizer=f=900:t=q:w=1.1:g=6,equalizer=f=2600:t=q:w=1:g=-5,lowpass=f=3600,aecho=0.9:0.5:11|19:0.32|0.2', dst], check=True); return dst


def main(spec_path, root, out, *picks):
    os.makedirs(out, exist_ok=True); picks = dict(p.split('=') for p in picks); people = []; load = torch.load; torch.load = lambda *a, **k: load(*a, **{**k, 'weights_only': False}); enc = VoiceEncoder('cpu', verbose=False); torch.load = load
    for who in json.load(open(spec_path)):
        folder = f"{root}/{who['slug']}"
        if not os.path.exists(folder + '/marks.json'): continue
        marks = json.load(open(folder + '/marks.json')); ranked = sorted((p for p in glob.glob(folder + '/s*-*.wav') if os.path.basename(p) in marks), key=lambda p: -fit(marks[os.path.basename(p)], who)); chosen, faces = [], []
        pool = picks.get(who['slug'], ''); ranked = [p for p in ranked if os.path.basename(p)[:-4] in pool[1:].split(',')] if pool.startswith('?') else ranked   # 이름=?s1-910,… 은 그 안에서만 고르기
        if pool and not pool.startswith('?'): chosen = [f'{folder}/{t}.wav' for t in picks[who['slug']].split(',')]
        else:
            # 서로 다른 목소리로 들리는 것을 네 개까지: 이미 고른 것과 너무 비슷한 사람(0.9 이상)은 건너뛴다
            for limit in (.86, .93, 2):
                for p in ranked:
                    if len(chosen) == 4: break
                    if p in chosen or fit(marks[os.path.basename(p)], who) < 3.2: continue
                    face = enc.embed_utterance(preprocess_wav(p))
                    if all(float(np.dot(face, f)) < limit for f in faces): chosen.append(p); faces.append(face)
            chosen.sort(key=lambda p: -fit(marks[os.path.basename(p)], who))
        files = []
        for n, p in enumerate(chosen, 1):
            y, sr = trimmed(p); sf.write('/tmp/cj.wav', y / np.abs(y).max() * .8, sr); src = mask('/tmp/cj.wav', '/tmp/cm.wav') if who.get('mask') else '/tmp/cj.wav'; polish(src, '/tmp/cp.wav')
            mp3 = f"{out}/{who['slug']}-{n}.mp3"; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/cp.wav', '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '44100', '-ac', '1', '-b:a', '96k', mp3], check=True); files.append(mp3)
            m = marks[os.path.basename(p)]; print(who['name'], n, os.path.basename(p)[:-4], round(fit(m, who), 2), m['pitch'], m['range'], m['seconds'], m['heard'][:60])
        people.append((who, files))
    json.dump({w['slug']: [os.path.basename(f) for f in fs] for w, fs in people}, open(out + '/list.json', 'w'))
    clips, total = [], sum(len(f) for _, f in people); f = lambda s: ImageFont.truetype(FONT, s)
    for who, files in people:
        for n, mp3 in enumerate(files, 1):
            img = Image.new('RGB', (720, 720), '#0d0b08'); d = ImageDraw.Draw(img); d.rectangle((40, 40, 679, 679), outline='#8a6a2c', width=2)
            d.text((360, 130), who['name'], font=f(40), fill='#d9b25f', anchor='mm'); d.text((360, 235), f'{n}번', font=f(76), fill='#f2ead9', anchor='mm'); text = ['']
            for w in who['line'].split(' '):
                if d.textlength((text[-1] + ' ' + w).strip(), font=f(34)) > 560: text.append(w)
                else: text[-1] = (text[-1] + ' ' + w).strip()
            for k, t in enumerate(text): d.text((360, 430 + (k - (len(text) - 1) / 2) * 50), t, font=f(34), fill='#cfc4ad', anchor='mm')
            d.text((360, 635), f'{len(clips) + 1} / {total}', font=f(22), fill='#7a7060', anchor='mm'); img.save('/tmp/cc.png'); clip = f'/tmp/cc{len(clips):03}.mp4'; clips.append(clip)
            sec = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp3], text=True, capture_output=True).stdout) + .9
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', '30', '-i', '/tmp/cc.png', '-i', mp3, '-filter_complex', f'[0:v]format=yuv420p,loop=-1:1,trim=duration={sec:.2f}[v];[1:a]adelay=350,apad,atrim=duration={sec:.2f}[a]', '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ar', '44100', '-ac', '1', '-b:a', '128k', clip], check=True)
    open('/tmp/cc.txt', 'w').write(''.join(f"file '{c}'\n" for c in clips)); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', '/tmp/cc.txt', '-c', 'copy', '-movflags', '+faststart', out + '/all.mp4'], check=True)
    data = lambda p: base64.b64encode(open(p, 'rb').read()).decode()
    body = ''.join(f"<section><h2>{html.escape(w['name'])}</h2><p>{html.escape(w['line'])}</p><small>말투: {html.escape(w['tone'])}</small>" + ''.join(f"<div class=r><b>{n}번</b><audio controls preload=none src='data:audio/mpeg;base64,{data(p)}'></audio></div>" for n, p in enumerate(fs, 1)) + '</section>' for w, fs in people)
    open(out + '/listen.html', 'w').write(f"<!doctype html><html lang=ko><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>챔피언 목소리 후보</title><style>body{{background:#0d0b08;color:#f2ead9;font-family:sans-serif;margin:0 auto;max-width:640px;padding:16px;word-break:keep-all}}h1{{color:#d9b25f;font-size:22px}}h2{{color:#d9b25f;font-size:20px;margin:0}}section{{border-top:1px solid #3a2f1a;padding:16px 0}}p{{font-size:17px;margin:6px 0}}small{{color:#a2967f}}.r{{display:flex;gap:10px;align-items:center;margin-top:8px;white-space:nowrap}}audio{{width:100%;min-width:0;height:40px}}</style><h1>챔피언 목소리 후보</h1><p style='font-size:15px'>“블랙마카롱 2번, 여울 1번”처럼 말씀해 주세요. 다 별로면 “나토마토 다시, 더 굵게”처럼 말씀해 주시면 됩니다.</p>{body}</html>")


if __name__ == '__main__': main(*sys.argv[1:])
