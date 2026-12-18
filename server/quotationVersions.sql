-- Run once per database. Keep history independent of the sync queue's retention.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE quotations IN SHARE ROW EXCLUSIVE MODE;
CREATE TABLE IF NOT EXISTS quotation_versions (
  quotation_id bigint NOT NULL,
  version bigint NOT NULL,
  saved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor jsonb,
  operation text NOT NULL,
  snapshot jsonb NOT NULL,
  PRIMARY KEY (quotation_id, version)
);

DO $$
BEGIN
  IF to_regclass('sync_outbox_events') IS NOT NULL THEN
    INSERT INTO quotation_versions (quotation_id, version, saved_at, operation, snapshot)
    SELECT source_pk::bigint, record_version, created_at, operation, payload::jsonb
    FROM sync_outbox_events e
    WHERE source_table = 'quotations' AND source_system = 'quotation_management'
      AND NOT EXISTS (SELECT 1 FROM quotation_versions v WHERE v.quotation_id = e.source_pk::bigint)
    ON CONFLICT DO NOTHING;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION capture_quotation_version() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  qid bigint := COALESCE(NEW.id, OLD.id);
  last_version bigint;
  last_snapshot jsonb;
  save_actor jsonb := NULLIF(current_setting('app.quote_actor', true), '')::jsonb;
  saved_snapshot jsonb := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF save_actor->>'autosave' = 'true' THEN
      RETURN NULL;
    END IF;
    -- Compare with the last deliberate save so edits already autosaved are still captured.
    SELECT snapshot INTO last_snapshot
    FROM quotation_versions
    WHERE quotation_id = qid AND operation <> 'DELETE'
      AND actor->>'autosave' IS DISTINCT FROM 'true'
    ORDER BY version DESC LIMIT 1;
    IF saved_snapshot - 'updated_at' = last_snapshot - 'updated_at' THEN
      RETURN NULL;
    END IF;
  END IF;

  SELECT max(version) INTO last_version FROM quotation_versions WHERE quotation_id = qid;
  IF last_version IS NULL AND TG_OP <> 'INSERT' THEN
    INSERT INTO quotation_versions (quotation_id, version, operation, snapshot)
      VALUES (qid, 0, 'BASELINE', to_jsonb(OLD));
  END IF;
  INSERT INTO quotation_versions (quotation_id, version, actor, operation, snapshot)
    VALUES (qid, COALESCE(last_version, 0) + 1, save_actor, TG_OP, saved_snapshot);
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER quotation_version_history
AFTER INSERT OR UPDATE OR DELETE ON quotations
FOR EACH ROW EXECUTE FUNCTION capture_quotation_version();
COMMIT;
