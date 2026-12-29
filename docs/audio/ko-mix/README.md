# KO 효과음 묶음 만드는 법 (2026-12-29)

`artifacts/ko-game/public/vendor/ko-mix/*.mp3` 는 아래 코드로 만들었다. 전부 CC0(상업 사용 가능) 녹음을 겹치고 다듬은 것이고,
파일마다 어떤 녹음을 썼는지는 같은 폴더의 `manifest.json` 에 적혀 있다.

- `dsp.py` 섞는 도구(자르기·높낮이·울림·저음·압축·크기 맞추기), `an.py` 재는 도구
- `r_hits.py` 데미지 크기별 타격음 5단계, `r_weap.py` 무기 소리 45종, `r_game.py` 카드·주문·등장·관중·승패 등
- `build.py <r_hits|r_weap|r_game> [이름…]` 만들기, `manifest.py` 출처표 만들기
- 원본 녹음(약 420MB)은 저장소에 넣지 않는다. `manifest.json` 의 주소에서 다시 받아 `/tmp/snd/raw`, `/tmp/snd/fs`, `/tmp/snd/vcsl`, `/tmp/snd/vsco` 에 풀면 된다.
- 파일이 늘거나 줄면 `src/audio/ko-mix-list.ts` 의 개수를 맞춘다(테스트가 검사한다).

만들 때 지킨 것: 맞는 첫 순간은 0.01초 안에 바로, 저음은 폰 스피커에서도 들리게 배음을 더함, 쇠 '띵~' 울림 없음, 같은 소리는 2~3가지로 변주.
