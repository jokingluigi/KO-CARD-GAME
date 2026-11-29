# 초기 조사 (2026-11-29)
기준 e275f4f. 대사/체력 수정 보존. 배포/운영 데이터 변경 금지.

|항목|코드에서 확인한 현상/공통 경로|수정 방향|
|---|---|---|
|1 입력 상태|online-match 상단은 presentationBusy를 보지 않음. 버튼/전송/보드 각자 조건|공통 입력 상태 모델 및 동일 이유 표시, 오래된 완료 콜백 식별|
|2 제한 시간|online commitTransition/draft syncBattle은 엔진 턴 변경 즉시 deadline 시작. 클라이언트는 그 후 연출을 잠금|서버가 실제 이벤트에서 유한한 강제 연출 시간을 산정하여 deadline에 반영, 같은 메타데이터로 클라이언트 종료 상한 설정. 선택적 도움말은 제외|
|3 사용 불가|버튼은 canUseChampionAbility(턴/비용), 서버는 getLegalActions(실제 실행 probe). 실패 사유는 generic으로 소실|합법 행동 목록으로 활성화 통일, 실제 엔진 실패 사유 공유|
|4 순차 선택|SCRIPT continuation에 현재 SELECT/전체 steps/registers 존재하지만 UI는 local minTargets만 표시. 취소는 committed state를 유지하는 분기가 존재|serialized frame 기반 전체 단계/이전 선택/확정 비용/취소 의미 설명, 환불 여부 실제 테스트|
|5 설명 참조|블랙마카롱 reviewed/balance 기록의 텍스트와 summonName이 다름. 완료 보상 helper는 이미 finisher 우선|실제 참조 기반 이름/출처 표시 및 확인된 오래된 별칭 수정. 기존 보상 helper 사용처 점검|
|6 대사/알림|대사/체력은 직전 두 커밋에서 수정. TURN 알림과 일반 대사는 별도 레이어|기존 수정 회귀, 중요 알림 시 일반 대사 억제·반복 간격|
|7 손패/키워드|손패 overflow auto + scrollbar-none, 명확한 이동/잔여 카드 안내 없음. presentation-feedback label은 카드 위치의 독립 레이어|overflow 위치 표시/이동 버튼, transient label 폭/줄바꿈 제한. 실제 카드 키워드와 구분|
|8 기록/동선|draft 결과 turns=raw battle.turn, HUD/recap은 matchTurnNumber. 덱 변경은 종료 draft session으로 이동. 기존 새 드래프트도 currentId 다시 load|기존 공통 턴 단위를 표시 경로에서 사용, 모드별 다음 경기 버튼 및 명시적 새 작성 경로|
