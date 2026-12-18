BEGIN;

SELECT pg_advisory_xact_lock(hashtext('quotation_reviews_schema_v1'));

CREATE TABLE IF NOT EXISTS quotation_review_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quote_id TEXT NOT NULL,
    avora_quote_id UUID,
    author_system TEXT NOT NULL CHECK (author_system IN ('avora', 'quotation')),
    author_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('comment', 'revision', 'resubmitted')),
    body TEXT NOT NULL,
    option_id TEXT,
    option_label TEXT,
    state TEXT CHECK (state IN ('required', 'submitted', 'approved')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS quotation_review_messages_quote_idx
    ON quotation_review_messages (quote_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS quotation_review_one_required_idx
    ON quotation_review_messages (quote_id) WHERE kind = 'revision' AND state = 'required';

CREATE TABLE IF NOT EXISTS quotation_review_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id UUID NOT NULL REFERENCES quotation_review_messages(id) ON DELETE CASCADE,
    recipient_system TEXT NOT NULL CHECK (recipient_system IN ('avora', 'quotation')),
    recipient_id TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE (message_id, recipient_system, recipient_id)
);

CREATE INDEX IF NOT EXISTS quotation_review_notifications_recipient_idx
    ON quotation_review_notifications (recipient_system, recipient_id, is_read);

CREATE OR REPLACE FUNCTION quotation_review_workflow_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    request quotation_review_messages%ROWTYPE;
    event_id UUID;
    actor JSONB;
BEGIN
    IF NEW.approval_status = 'approved' AND OLD.approval_status IS DISTINCT FROM NEW.approval_status THEN
        UPDATE quotation_review_messages SET state = 'approved'
        WHERE quote_id = NEW.quote_id AND kind = 'revision' AND state IN ('required', 'submitted');
    ELSIF NEW.approval_status = 'pending' AND NEW.quote_version > COALESCE(OLD.quote_version, 0) THEN
        UPDATE quotation_review_messages SET state = 'submitted'
        WHERE quote_id = NEW.quote_id AND kind = 'revision' AND state = 'required'
          AND option_id = NEW.revision_option_id
        RETURNING * INTO request;
        IF FOUND THEN
            actor := NULLIF(current_setting('app.quote_actor', true), '')::JSONB;
            INSERT INTO quotation_review_messages
                (quote_id, avora_quote_id, author_system, author_id, author_name, kind, body, option_id, option_label)
            VALUES (NEW.quote_id, request.avora_quote_id, 'quotation', COALESCE(actor->>'id', 'system'),
                COALESCE(actor->>'name', 'Quotation System'), 'resubmitted',
                'Revised quotation submitted for review.', request.option_id, request.option_label)
            RETURNING id INTO event_id;
            INSERT INTO quotation_review_notifications (message_id, recipient_system, recipient_id)
            SELECT DISTINCT event_id, 'avora', author_id FROM quotation_review_messages
            WHERE quote_id = NEW.quote_id AND author_system = 'avora'
            ON CONFLICT DO NOTHING;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'quotations'::regclass AND tgname = 'quotation_review_workflow_trigger') THEN
        CREATE TRIGGER quotation_review_workflow_trigger
        AFTER UPDATE OF approval_status, quote_version ON quotations
        FOR EACH ROW WHEN (OLD.approval_status IS DISTINCT FROM NEW.approval_status OR OLD.quote_version IS DISTINCT FROM NEW.quote_version)
        EXECUTE FUNCTION quotation_review_workflow_changed();
    END IF;
END; $$;

COMMIT;
