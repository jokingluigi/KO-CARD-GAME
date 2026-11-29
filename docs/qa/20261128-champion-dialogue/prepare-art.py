from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json,urllib.request,hashlib
cards=json.loads(Path('artifacts/ko-game/src/game/qa/fixtures/cards-2026-10-12-all.json').read_text())
champions=json.loads(Path('artifacts/ko-game/src/game/qa/fixtures/champions-2026-10-12-all.json').read_text())
selected=[c for c in cards if c['name'] in ['MPG','봉인','만당','리버덩크','보드바']]+[c for c in champions if c['name'] in ['챔피언 퍼플레인','챔피언 피 스타 세븐']]
cache=Path('/tmp/ko-dialogue-art');cache.mkdir(exist_ok=True)
def get(c):
 url=c.get('imageUrl')
 if not url:return
 dest=cache/hashlib.sha256(url.encode()).hexdigest()
 if not dest.exists():dest.write_bytes(urllib.request.urlopen('https://ko-card-game.onrender.com'+url,timeout=45).read())
 print(c['name'],dest.stat().st_size)
with ThreadPoolExecutor(max_workers=6) as pool:list(pool.map(get,selected))
