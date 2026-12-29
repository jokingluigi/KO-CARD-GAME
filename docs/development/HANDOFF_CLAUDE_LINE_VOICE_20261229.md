# 대사 목소리(더빙) 인계 (Claude, 2026-12-29)

브랜치 `claude/line-voice-20261229` (바탕: 운영 254327f3 + 인계 문서). **배포 안 함(대표님 "배포해" 대기).** 비상업용 체험판으로 만든 로지양 소리 파일은 뺐으므로 기본 목소리는 0개다. 배포하면 운영 DB에 빈 표 `line_voices`(0065)·`voice_requests`(0066) 두 개가 생긴다(카드·챔피언 표는 건드리지 않음).
대표님 결정: 무료, 대사를 읽는 더빙, AI 티가 적은 **Drama 3**(연기용) 방식. 먼저 **로지양 한 장만** 예시로.

## 동작
- 기본 목소리: `artifacts/ko-game/public/vendor/ko-voice/*.mp3` + `lib/game-engine/src/line-voice.ts`의 `BUILT_IN_LINE_VOICES`(카드 id·대사 칸·대사 글·파일). 코드와 함께 배포되므로 운영 자료를 고칠 필요가 없다.
- 관리자가 카드 편집 '대사' 칸 아래에서 듣기·파일 올리기·녹음·크기·끄기·되돌리기 → `line_voices` 표(`0065`), API `GET/PUT/DELETE /api/admin/line-voices`. 관리자가 정한 것이 기본 목소리보다 먼저. `audio_asset_id`가 빈 글이면 끄기.
- 게임은 `GET /api/line-voices`로 받는다. **지금 대사와 목소리를 정할 때의 대사가 낱말까지 같을 때만** 나온다(띄어쓰기·점·물결 차이는 같은 것으로 봄).
- 박자(`src/audio/voice-moments.ts`): 등장은 고유 연출의 '쿵' 0.09초 뒤(`Signature.settle`), 리타이어·파괴는 공격이 닿는 순간. 알림이 없으면 말풍선과 함께.
- 소리(`audio-manager.playVoice`, `web-audio-sfx.speak`): 효과음과 다른 길(먹먹해지는 필터·20개 제한 없음), 말하는 동안 효과음·음악을 낮춤. 한 번에 한 명만. 게임 설정에 '캐릭터 목소리' 크기 막대.
- 레전더리 대사 띠는 목소리가 끝날 때까지 보인다(화면을 누르면 전처럼 닫히고 말은 계속).
- 내 손패와 양쪽 필드 카드의 목소리만 미리 받는다. 상대 손패는 보지 않는다.

## 사본
`content-mirror.ts`의 `NEWLY_ADDED_TABLES`: 운영에 아직 없는 새 표는 사본에 없어도 빈 표로 본다. `line_voices`가 운영에 배포된 뒤에는 지워도 된다.

## 확인
- tsc 3곳, 두 빌드, 단위 시험 756개 중 755 통과(남은 1개는 기존 실패 "existing menu layouts…"). 새 시험 `line-voice.test.ts`, `line-voices.test.ts`.
- 개발 서버 빌드본에서 관리자 칸을 PC·폰 크기로 처음부터 끝까지 사용, 카드 내용은 그대로임을 비교.
- 실제 대전 화면에서 로지양 등장·리타이어의 소리를 녹음해 박자 확인(쿵 2.044초 / 목소리 2.144초).
- 못 한 것: 귀로 듣기, 실제 휴대폰, 온라인 대전 두 명. `quality:release --live`는 배포 직전에.

## 다음
- 다른 레전더리·챔피언 목소리. 챔피언 대사(승리·감정표현 등)는 아직 연결하지 않았다(표는 `owner_kind`로 같이 쓸 수 있음).
- Drama 3 체험 창구(huggingface.co/spaces/fishaudio/Drama-3)는 로그인하지 않으면 하루 몇 번뿐. 사용 조건: 연 매출 50만 달러 미만 무료(`ko-voice/README.md`).

## 추가: 목소리 요청사항 칸 (2026-12-29 저녁)

- 카드 편집 '대사' 맨 아래 "목소리 요청사항"(선수 카드만, 500자). 잠깐 멈추면 저절로 저장, 비우면 줄을 지운다. 게임(`GET /api/line-voices`)에는 보내지 않는다.
- 표 `voice_requests`(`0066`), API `GET /api/admin/line-voices` 의 `requests`, `PUT /api/admin/line-voices/request`. 카드를 지우면 같이 지운다. 콘텐츠 사본에 포함.
- 검증: PC 1440·폰 390 화면에서 적기·바로 나가기·다시 열기·비우기·다른 카드와 안 섞임·기술 카드에는 없음·글자 수·로그인 안 함(401)·카드 내용 그대로.
- 미완료: 챔피언 편집 화면에는 아직 없다.
