"""사람이 실제로 연기한 녹음으로 목소리 본보기를 만든다. 글로만 설명해 지어낸 목소리가 기계 같다는 의견을 받고 바꾼 방식이다.

  python acted_refs.py 녹음폴더 나갈폴더
녹음폴더 아래: emns/<이름>.wav, thorsten/<이름>.wav

쓰는 녹음은 주인이 상업 이용과 목소리 합성을 허락한 것만이다(다른 녹음을 넣기 전에 반드시 조건부터 확인할 것).
- EMNS (Noriy Kari 외, Apache 2.0): 게임·드라마·만화 이야기용으로 여자 배우가 감정을 연기한 영어 녹음. https://www.openslr.org/136/
- Thorsten-Voice 2021.06 Emotional (Thorsten Müller, CC0): 본인이 합성용으로 기증한 독일어 남자 녹음. https://doi.org/10.5281/zenodo.5525023
빠르기를 바꾸면(speed) 높이와 목통 크기가 함께 바뀌어 다른 사람이 된다. 사람 소리의 결은 그대로라 기계음이 끼지 않는다.
실제 가수·배우를 흉내 내려고 그 사람 녹음을 넣는 일은 하지 않는다.
"""
import json, os, sys
import librosa, numpy as np, soundfile as sf
from tighten import tighten

E, T = 'emns', 'thorsten'
VOICES = {
    'pandora-a': (.96, [(E, 'j8iAgk4', 'Dozier was born in Arcadia, Florida.'), (E, 'pX8WOWJ', 'It is the county seat of Summit County.'), (E, 'hZrSXbD', 'Ambient sounds make relaxing environments.')]),
    'pandora-b': (1.0, [(E, 'mn1tydd', "Now, what's the next thing?"), (E, 'JIv7bfX', "Sally has wanted Charlie Brown's bedroom for years."), (E, 'lS8TbiH', 'It is located near the school at Church Lane.')]),
    'pandora-c': (.92, [(E, 'pX8WOWJ', 'It is the county seat of Summit County.'), (E, 'JPvzDSf', 'Little things please little minds.'), (E, 'r2kkK1M', "Yanagi's hobbies are hanging with friends and karaoke.")]),
    'rage-a': (.96, [(E, 'Z6kyVNw', 'Unauthorized thinking of it is prohibited.'), (E, 'kCcRVu5', 'The rings are not planar, but are twisted in three dimensions.'), (E, 'r2shSgF', 'He was the star of the league.')]),
    'rage-b': (.92, [(E, '8Kz1gZi', 'They count Superman as well as Superwoman amongst their friends.'), (E, 'Z6kyVNw', 'Unauthorized thinking of it is prohibited.'), (E, 'hMzoUtW', 'Take care of the pence and the pounds will take care of themselves.')]),
    'boy-a': (.90, [(E, 'OzUEoUs', "The nakshatra's symbol is a coiled serpent."), (E, 'KkeDrQa', 'When the park was opened, the farmhouse was converted into a lodge.'), (E, 'd6Yhhg2', 'Xinjiang became under virtual Soviet control.')]),
    'boy-b': (.85, [(E, '1EViUfP', 'Only two singles were produced from Careful What You Wish For.'), (E, 'OzUEoUs', "The nakshatra's symbol is a coiled serpent."), (E, 'IOlLL1O', 'One must make an effort for an old school friend.')]),
    'boy-c': (1.28, [(T, 'amused-120', 'Ziehen Sie sich einmal zurück!'), (T, 'surprised-307', 'Muss denn immer alles erst auf den letzten Drücker fertig werden?'), (T, 'amused-259', 'Dann ist er bei Adriane genau an der richtigen Adresse.'), (T, 'surprised-387', 'Herr Kapitän, ich stehe Ihnen mit all meinen Kräften zu Diensten!')]),
    'star-a': (1.15, [(T, 'amused-259', 'Dann ist er bei Adriane genau an der richtigen Adresse.'), (T, 'amused-199', 'Luft ist nicht nur notwendig zum Atmen, sondern auch zum Fliegen!'), (T, 'amused-052', 'Er tut, wie ihm geheißen.'), (T, 'drunk-206', 'Okay, ich warte im Wagen.')]),
    'star-b': (.80, [(E, 'RasdZ7f', 'The Ministry of Public Security is the principal police authority.'), (E, 'GQseOat', 'Sime never played sports professionally.'), (E, 'ItBDShw', 'The following are the listed buildings in Keswick.')]),
    # 둘째 판: 본보기도 숨소리 자리가 살아 있는 녹음으로만 고른다(8~16kHz 가 -17dB 위)
    'pandora-d': (.97, [(E, '9H4Wu4T', 'It was a small chance but our only one.'), (E, 'o4jFM9e', 'His father was a novelty salesman.'), (E, 'mn1tydd', "Now, what's the next thing?")]),
    'pandora-e': (.94, [(E, '9H4Wu4T', 'It was a small chance but our only one.'), (E, 'ce2lDcA', 'The first programme was The Morning Show with Alex Bell and Susan Morrison.')]),
    'rage-c': (.97, [(E, '0CQyKuq', "An ultimatum game is a form of Hobson's choice."), (E, '8Kz1gZi', 'They count Superman as well as Superwoman amongst their friends.'), (E, 'mv0wfDf', 'It also offers scholarships and awards to its members.')]),
    'boy-d': (.93, [(E, 'DVCtQZM', "He pointed out the flaw in his brother's argument."), (E, 'R9Duktf', 'Of course I got out directly and took his arm.'), (E, 'vSLKerL', 'A little boy is raking leaves.')]),
    'star-d': (1.2, [(T, 'whisper-042', 'Ist sie nicht hinreißend?'), (T, 'whisper-038', 'Bilde doch ein Trio mit Frau Gerloff und Herrn Schnuppe!'), (T, 'amused-259', 'Dann ist er bei Adriane genau an der richtigen Adresse.')]),
    # 셋째 판: 느리게 하면 높은 숨소리가 같이 내려가 사라진다(녹음마다 위쪽이 잘려 있음). 바꾼 뒤에도 8~16kHz 가 -17dB 위인 것만 쓴다
    'star-e': (.84, [(E, 'OoMMQa1', 'Black would later become a partner in the business with Shaw.'), (E, 'rMF5bCZ', 'Thus, a precedent was set.'), (E, 'qEEhlex', 'He was educated at Harrow School and Trinity College, Cambridge.')]),
    'star-f': (.79, [(E, 'pYKlCHD', 'A tour was being planned but was eventually scrapped due to financial concerns.'), (E, 'OoMMQa1', 'Black would later become a partner in the business with Shaw.')]),
    'pandora-f': (.93, [(E, '9H4Wu4T', 'It was a small chance but our only one.'), (E, 'Xzr8F3R', 'Junior Rotter and Sue Helen were sibling rivals.'), (E, 'fw80py0', 'The name was also given to a journal associated with the movement.')]),
    'boy-e': (.90, [(E, 'rMF5bCZ', 'Thus, a precedent was set.'), (E, 'DVCtQZM', "He pointed out the flaw in his brother's argument."), (E, 'iqI0GbR', 'Moscow City has a considerable share of stock of the plant.')]),
    # 여자 녹음으로 만든 소년은 여자아이로 들릴 수 있어, 남자 녹음을 빠르게 한 것도 둔다
    'boy-f': (1.22, [(T, 'surprised-378', 'Okay, ich trage den schweren Rucksack, aber dafür trägst du mich.'), (T, 'surprised-387', 'Herr Kapitän, ich stehe Ihnen mit all meinen Kräften zu Diensten!'), (T, 'surprised-125', 'Ausflugsdampfer versenkt!'), (T, 'surprised-229', 'Wie viel kommt zusammen an einem Tag des Pfandflaschensammelns?')]),
    'boy-g': (1.36, [(T, 'surprised-387', 'Herr Kapitän, ich stehe Ihnen mit all meinen Kräften zu Diensten!'), (T, 'surprised-378', 'Okay, ich trage den schweren Rucksack, aber dafür trägst du mich.'), (T, 'surprised-267', 'Hundert Gigabyte, wer soll jemals so viel Speicherplatz brauchen?'), (T, 'surprised-125', 'Ausflugsdampfer versenkt!')]),
    'star-g': (1.12, [(T, 'amused-369', 'Wer hat schon Lust, je zwei zueinander passende Strümpfe aus dem Wäscheberg herauszusuchen?'), (T, 'drunk-394', 'Kommen Sie heraus, aber dalli!'), (T, 'amused-342', 'Dass man so skrupellos unbedarfte Alte abzockt, ist eine Schweinerei!')]),
    'star-h': (1.2, [(T, 'amused-369', 'Wer hat schon Lust, je zwei zueinander passende Strümpfe aus dem Wäscheberg herauszusuchen?'), (T, 'drunk-394', 'Kommen Sie heraus, aber dalli!'), (T, 'amused-342', 'Dass man so skrupellos unbedarfte Alte abzockt, ist eine Schweinerei!')]),
    'star-i': (1.12, [(T, 'amused-369', 'Wer hat schon Lust, je zwei zueinander passende Strümpfe aus dem Wäscheberg herauszusuchen?'), (T, 'whisper-038', 'Bilde doch ein Trio mit Frau Gerloff und Herrn Schnuppe!'), (T, 'drunk-394', 'Kommen Sie heraus, aber dalli!')]),
    # 소년(boy-f·g)에서 결이 가장 잘 살아난 '놀람' 녹음에 속삭임을 섞은 것
    'star-j': (1.2, [(T, 'surprised-232', 'Notfalls wirf eine Münze.'), (T, 'whisper-042', 'Ist sie nicht hinreißend?'), (T, 'surprised-378', 'Okay, ich trage den schweren Rucksack, aber dafür trägst du mich.'), (T, 'surprised-229', 'Wie viel kommt zusammen an einem Tag des Pfandflaschensammelns?')]),
    'star-k': (1.32, [(T, 'surprised-232', 'Notfalls wirf eine Münze.'), (T, 'surprised-387', 'Herr Kapitän, ich stehe Ihnen mit all meinen Kräften zu Diensten!'), (T, 'surprised-378', 'Okay, ich trage den schweren Rucksack, aber dafür trägst du mich.')]),
    'star-c': (1.15, [(T, 'whisper-042', 'Ist sie nicht hinreißend?'), (T, 'amused-276', 'Des Herstellers Produktpalette ist mittlerweile riesig.'), (T, 'drunk-206', 'Okay, ich warte im Wagen.'), (T, 'amused-127', 'Was bringt es, sich über diese Chaoten zu echauffieren?')]),
}


def clip(path, speed):
    y, sr = librosa.load(path, sr=44100); y = librosa.effects.trim(y, top_db=42)[0]
    if speed != 1: y = librosa.resample(y, orig_sr=round(sr * speed), target_sr=sr)   # 44100*speed 짜리로 보고 44100 으로 바꾸면 그만큼 느려지고 낮아진다
    y = tighten(y, sr)
    loud = np.sqrt(np.mean(y[np.abs(y) > .02 * np.abs(y).max()] ** 2)); y = y * min(.1 / loud, .89 / np.abs(y).max()); pad = np.zeros(int(.12 * sr), 'f4'); return np.concatenate([pad, y, pad]).astype('f4'), sr


if __name__ == '__main__':
    src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True); rows = {}
    for name, (speed, clips) in VOICES.items():
        rows[name] = []
        for n, (who, file, text) in enumerate(clips, 1):
            y, sr = clip(f'{src}/{who}/{file}.wav', speed); sf.write(f'{out}/{name}-{n}.wav', y, sr, subtype='PCM_16'); rows[name].append((f'{name}-{n}.wav', text, round(len(y) / sr, 1)))
    json.dump(rows, open(f'{out}/refs.json', 'w'), ensure_ascii=False, indent=1); print({k: sum(c[2] for c in v) for k, v in rows.items()})
