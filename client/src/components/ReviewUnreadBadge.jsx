import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, X } from 'lucide-react';
import QuotationReviewPanel from './QuotationReviewPanel';

function ReviewDialog({ quoteId, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    dialog.current.showModal();
  }, []);

  return (
    <dialog ref={dialog} onClose={onClose} aria-label={`Quotation ${quoteId} review`}
      className="m-auto w-[min(36rem,92vw)] max-h-[85dvh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 text-slate-900 shadow-2xl backdrop:bg-black/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      <header className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Quotation #{quoteId}</h2>
        <button type="button" aria-label="Close review" onClick={() => dialog.current.close()}
          className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="w-5 h-5" /></button>
      </header>
      <QuotationReviewPanel quoteId={quoteId} openReview />
    </dialog>
  );
}

export default function ReviewUnreadBadge({ summary, quoteId }) {
  const [open, setOpen] = useState(false);
  const unread = summary?.unread || 0;
  const total = summary?.total || 0;
  const revision = summary?.revision_required;
  const label = revision ? 'Revision required' : total ? `${total} review messages` : 'Review comments';
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        aria-label={`Quotation ${quoteId}: ${label}, ${unread} unread. Open comments.`}
        title={`${label}${unread ? ` (${unread} unread)` : ''}`}
        className={`relative inline-flex shrink-0 items-center justify-center rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-amber-600 ${revision || unread ? 'text-red-600 dark:text-red-400' : total ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`}>
        <MessageSquare className="w-4 h-4" aria-hidden="true" />
        {unread > 0 && <span className="absolute -right-1 -top-1 min-w-4 h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">{unread}</span>}
      </button>
      {open && <ReviewDialog quoteId={quoteId} onClose={() => setOpen(false)} />}
    </>
  );
}
