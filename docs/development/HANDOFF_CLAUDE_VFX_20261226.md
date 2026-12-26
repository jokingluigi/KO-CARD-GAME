# 인계: 이펙트 그림체 통일 + 산타 로지양 연출 (Claude, 2026-12-26)

브랜치 `claude/vfx-quality-20261226` = `claude/patch5-20261223` + 운영 `c6347837`. **미배포.**

## 방향(대표님)
원래 연출의 모양·색·크기·박자는 그대로 두고 품질만. 흐린 실사 불빛은 게임과 안 어울림 → 카드 그림처럼 검은 외곽선 + 색 3단.

## 파일 (`artifacts/ko-game/src/components/signature-fx/`)
- `gpu.ts` WebGL 그리기. 그림(sprite: 만화풍 문턱 처리·매끈한 확대·빛 번짐), 뭉게구름(puff), 집중선(focus), 빛 고임(light), 알갱이. 층 3개(over/under/hit).
- `vfx.ts` `CEL`(만화풍으로 그릴 그림 종류), `GAIN`(어두운 그림 밝기), `PUFF`(연기·먼지 → 뭉게구름), `FEEL`.
- `looks.ts` 가벼운 공통 마감: 빛 번짐·불티·집중선, 일반 타격 불티.
- `cards.ts` `slam`: '쾅'을 직접 짠 8장에 마감을 얹는 시각·색. `start`: 카드를 내는 순간 한 번.
- `legends2.ts` `산타 로지양`(style `gift`, motion `sneak`).
- `scripts/build-vfx-relief.py` 물건 그림 입체 조명·핏빛 마법진·선물 상자·썰매 방울. `build-signature-vfx.py`는 `HD=2`로 한 장짜리 그림을 두 배로.
  순서: `HD=2 build-signature-vfx.py <원본> <임시>` → 임시를 vfx에 복사 → `build-vfx-relief.py <임시> <vfx> <선물 상자 그림>`.

## 렉 방지
- 같은 그림은 한 번에 묶어 그림(ANGLE_instanced_arrays), 화면 밖은 건너뜀, 화면 크기는 바뀔 때만 측정.
- 그래픽 메모리 한도(폰 층당 40MB), 그림 올리기·셰이더 준비는 쉬는 시간에 한 개씩.
- 느리면 해상도를 낮추고(최저 42%), 그래도 느리면 예전 2D 방식으로 전환. WebGL이 없거나 CPU 흉내면 처음부터 예전 방식.
- 측정(390x844): 한 장면에 칠하는 양 보통 0.1~0.8백만 칸, 최대 약 4백만 칸. 게임 코드 시간 중앙값 5.7ms → 1.4ms.

## 검증
tsc 3종·빌드 통과, 테스트 689개 중 688 통과(남은 1개는 기존 home-lobby-policy). 고유 연출 카드·피니셔를 폰 화면에서 내 보고 확인. 그래픽 칩 없음/너무 느림 전환 확인.

## 미확인
실제 폰 속도, 온라인 대전.
