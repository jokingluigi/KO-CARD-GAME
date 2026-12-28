-- 공격 무기(화면 연출 전용): 카드에서 직접 고른 무기와 태그의 기본 무기. 추가만 한다.
-- 비어 있으면(NULL) 지금처럼 자동으로 정한다. 기존 카드·태그 내용은 다시 쓰지 않는다.
ALTER TABLE cards ADD COLUMN IF NOT EXISTS attack_weapon text;
ALTER TABLE card_tags ADD COLUMN IF NOT EXISTS attack_weapon text;
ALTER TABLE card_tags ADD COLUMN IF NOT EXISTS weapon_priority integer NOT NULL DEFAULT 0;
