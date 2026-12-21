# Claude 인계: 레전더리 퇴장·턴 효과 연출을 주문 카드 뒤로 (2026-12-21)

- 브랜치 `claude/trigger-after-spell-r3-20261221` (운영 `de63bef5` 위로 다시 얹음). 수정 커밋 `9feda38d`, 인계 커밋 `8f728f75`.
- 변경: `signature-fx/index.ts` `startSignatureTrigger`에 `afterSpell` 추가. 같은 순간 낸 주문 카드(`.card-play-animation--technique`)가 뜨면 사라질 때까지(최대 2.6초) 기다렸다가 시작한다. 기다리는 동안 붙잡기(hold)는 유지한다. `game-state-preview.tsx`가 같은 사건 묶음에 TECHNIQUE `CARD_PLAYED`가 있으면 `afterSpell`을 넘긴다.
- 원인: 사냥으로 엄청난 현상수배서를 리타이어시키면 퇴장 연출이 주문 카드 뒤에 가려졌다.
- 참고: 엄청난 현상수배서 '퇴장'은 규칙상 리타이어 때만 발동한다(`rules-glossary.ts`). 파괴로는 발동하지 않는 것이 맞고, 코드도 그렇게 동작한다.
- 검증: ko-game tsc 통과, components·signature-fx 테스트 288개 통과, 실험실 녹화 확인(주문 카드가 사라진 뒤 수배서 연출 → K.O. → '수배 획득').

## 운영 배포 기록 (2026-12-21, 대표님 요청 "고치고 배포까지 하세요")
- 배포 커밋 `8f728f757c539c21481af7ccedd12eecd893f09c`. Codex 전장 작업(`b8ea0261`~`de63bef5`)도 함께 운영에 올라갔다(전장 추첨 켜기 `enable` 단계는 실행하지 않음).
- 배포 전: GitHub `Required game quality`가 `de63bef5`와 `8f728f75` 둘 다 성공. 로컬 `pnpm quality:release --live` 통과(이 환경에서는 `KO_QUALITY_POSTGRES_ADMIN_URL=postgresql://root@127.0.0.1:5432/postgres`, `KO_QA_PLAYWRIGHT`/`KO_QA_CHROMIUM_EXECUTABLE` 지정 필요).
- 두 서비스 `APPROVED_PRODUCTION_COMMIT` 설정 → healthz revision 일치, 정적 사이트 live, 배포된 화면 파일에 `afterSpell` 코드 확인.
- 콘텐츠 사본 전후 비교(cards 240, champions 17, card_tags, card_frame_definitions, card_skin_definitions, ai_decks, battlefield_settings) 모두 같음.
- 테스트 서버 `fix/champion-arena-composition` 빨리감기 후 배포.
