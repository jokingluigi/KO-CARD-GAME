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
