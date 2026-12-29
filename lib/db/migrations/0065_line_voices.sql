-- 대사 목소리(더빙): 관리자가 대사마다 직접 정한 소리 파일. 새 표만 추가한다.
-- 카드·챔피언 표는 읽지도 고치지도 않는다. 이 표가 비어 있으면 게임은 지금과 똑같다.
CREATE TABLE IF NOT EXISTS line_voices (
  owner_kind text NOT NULL,
  owner_id text NOT NULL,
  slot text NOT NULL,
  line_text text NOT NULL,
  audio_asset_id text NOT NULL,
  volume integer NOT NULL DEFAULT 100,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_kind, owner_id, slot)
);
