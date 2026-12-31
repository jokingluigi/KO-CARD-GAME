"""대표님 PC 의 목소리 공장(ko-voice.ps1)에 넣을 일감 글을 만든다. 만든 글을 KO-voice/jobs/ 에 넣으면 PC 가 알아서 작업한다.

  python make_job.py auditions ../requests/auditions.json [이름 …]     후보: 대본마다 두 번씩, 한 대사만
  python make_job.py acted ../requests/acted.json refs.json [이름 …]   후보(사람 연기 녹음을 본보기로): 본보기마다 대본을 두 번씩, 비교용으로 본보기 없는 것도
  python make_job.py lines ../requests/rojiyang.json s4-940 a 1       1차: 고른 후보만 듣고 모든 대사를 대본마다 한 번씩
  python make_job.py lines ../requests/rojiyang.json s4-940 b 4 a:SLOT:TAKE …   2차: 1차에서 고른 것까지 본보기로 듣고 4번씩
"""
import json, re, sys


def spoken(script): return re.sub(r'\s+', ' ', re.sub(r'\[[^\]]*\]|</?[a-z]+>', ' ', script)).strip()


def say(path, text, seed, voice='none', seconds=14):
    return f'say\t{path}\t' + json.dumps(dict(type='synthesize', id=path, text=text, voice=voice, seed=seed, max_seconds=seconds), ensure_ascii=False)


def auditions(path, *only):
    rows = []
    for who in json.load(open(path)):
        if only and who['slug'] not in only: continue
        if not (who.get('situation') and who.get('tone')): raise SystemExit('상황·말투가 없음: ' + who['name'])
        for take in (0, 1):
            for n, script in enumerate(who['scripts'], 1):
                seed = 900 + n * 10 + take; rows.append(say(f"out/{who.get('dir', who['slug'])}/s{n}-{seed}.wav", script, seed))
    return rows


def acted(path, refs, *only):
    """acted_refs.py 가 만든 본보기(PC 의 refs/r3/)마다 목소리를 만들고 같은 대사를 읽힌다. 파일 이름: <본보기>.<대본>-<씨>.wav, 본보기 없는 것은 none"""
    refs = json.load(open(refs)); who_all = [w for w in json.load(open(path)) if not only or w['slug'] in only]; rows, says = [], []; names = list(dict.fromkeys(v for w in who_all for v in w['voices']))
    for v in names: rows.append(f'voice\tvoices/r3-{v}.gguf\t' + '\t'.join(f'refs/r3/{f}\t{t}' for f, t, _ in refs[v]))
    rows += [f'use\tr3-{v}\tvoices/r3-{v}.gguf' for v in names]
    for w in who_all:
        for k, v in enumerate(w['voices'] + ['none']):   # 외국어 본보기에 한국어 지시문을 붙이면 말이 꼬인다(kor 0.03) → 짧은 영어 지시문(cues). 말줄임표는 몇 초씩 멈추게 하니 쓰지 않는다
            for n, script in enumerate(w['scripts'] if v == 'none' else w['cues'], 11):
                for take in (0, 1): seed = 2000 + k * 200 + n * 10 + take; says.append(say(f"out/{w['dir']}/{v}.s{n}-{seed}.wav", script, seed, 'none' if v == 'none' else f'r3-{v}'))
    return rows + says


def lines(path, choice, stage, takes, *refs):
    spec = json.load(open(path)); slug = spec.get('slug') or path.rsplit('/', 1)[-1][:-5]; safe = lambda slot: slot.replace(':', '_')
    bare = [l['slot'] for l in spec['lines'] if not (l.get('situation') and l.get('tone') and l.get('script'))]
    if bare: raise SystemExit('상황·말투·대본이 없는 대사: ' + ', '.join(bare))
    script = {safe(l['slot']): l['script'] for l in spec['lines']}; first = '' if spec.get('ref') else spec['audition']['scripts'][int(choice[1:].split('-')[0]) - 1]
    # 본보기는 말 사이를 줄여 둔 것(ref)을 먼저 쓴다. 길게 멈춘 소리를 본보기로 주면 그 버릇까지 따라 한다
    pairs = [tuple(spec['ref'])] if spec.get('ref') else [(f'out/{slug}/{choice}.wav', spoken(first))]
    for ref in refs: s, slot, take = ref.split(':'); pairs.append((f'out/{slug}/{choice}-{slot}-{s}{take}.wav', spoken(script[slot])))
    # 이름은 캐릭터마다 달라야 한다. PC 프로그램은 한 번 올린 이름을 다시 올리지 않아, 같은 이름을 쓰면 앞 캐릭터 목소리로 읽는다
    name = f'{slug}-{choice}-{stage}'; voice = f'voices/{name}.gguf'; rows = [f'voice\t{voice}\t' + '\t'.join(p + '\t' + t for p, t in pairs), f'use\t{name}\t{voice}']
    if spec.get('voice'): rows = [f"use\t{name}\t{spec['voice']}"]   # 이미 만들어 둔 목소리로 말투만 바꿀 때
    for n, l in enumerate(spec['lines']):
        # 대본마다(alts 포함) takes 번씩. 도중에 멈추는 긴 대사는 2차부터 둘로 나눈 것(parts)도 만든다
        acts = [(safe(l['slot']), [l['script']] + l.get('alts', []))]
        if stage != 'a': acts += [(f"{safe(l['slot'])}_p{k}", [part]) for k, part in enumerate(l.get('parts', []), 1)]
        for act, scripts in acts:
            take = 0
            for script_text in scripts:
                for _ in range(int(takes)): take += 1; rows.append(say(f"out/{slug}/{choice}-{act}-{stage}{take}.wav", script_text, 1000 * take + n + (500 if stage != 'a' else 0), name, 10))
    return rows


if __name__ == '__main__': print('\n'.join({'auditions': auditions, 'acted': acted, 'lines': lines}[sys.argv[1]](*sys.argv[2:]) + ['end']))
