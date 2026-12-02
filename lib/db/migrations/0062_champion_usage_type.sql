-- Existing champions remain standard. No ownership/content rows are rewritten.
ALTER TABLE champions ADD COLUMN IF NOT EXISTS usage_type text NOT NULL DEFAULT 'STANDARD'
  CHECK (usage_type IN ('STANDARD', 'QUEST_ONLY', 'NPC_ONLY'));
