-- ============================================================================
-- Additive Sync Outbox Migration for Quotation Management (quotations_software)
-- Safe to run repeatedly (idempotent). Does NOT alter existing business tables.
-- Supports PostgreSQL 16 (LAN) and Supabase PostgreSQL.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.sync_record_versions (
    source_table TEXT NOT NULL,
    source_pk TEXT NOT NULL,
    current_version BIGINT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (source_table, source_pk)
);

CREATE TABLE IF NOT EXISTS public.sync_outbox_events (
    event_seq BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    event_id UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    source_system TEXT NOT NULL DEFAULT 'quotation_management',
    source_table TEXT NOT NULL,
    source_pk TEXT NOT NULL,
    operation TEXT NOT NULL CHECK (operation IN ('INSERT', 'UPDATE', 'DELETE')),
    record_version BIGINT NOT NULL,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    acked_at TIMESTAMPTZ NULL,
    ack_attempt_count INTEGER NOT NULL DEFAULT 0,
    last_error TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_qm_outbox_unacked
    ON public.sync_outbox_events (event_seq ASC)
    WHERE acked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_qm_outbox_acked_at
    ON public.sync_outbox_events (acked_at)
    WHERE acked_at IS NOT NULL;

-- Atomic per-record monotonic version generator
CREATE OR REPLACE FUNCTION public.fn_sync_next_record_version(p_table TEXT, p_pk TEXT)
RETURNS BIGINT
LANGUAGE plpgsql
AS $$
DECLARE
    v_next BIGINT;
BEGIN
    INSERT INTO public.sync_record_versions (source_table, source_pk, current_version, updated_at)
    VALUES (p_table, p_pk, 1, NOW())
    ON CONFLICT (source_table, source_pk)
    DO UPDATE SET
        current_version = public.sync_record_versions.current_version + 1,
        updated_at = NOW()
    RETURNING current_version INTO v_next;

    RETURN v_next;
END;
$$;

-- Trigger capturing allowlisted columns from public.quotations (never passwords/tokens)
CREATE OR REPLACE FUNCTION public.fn_qm_capture_quotations_outbox()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_pk TEXT;
    v_ver BIGINT;
    v_payload JSONB;
    v_is_deleted BOOLEAN := FALSE;
BEGIN
    IF TG_OP = 'UPDATE' AND (to_jsonb(OLD) - 'updated_at') = (to_jsonb(NEW) - 'updated_at') THEN
        RETURN NULL;
    END IF;

    IF TG_OP = 'DELETE' THEN
        v_pk := OLD.id::TEXT;
        v_is_deleted := TRUE;
        v_payload := jsonb_build_object(
            'id', OLD.id,
            'quote_id', OLD.quote_id,
            'quote_no', OLD.quote_no,
            'quote_version', OLD.quote_version,
            'deleted_at', NOW()
        );
    ELSE
        v_pk := NEW.id::TEXT;
        v_payload := jsonb_build_object(
            'id', NEW.id,
            'quote_id', NEW.quote_id,
            'quote_no', NEW.quote_no,
            'quote_version', NEW.quote_version,
            'project_name', NEW.project_name,
            'client_name', NEW.client_name,
            'contact_number', NEW.contact_number,
            'site_address', NEW.site_address,
            'place', NEW.place,
            'category', NEW.category,
            'category_ref_no', NEW.category_ref_no,
            'designer_name', NEW.designer_name,
            'estimator_name', NEW.estimator_name,
            'quote_date', NEW.quote_date,
            'status', NEW.status,
            'approval_status', NEW.approval_status,
            'approved_at', NEW.approved_at,
            'approved_by', NEW.approved_by,
            'approval_notes', NEW.approval_notes,
            'is_locked', NEW.is_locked,
            'locked_at', NEW.locked_at,
            'locked_by', NEW.locked_by,
            'saved_to_vault', NEW.saved_to_vault,
            'active_option_index', NEW.active_option_index,
            'ms_rate_mode', NEW.ms_rate_mode,
            'subtotal', NEW.subtotal,
            'profit_percent', NEW.profit_percent,
            'profit_amount', NEW.profit_amount,
            'pre_tax_total', NEW.pre_tax_total,
            'tax_percent', NEW.tax_percent,
            'tax_amount', NEW.tax_amount,
            'grand_total', NEW.grand_total,
            'rounded_total', NEW.rounded_total,
            'options', NEW.options,
            'quotation_line_items', NEW.quotation_line_items,
            'products', NEW.products,
            'specification', NEW.specification,
            'work_description', NEW.work_description,
            'created_at', NEW.created_at,
            'updated_at', NEW.updated_at
        );
    END IF;

    v_ver := public.fn_sync_next_record_version(TG_TABLE_NAME, v_pk);

    INSERT INTO public.sync_outbox_events (
        source_system, source_table, source_pk, operation,
        record_version, is_deleted, payload
    ) VALUES (
        'quotation_management', TG_TABLE_NAME, v_pk, TG_OP,
        v_ver, v_is_deleted, v_payload
    );

    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_qm_quotations_outbox ON public.quotations;
CREATE TRIGGER trg_qm_quotations_outbox
    AFTER INSERT OR UPDATE OR DELETE ON public.quotations
    FOR EACH ROW EXECUTE FUNCTION public.fn_qm_capture_quotations_outbox();

-- Retention cleanup function (never deletes un-acked events)
CREATE OR REPLACE FUNCTION public.fn_sync_purge_acked_outbox(p_retention_days INTEGER DEFAULT 14)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_deleted INTEGER;
BEGIN
    DELETE FROM public.sync_outbox_events
    WHERE acked_at IS NOT NULL
      AND acked_at < NOW() - (p_retention_days || ' days')::INTERVAL;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted;
END;
$$;

COMMIT;
