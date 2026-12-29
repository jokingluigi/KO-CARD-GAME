-- 공격할 때 하는 말. 칸 하나만 추가한다. 비어 있으면(NULL) 지금처럼 말없이 공격한다.
-- 기존 카드 내용은 다시 쓰지 않는다. (파괴 대사 칸 destroy_line 은 더 쓰지 않지만 지우지 않고 둔다)
ALTER TABLE cards ADD COLUMN IF NOT EXISTS attack_line text;
