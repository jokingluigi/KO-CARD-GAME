"""고르신 목소리를 게임에 넣는다: 소리 파일을 복사하고 목록(built-in-voices.ts)을 다시 쓴다.

  python to_game.py requests/rojiyang.json 나올폴더      (나올폴더 = publish.py 가 만든 곳. A 로 고른 것만 들어간다)
같은 캐릭터를 다시 넣으면 옛 파일을 새 파일로 바꾼다. 파일 이름에 내용 표시가 붙어 옛 소리가 남아 나오지 않는다.
"""
import glob, hashlib, json, os, re, shutil, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')); PUBLIC = ROOT + '/artifacts/ko-game/public/vendor/ko-voice'; LIST = ROOT + '/lib/game-engine/src/built-in-voices.ts'
HEAD = """/** 게임에 함께 들어 있는 목소리 목록. docs/audio/ko-voice/to_game.py 가 쓴다(손으로 고치지 않는다). lines = [대사 칸, 파일 이름, 그 대사] */
export type BuiltInVoiceOwner = { kind: "CARD" | "CHAMPION" | "OBSERVER"; id: string; name: string; folder: string; lines: readonly (readonly [slot: string, file: string, line: string])[] };
export const BUILT_IN_VOICE_FILES: readonly BuiltInVoiceOwner[] = """


def main(spec_path, out):
    spec = json.load(open(spec_path)); slug = spec.get('slug') or os.path.splitext(os.path.basename(spec_path))[0]; folder = f'{PUBLIC}/{slug}'
    owners = json.loads(re.search(r'BuiltInVoiceOwner\[\] = (\[.*\]);\s*$', open(LIST).read(), re.S).group(1)) if os.path.exists(LIST) else []
    owners = [o for o in owners if o['folder'] != slug]; shutil.rmtree(folder, ignore_errors=True); os.makedirs(folder); mine = {}
    for l in spec['lines']:
        source = f"{out}/{l['slot'].replace(':', '_')}.mp3"
        if not os.path.exists(source): print('소리가 없어 건너뜀:', l['slot']); continue
        card = l['slot'].startswith('card-'); slot = l['slot'][5:] if card else l['slot']
        name = f"{l['slot'].replace(':', '_')}-{hashlib.sha256(open(source, 'rb').read()).hexdigest()[:8]}"; shutil.copy(source, f'{folder}/{name}.mp3')
        kind = 'CARD' if card else spec['ownerKind']; mine.setdefault(kind, dict(kind=kind, id=spec['cardId'] if card else spec['ownerId'], name=spec['name'], folder=slug, lines=[]))['lines'].append([slot, name, l['line']])
    owners += mine.values(); body = '[\n' + ',\n'.join('  ' + json.dumps({k: v for k, v in o.items() if k != 'lines'}, ensure_ascii=False)[:-1] + ', "lines": [\n' + ',\n'.join('    ' + json.dumps(l, ensure_ascii=False) for l in o['lines']) + '\n  ]}' for o in owners) + '\n]'
    json.loads(body); open(LIST, 'w').write(HEAD + body + ';\n')
    print(slug, sum(len(o['lines']) for o in mine.values()), '개', sum(os.path.getsize(p) for p in glob.glob(folder + '/*')) // 1024, 'KB')


if __name__ == '__main__': main(*sys.argv[1:])
