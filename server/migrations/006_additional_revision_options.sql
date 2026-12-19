ALTER TABLE quotations ADD COLUMN IF NOT EXISTS additional_revision_option_ids JSONB NOT NULL DEFAULT '[]'::jsonb;
