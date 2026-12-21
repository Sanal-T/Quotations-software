import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { MessageSquare } from 'lucide-react';

function messageId() {
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`;
}

export default function QuotationReviewPanel({ quoteId, openReview }) {
  const [messages, setMessages] = useState([]);
  const [expanded, setExpanded] = useState(Boolean(openReview));
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(null);
  const discussion = useRef(null);
  const endpoint = `/api/quotation-reviews/quotes/${encodeURIComponent(quoteId)}`;

  useEffect(() => { if (openReview) setExpanded(true); }, [openReview]);

  useEffect(() => {
    let active = true;
    let loading = false;
    async function load() {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const { data } = await axios.get(endpoint);
        if (!active) return;
        setMessages(data);
        const unreadIds = data.filter(message => message.is_unread).map(message => message.id);
        if (expanded && unreadIds.length && !document.hidden) {
          try {
            await axios.patch(`${endpoint}/read`, { message_ids: unreadIds });
            if (active) setMessages(previous => previous.map(message => unreadIds.includes(message.id) ? { ...message, is_unread: false } : message));
            window.dispatchEvent(new Event('quotation-review-read'));
          } catch (err) {
            if (active) setError(err.response?.data?.error || 'Could not mark review messages as read.');
          }
        }
      } catch (err) {
        if (active && expanded) setError(err.response?.data?.error || 'Could not load discussion.');
      } finally { loading = false; }
    }
    load();
    const interval = window.setInterval(load, 15000);
    document.addEventListener('visibilitychange', load);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', load);
    };
  }, [endpoint, expanded]);

  useEffect(() => {
    if (expanded && discussion.current) discussion.current.scrollTop = discussion.current.scrollHeight;
  }, [expanded, messages.length]);

  async function reply() {
    const text = body.trim();
    if (!text || busy) return;
    const id = pending.current?.body === text ? pending.current.id : messageId();
    pending.current = { id, body: text };
    setBusy(true);
    setError('');
    try {
      const { data } = await axios.post(endpoint, { message_id: id, kind: 'comment', body: text });
      setMessages(data);
      setBody('');
      pending.current = null;
      window.dispatchEvent(new Event('quotation-review-read'));
    } catch (err) {
      setError(err.response?.data?.error || 'Could not send your reply.');
    } finally { setBusy(false); }
  }

  const revision = messages.find(message => message.state === 'required');
  const unread = messages.filter(message => message.is_unread).length;
  return (
    <section className="no-print mb-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
      <button type="button" onClick={() => setExpanded(value => !value)} aria-expanded={expanded}
        className="flex w-full flex-wrap items-center gap-2 text-left text-sm font-semibold">
        <MessageSquare className="w-4 h-4 text-amber-600" /> Internal quotation review ({messages.length})
        {unread > 0 && <span aria-label={`${unread} unread review messages`} className="min-w-5 h-5 rounded-full bg-blue-600 text-white text-xs font-bold px-1 flex items-center justify-center">{unread}</span>}
        {revision && <span className="rounded bg-amber-100 text-amber-900 px-2 py-1 text-xs">Revision required · {revision.option_label}</span>}
        <span className="ml-auto text-xs text-slate-500">{expanded ? 'Hide' : 'View and reply'}</span>
      </button>
      {expanded && <div className="mt-3 space-y-3">
        {!messages.length && <p className="text-xs text-slate-500">No review comments yet.</p>}
        <div ref={discussion} className="max-h-72 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-700">
          {messages.map(message => <div key={message.id} className="py-2 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <strong>{message.author_name}</strong>
              <span className="text-slate-500">{message.author_system === 'avora' ? 'AVORA' : 'Quotation System'} · {new Date(message.created_at).toLocaleString()}</span>
              {message.kind !== 'comment' && <strong className="text-amber-600">{message.kind === 'resubmitted' ? 'Resubmitted' : `Revision ${message.state === 'required' ? 'required' : message.state === 'submitted' ? 'submitted' : 'approved'}`}</strong>}
              {message.option_label && <span className="text-slate-500">{message.option_label}</span>}
            </div>
            <p className="text-sm whitespace-pre-wrap break-words">{message.body}</p>
          </div>)}
        </div>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {messages.length > 0 && <>
          <textarea aria-label="Reply to review" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent p-2 text-sm" rows={2} maxLength={4000}
            placeholder="Reply to the quotation review…" value={body} onChange={event => setBody(event.target.value)} disabled={busy} />
          <button type="button" disabled={busy || !body.trim()} onClick={reply} className="rounded-lg px-3 py-2 text-xs font-bold bg-amber-500 text-slate-950 disabled:opacity-50">{busy ? 'Sending…' : 'Send reply'}</button>
        </>}
      </div>}
    </section>
  );
}
