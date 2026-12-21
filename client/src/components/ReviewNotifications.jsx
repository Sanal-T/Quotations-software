import React, { useEffect, useState, useRef } from 'react';
import axios from 'axios';
import { Bell, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function ReviewNotifications({ currentUser, onLoadQuote }) {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [opening, setOpening] = useState(false);
  const wrapper = useRef(null);
  const seen = useRef(new Set());
  const [notice, setNotice] = useState(null);
  const navigate = useNavigate();
  const endpoint = '/api/quotation-reviews/notifications';

  useEffect(() => {
    let active = true;
    let loading = false;
    async function load() {
      if (document.hidden || loading) return;
      loading = true;
      try {
        const { data } = await axios.get(endpoint);
        if (active) {
          const incoming = data.filter(item => !item.is_read && !seen.current.has(item.id));
          if (incoming.length) setNotice(incoming[0]);
          else setNotice(previous => previous && data.some(item => item.id === previous.id && !item.is_read) ? previous : null);
          data.forEach(item => seen.current.add(item.id));
          setItems(data);
          setError('');
        }
      } catch (err) {
        if (active && open) setError(err.response?.data?.error || 'Could not load notifications.');
      } finally { loading = false; }
    }
    load();
    const interval = window.setInterval(load, 15000);
    window.addEventListener('quotation-review-read', load);
    window.addEventListener('focus', load);
    document.addEventListener('visibilitychange', load);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('quotation-review-read', load);
      window.removeEventListener('focus', load);
      document.removeEventListener('visibilitychange', load);
    };
  }, [currentUser.id, open]);

  useEffect(() => {
    if (!open) return;
    const outside = event => { if (!wrapper.current?.contains(event.target)) setOpen(false); };
    const escape = event => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);

  async function markRead(id) {
    try {
      await axios.patch(`${endpoint}/${id}`);
      setItems(previous => previous.map(item => id === 'all' || item.id === id ? { ...item, is_read: true } : item));
      window.dispatchEvent(new Event('quotation-review-read'));
    } catch (err) { setError(err.response?.data?.error || 'Could not mark notification as read.'); }
  }

  async function openQuote(item) {
    if (opening) return;
    setOpening(true);
    try {
      if (await onLoadQuote(item.quote_id) === false) return;
      const step = currentUser.department === 'Designers' ? 1 : item.kind === 'revision' || currentUser.department === 'Cost Managers' ? 2 : 3;
      navigate(`/quote/step${step}?id=${encodeURIComponent(item.quote_id)}&review=1`);
      setOpen(false);
      await markRead(item.id);
    } finally { setOpening(false); }
  }

  const unread = items.filter(item => !item.is_read).length;
  return (
    <div ref={wrapper} className="relative shrink-0">
      <button type="button" aria-label={`Quotation review notifications (${unread} unread)`} aria-expanded={open}
        onClick={() => setOpen(value => !value)} className="relative p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
        <Bell className="w-5 h-5" />
        {unread > 0 && <span className="absolute -top-1 -right-1 min-w-4 h-4 text-[10px] bg-red-600 text-white rounded-full grid place-items-center px-1">{unread}</span>}
      </button>
      {notice && !open && <div role="status" className="fixed bottom-5 right-5 z-[100] w-[min(23rem,calc(100vw-2.5rem))] rounded-xl border border-amber-500/40 bg-white p-4 text-slate-900 shadow-xl dark:bg-slate-900 dark:text-slate-100">
        <div className="flex items-start justify-between gap-2">
          <strong className="text-sm text-amber-700 dark:text-amber-400">{notice.kind === 'revision' ? 'Revision required' : 'New quotation review'} · #{notice.quote_number}</strong>
          <button type="button" aria-label="Dismiss notification" className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => setNotice(null)}><X className="w-4 h-4" /></button>
        </div>
        <p className="mt-1 text-xs font-semibold">{notice.author_name} · {notice.project_name}</p>
        <p className="mt-2 line-clamp-3 break-words text-sm">{notice.body}</p>
        <button type="button" onClick={() => { setNotice(null); setOpen(true); }} className="mt-3 rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white">View notifications ({unread})</button>
      </div>}
      {open && <div className="absolute right-0 top-full z-50 w-[min(21rem,85vw)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl">
        <div className="flex items-center justify-between p-3 border-b border-slate-200 dark:border-slate-700">
          <strong className="text-sm">Quotation reviews</strong>
          {unread > 0 && <button type="button" className="text-xs text-amber-700 dark:text-amber-400" onClick={() => markRead('all')}>Mark all read</button>}
        </div>
        {error && <p role="alert" className="p-3 text-xs text-red-600">{error}</p>}
        <div className="max-h-80 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-700">
          {!items.length && <p className="p-3 text-xs text-slate-500">No review notifications.</p>}
          {items.map(item => <button key={item.id} type="button" disabled={opening} onClick={() => openQuote(item)}
            className={`w-full p-3 text-left text-xs ${item.is_read ? '' : 'bg-amber-50 dark:bg-amber-950/30'}`}>
            <strong className="block">{item.kind === 'revision' ? 'Revision required' : item.kind === 'resubmitted' ? 'Quotation resubmitted' : 'New comment'} · {item.quote_number}</strong>
            <span className="block text-slate-500">{item.project_name} · {item.author_name}</span>
            <p className="line-clamp-2 mt-1 break-words">{item.body}</p>
            <time className="text-slate-500 text-[10px]">{new Date(item.created_at).toLocaleString()}</time>
          </button>)}
        </div>
      </div>}
    </div>
  );
}
