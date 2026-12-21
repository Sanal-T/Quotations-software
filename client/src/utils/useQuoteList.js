import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';

// During a rolling update an older API may still return full quotations.
const summaryFields = ['id', 'quote_id', 'quote_number', 'category', 'category_ref_no', 'client_name',
  'project_name', 'place', 'quote_date', 'designer_name', 'rounded_total', 'grand_total', 'status',
  'approval_status', 'revision_option_id', 'edit_request', 'is_locked', 'locked_by', 'saved_to_vault', 'created_at', 'updated_at', 'row_revision'];

export function useQuoteList(endpoint) {
  const [quotes, setQuotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reviewSummaries, setReviewSummaries] = useState(new Map());
  const pending = useRef(null);
  const lastFetch = useRef(0);
  const pollDelay = useRef(2500);
  const refresh = useCallback(async () => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    try {
      const { data } = await axios.get(`/api/${endpoint}?view=summary`, { signal: controller.signal });
      const legacy = data.length > 0 && 'quote_data' in data[0];
      pollDelay.current = legacy ? 60000 : 2500;
      const rows = endpoint === 'saved-quotes' ? data.filter(row => row.saved_to_vault) : data;
      const fresh = legacy ? rows.map(row => Object.fromEntries(summaryFields.map(key => [key, row[key]]))) : rows;
      setQuotes(prev => prev.length === fresh.length && fresh.every((row, i) =>
        row.id === prev[i].id && row.row_revision && row.row_revision === prev[i].row_revision) ? prev : fresh);
    } catch (error) {
      if (!controller.signal.aborted) console.error('Failed to load quotation list:', error);
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        lastFetch.current = Date.now();
        setLoading(false);
      }
    }
  }, [endpoint]);

  useEffect(() => {
    refresh();
    const poll = () => {
      if (!document.hidden && Date.now() - lastFetch.current >= pollDelay.current) refresh();
    };
    const onVisible = () => { if (!document.hidden) refresh(); };
    const timer = setInterval(poll, 2500);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      pending.current?.abort();
      pending.current = null;
    };
  }, [refresh]);

  useEffect(() => {
    let active = true;
    let pendingRequest = false;
    const loadCounts = async () => {
      if (document.hidden || pendingRequest) return;
      pendingRequest = true;
      try {
        let data;
        try {
          ({ data } = await axios.get('/api/quotation-reviews/notifications/quote-summary'));
        } catch (error) {
          if (error.response?.status !== 404) throw error;
          const legacy = await axios.get('/api/quotation-reviews/notifications/unread-counts');
          data = legacy.data.map(row => ({ quote_id: row.quote_id, total: row.count, unread: row.count }));
        }
        if (active) setReviewSummaries(new Map(data.map(row => [String(row.quote_id), row])));
      } catch {
        // Existing quotations stay available while review notifications reconnect.
      } finally { pendingRequest = false; }
    };
    loadCounts();
    const timer = window.setInterval(loadCounts, 15000);
    window.addEventListener('focus', loadCounts);
    window.addEventListener('quotation-review-read', loadCounts);
    document.addEventListener('visibilitychange', loadCounts);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', loadCounts);
      window.removeEventListener('quotation-review-read', loadCounts);
      document.removeEventListener('visibilitychange', loadCounts);
    };
  }, []);
  return { quotes, setQuotes, loading, refresh, reviewSummaries };
}
