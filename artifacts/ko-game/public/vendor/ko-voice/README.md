# 캐릭터 대사 목소리(기본 더빙)

- 목록과 어느 대사에 쓰는지: `lib/game-engine/src/line-voice.ts` 의 `BUILT_IN_LINE_VOICES`
- 만드는 법: Fish Audio **Drama 3** 에 캐릭터 설명·상황·지문을 주고 연기시킨 뒤, 앞뒤를 자르고 크기를 맞췄다(-13.5 기준, 모노 80kbps).
- 특정 실제 인물의 목소리를 따라 하지 않았다(글로 설명한 가상의 목소리).
- **사용 조건 — 배포 전에 정리할 것(2026-12-29)**
  - 모델을 직접 돌려 만든 소리: Fish Audio Community License 1.0에 따라 연 매출 50만 달러 미만이면 상업적으로도 무료(https://huggingface.co/fishaudio/drama-3/blob/main/LICENSE).
  - 지금 이 폴더의 두 파일은 **무료 체험 화면**(huggingface.co/spaces/fishaudio/Drama-3)에서 만들었고, 그 화면 아래에는 "연구·비상업용"이라고 적혀 있다.
  - 그래서 공개 게임에 올리기 전에 상업 사용이 분명한 방법(유료 API 또는 직접 실행)으로 **다시 만들어 바꿔야 한다.**

| 파일 | 카드 | 대사 |
|---|---|---|
| rozi-summon.mp3 | 로지양 | 등장 "젠장 어떻게든 되라~~~~" |
| rozi-retire.mp3 | 로지양 | 리타이어 "따흐앙!" |

Built with Fish Audio.
