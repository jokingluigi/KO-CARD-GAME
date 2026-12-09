-- 관리자 전장 설정 전용 저장소. 기본 효과를 자동 삽입하거나 삭제된 효과를 복원하지 않는다.
CREATE TABLE IF NOT EXISTS battlefield_settings (
 id text PRIMARY KEY DEFAULT 'global',
 revision integer NOT NULL DEFAULT 0,
 rules jsonb NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE battlefield_settings ENABLE ROW LEVEL SECURITY;
