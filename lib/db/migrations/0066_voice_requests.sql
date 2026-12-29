-- 목소리 요청사항: 관리자가 카드마다 "이런 목소리로" 라고 적어 두는 글. 새 표만 추가한다.
-- 카드·챔피언 표는 읽지도 고치지도 않는다. 줄이 없으면 요청 없음.
CREATE TABLE IF NOT EXISTS voice_requests (
  owner_kind text NOT NULL,
  owner_id text NOT NULL,
  note text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_kind, owner_id)
);
