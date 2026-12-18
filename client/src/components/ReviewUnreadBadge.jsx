import React from 'react';
import { MessageSquare } from 'lucide-react';

export default function ReviewUnreadBadge({ count, quoteId, onClick }) {
  if (!count) return null;

  return (
    <button type="button" onClick={onClick}
      aria-label={`Quotation ${quoteId}: ${count} unread review ${count === 1 ? 'message' : 'messages'}. Open review.`}
      title={`${count} unread review ${count === 1 ? 'message' : 'messages'}`}
      className="relative inline-flex shrink-0 items-center justify-center rounded-lg p-1.5 text-blue-600 hover:bg-blue-100 dark:text-blue-400 dark:hover:bg-blue-950/50 focus-visible:outline-2 focus-visible:outline-blue-600">
      <MessageSquare className="w-4 h-4" aria-hidden="true" />
      <span className="absolute -right-1.5 -top-1.5 min-w-4 h-4 px-1 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
        {count}
      </span>
    </button>
  );
}
