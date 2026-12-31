"""속마음 표(requests/feelings.txt)를 읽어 PC 일감을 만든다. 방식 셋: k 한국어 지시, e 영어 지시, p 영어 지시 + 캐릭터 말버릇
  python feel_job.py 나올폴더 시작번호 횟수 [이름 …]   (다른 데서는 table() 을 불러 쓴다)"""
import json, re, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) + '/pc'); from make_job import say
HERE = os.path.dirname(os.path.abspath(__file__))


def table(path=HERE + '/requests/feelings.txt'):
    who, out = None, []
    for row in open(path):
        row = row.strip()
        if not row or row[0] == '#': continue
        if row[0] == '@': slug, voice, habit = row[1:].split(' ', 2); who = dict(slug=slug, voice=voice, habit=habit); continue
        slot, want, rest = [x.strip() for x in row.split('|', 2)]; parts = [[y.strip() for y in p.split('^')] for p in rest.split('||')]; assert all(len(p) == 3 for p in parts), row
        out.append(dict(who, slot=slot, key=f"{who['slug']}__{slot.replace(':', '_')}", want=want.split(','), parts=parts, text=' '.join(p[2] for p in parts)))
    return out


def script(l, way):
    if way == 'k': return ' '.join(f'[{k}] {t}' for k, e, t in l['parts'])
    if way == 'e': return ' '.join(f'[{e}] {t}' for k, e, t in l['parts'])
    return f"[{l['habit']}, acting not reading] " + ' '.join(f'[{e}] {t}' for k, e, t in l['parts'])


if __name__ == '__main__':
    out, start, takes, only = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]; again = os.environ.get('AGAIN', ''); T = table(f'{HERE}/requests/{again}') if again else table(); n = 0; tag = (lambda w: w.upper()) if again else (lambda w: w)   # 다시 하는 것은 큰 글자 K·E·P
    for i, slug in enumerate(dict.fromkeys(l['slug'] for l in T)):
        if only and slug not in only: continue
        L = [l for l in T if l['slug'] == slug]; v = L[0]['voice']; rows = []
        if slug == 'edelweiss': rows.append(f'voice\tvoices/{v}.gguf\trefs/edelweiss-s5-9050.wav\t하! 너 같은 사냥감을 다른 녀석한테 양보할 순 없지!')
        rows.append(f'use\t{v}\tvoices/{v}.gguf')
        for t in range(takes):
            for way in 'kep':
                for j, l in enumerate(L): n += 1; rows.append(say(f"out/feel/{l['key']}-{tag(way)}{t + 1}.wav", script(l, way), 50000 + i * 2000 + j * 40 + 'kep'.index(way) * 10 + t + (5 if again else 0), v, 11))
        open(f'{out}/rest-0{start + i}-feel{2 if again else ''}-{slug}.txt', 'w').write('\n'.join(rows + ['end']) + '\n'); print(slug, len(L), len(rows))
    print(len(T), n)
