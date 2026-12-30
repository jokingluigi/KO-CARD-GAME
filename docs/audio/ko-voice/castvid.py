"""챔피언마다 영상 하나씩: 1~4번을 차례로 들려준다. 폰에서 확실히 틀어지게 한 번에 인코딩하고 스테레오·메인 프로파일로 만든다."""
import json, os, subprocess, sys
from PIL import Image, ImageDraw, ImageFont
from publish import FONT
spec, cast, out = sys.argv[1:4]; os.makedirs(out, exist_ok=True); L = json.load(open(cast + '/list.json')); f = lambda s: ImageFont.truetype(FONT, s); T = '/tmp/ko/cv'; os.makedirs(T, exist_ok=True)
dur = lambda p: float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p], text=True, capture_output=True).stdout)
for k, who in enumerate([w for w in json.load(open(spec)) if w['slug'] in L], 1):
    args, chain = [], ''
    for n, mp3 in enumerate(L[who['slug']]):
        img = Image.new('RGB', (720, 720), '#0d0b08'); d = ImageDraw.Draw(img); d.rectangle((40, 40, 679, 679), outline='#8a6a2c', width=2)
        d.text((360, 120), who['name'], font=f(44), fill='#d9b25f', anchor='mm'); d.text((360, 250), f'{n + 1}번', font=f(110), fill='#f2ead9', anchor='mm'); text = ['']
        for w in who['line'].split(' '):
            if d.textlength((text[-1] + ' ' + w).strip(), font=f(34)) > 560: text.append(w)
            else: text[-1] = (text[-1] + ' ' + w).strip()
        for i, t in enumerate(text): d.text((360, 450 + (i - (len(text) - 1) / 2) * 50), t, font=f(34), fill='#cfc4ad', anchor='mm')
        for i in range(4): d.ellipse((288 + i * 40, 610, 304 + i * 40, 626), fill='#d9b25f' if i == n else '#3a2f1a')
        png = f'{T}/{k}-{n}.png'; img.save(png); sec = dur(f'{cast}/{mp3}') + 1.1
        args += ['-loop', '1', '-framerate', '30', '-t', f'{sec:.2f}', '-i', png, '-i', f'{cast}/{mp3}']
        chain += f'[{2*n}:v]format=yuv420p,setsar=1[v{n}];[{2*n+1}:a]aformat=sample_rates=44100:channel_layouts=stereo,adelay=400|400,apad,atrim=duration={sec:.2f},asetpts=N/SR/TB[a{n}];'
    m = len(L[who['slug']]); chain += ''.join(f'[v{n}][a{n}]' for n in range(m)) + f'concat=n={m}:v=1:a=1[v][a]'; name = f"후보 {k:02} {who['name'].replace('(', ' ').replace(')', '')}.mp4"
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *args, '-filter_complex', chain, '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-profile:v', 'main', '-level', '3.1', '-crf', '21', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', f'{out}/{name}'], check=True)
    v = subprocess.run(['ffmpeg', '-i', f'{out}/{name}', '-af', 'volumedetect', '-f', 'null', '-'], text=True, capture_output=True).stderr
    print(name, round(dur(f'{out}/{name}'), 1), '초', os.path.getsize(f'{out}/{name}') // 1024, 'KB', [x.split('] ')[1] for x in v.split('\n') if 'max_volume' in x or 'mean_volume' in x])
