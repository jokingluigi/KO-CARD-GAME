# Claude 인계: 레전더리 퇴장·턴 효과 연출을 주문 카드 뒤로 (2026-12-21)

- 브랜치 `claude/trigger-after-spell-r2-20261221` (운영 브랜치 `7b44fc79` 위, 빨리감기 가능). 운영 배포 안 함.
- 변경: `signature-fx/index.ts` `startSignatureTrigger`에 `afterSpell` 추가. 같은 순간 낸 주문 카드(`.card-play-animation--technique`)가 뜨면 사라질 때까지(최대 2.6초) 기다렸다가 시작한다. 기다리는 동안 붙잡기(hold)는 유지한다. `game-state-preview.tsx`가 같은 사건 묶음에 TECHNIQUE `CARD_PLAYED`가 있으면 `afterSpell`을 넘긴다.
- 원인: 사냥으로 엄청난 현상수배서를 리타이어시키면 퇴장 연출이 주문 카드 뒤에 가려졌다.
- 참고: 엄청난 현상수배서 '퇴장'은 규칙상 리타이어 때만 발동한다(`rules-glossary.ts`). 파괴로는 발동하지 않는 것이 맞고, 코드도 그렇게 동작한다.
- 검증: ko-game tsc 통과, components·signature-fx 테스트 288개 통과, 실험실 녹화 확인(주문 카드가 사라진 뒤 수배서 연출 → K.O. → '수배 획득').
- 배포 보류 이유: 운영 브랜치에 아직 운영에 안 올라간 Codex 전장 공개 작업(b8ea0261~7b44fc79)이 있다. Required game quality가 진행 중이거나 실패 상태라, 지금 운영 브랜치를 배포하면 그 작업도 함께 올라간다. 전장 공개 배포 때 함께 올리거나, 대표님 결정에 따른다.
