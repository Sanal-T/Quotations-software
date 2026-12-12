import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';

// During a rolling update an older API may still return full quotations.
const summaryFields = ['id', 'quote_id', 'quote_number', 'category', 'category_ref_no', 'client_name',
  'project_name', 'place', 'quote_date', 'designer_name', 'rounded_total', 'grand_total', 'status',
  'approval_status', 'is_locked', 'locked_by', 'saved_to_vault', 'created_at', 'updated_at', 'row_revision'];

export function useQuoteList(endpoint) {
  const [quotes, setQuotes] = useState([]);
  const [loading, setLoading] = useState(true);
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
  return { quotes, setQuotes, loading, refresh };
}
