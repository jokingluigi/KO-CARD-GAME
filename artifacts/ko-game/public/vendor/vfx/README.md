# 고유 연출 이펙트 그림 (vendor/vfx)

레전더리·챔피언 고유 연출에 쓰는 이펙트 그림이에요. 오픈소스 원본을 우리 게임 색(검정·숯 바탕 + 금 강조 + 카드별 포인트 색)으로
다시 칠해서 WebP로 만든 것이에요. 만드는 방법: `scripts/build-signature-vfx.py`.

## 원본과 라이선스 (모두 CC0 — 상업용 사용·수정 가능, 출처 표시 의무 없음)

| 그림 | 원본 | 라이선스 |
| --- | --- | --- |
| smoke-*, blast-*, dust-ring, dust-pale, plume-* | Unity Labs Paris, "Free VFX image sequences and flipbooks" (Houdini 연기·폭발) — https://unity.com/blog/engine-platform/free-vfx-image-sequences-flipbooks | CC0 |
| shock-*, speedlines, thunder-*, star-gold, spark-*, spike-*, shards-obsidian, feather-dark, pillar-gold, rain-violet, fog-violet | Effekseer 공식 샘플 그림 (Release/Sample/*/Texture) — https://github.com/effekseer/Effekseer · "The data for textures and effects is CC-0" | CC0 |
| flash-white | Effekseer ResourceData 샘플 그림 — https://github.com/effekseer/ResourceData | CC0 |
| burst-*, airburst-*, aura-*, ring-*, tornado-violet, halo-ring-gold, splash-violet | OpenGameArt "RPG VFX pack" (System G6) — https://opengameart.org/content/rpg-vfx-pack | CC0 |

원본은 저장소에 넣지 않았어요. 위 주소에서 받아 `scripts/build-signature-vfx.py <원본폴더> <출력폴더>` 로 다시 만들 수 있어요.

## 2026-12-26 추가
- 톱니·유리·뼈·금화·초승달·하트·발바닥·사슬·검·카드·깃발·종이·수배지: 기존 그림에 입체 조명을 입힌 것(`scripts/build-vfx-relief.py`).
- `gift-box.webp`: KO CARD GAME '선물 상자' 카드 그림(대표님 소유)에서 상자만 잘라 낸 것. 외부 소재 아님.
- 효과음은 `../ko-mix/` (전부 CC0 녹음을 겹쳐 만든 것, 출처는 그 안 manifest.json).

2026-12-27: 불꽃·발톱·번개·번쩍·충격파·눈·먹물·거품·발도장·하트·별 등은 `scripts/build-vfx-materials.py`로 직접 그린 자체 제작 그림이다(외부 소재 없음).

2026-12-29: `cut-*`·`rake-*`·`punch-*`·`pierce-*`·`mark-*`·`land-dust`는 `scripts/build-vfx-strikes.py`로 직접 그린 자체 제작 그림이다(외부 소재 없음). 일반 공격의 무기별 타격(`strikes.ts`)이 쓴다.
