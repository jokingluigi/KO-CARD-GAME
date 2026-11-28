"""Public read-only fixture assets for isolated browser QA. No credentials or DB needed."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import urllib.request

catalog = json.loads(Path('artifacts/ko-game/public/tutorial-catalog.json').read_text())
art = Path('/tmp/ko-landing-art')
legacy_art = Path('/tmp/tutorial-art')
art.mkdir(exist_ok=True)
legacy_art.mkdir(exist_ok=True)
for kind in ('cards', 'champions'):
    Path('/tmp/tutorial-live-' + kind + '.json').write_text(json.dumps({kind: catalog[kind]}))

def fetch(entry):
    dest = art / (entry['id'] + '.png')
    if not dest.exists():
        dest.write_bytes(urllib.request.urlopen('https://ko-card-game.onrender.com' + entry['imageUrl'], timeout=45).read())
    (legacy_art / dest.name).write_bytes(dest.read_bytes())
    return entry['name']

with ThreadPoolExecutor(max_workers=6) as pool:
    for name in pool.map(fetch, catalog['cards'] + catalog['champions']):
        print('Ready:', name)
