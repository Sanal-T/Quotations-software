import React, { useState } from 'react';
import axios from 'axios';
import { Clock, Edit3 } from 'lucide-react';
import { useDialog } from '../context/DialogContext';
import { canApproveQuote } from '../utils/authUtils';
import { revisionOptionIndex, isRevisionOptionReadOnly } from '../utils/optionRevision';

export default function EstimateRevisionBar({ quoteData, currentUser, onWorkflowUpdate, updateQuoteData, saveBeforeApproval, compact = false }) {
  const { prompt, alert, confirm } = useDialog();
  const [busy, setBusy] = useState(false);
  const index = quoteData.activeOptionIndex ?? 0;
  const option = quoteData.options?.[index];
  const revision = revisionOptionIndex(quoteData);
  const pending = quoteData.edit_request;
  const requestedIndex = quoteData.options?.findIndex(item => String(item.id) === pending?.option_id);
  const canDecide = canApproveQuote(currentUser) && onWorkflowUpdate;
  const showApprovalBanner = Boolean(pending && canDecide);
  const canRequest = quoteData.approval_status === 'approved' || isRevisionOptionReadOnly(quoteData);
  const requestPending = Boolean(pending && (!canDecide || pending.option_id === String(option?.id)));

  async function submit(action) {
    let notes;
    if (action === 'request') {
      notes = await prompt({
        title: `Request editing of Option ${index + 1}?`,
        message: canDecide
          ? 'Editing permission will be granted immediately. The quotation must be forwarded for reapproval before client exports resume.'
          : 'An approver must grant permission before this option can be edited.',
        placeholder: 'Reason for requesting editing',
        confirmText: canDecide ? 'Enable editing' : 'Send request'
      });
      if (notes == null) return;
    } else {
      const granted = action === 'grant';
      const confirmed = await confirm({
        title: granted ? 'Grant editing permission?' : 'Decline edit request?',
        message: granted
          ? `Option ${requestedIndex + 1} will become editable. The quotation must be forwarded for reapproval before client exports resume.`
          : 'The requested option will remain read-only.',
        confirmText: granted ? 'Grant permission' : 'Decline request'
      });
      if (!confirmed) return;
    }
    setBusy(true);
    try {
      const rowRevision = quoteData.approval_status !== 'approved' && saveBeforeApproval
        ? await saveBeforeApproval()
        : quoteData.row_revision;
      const { data } = await axios.post(`/api/quotes/${encodeURIComponent(quoteData.quote_id)}/edit-request`, {
        action,
        row_revision: rowRevision,
        option_id: action === 'request' ? String(option.id) : undefined,
        notes
      });
      onWorkflowUpdate(data);
      updateQuoteData({ activeOptionIndex: action === 'grant' ? requestedIndex : index });
    } catch (error) {
      await alert({ title: 'Unable to process edit request', message: error.response?.data?.error || error.message });
    } finally {
      setBusy(false);
    }
  }

  if (compact) {
    if (!canRequest || (showApprovalBanner && requestPending) || option?.id == null || !onWorkflowUpdate) return null;
    return (
      <button
        type="button"
        disabled={busy || requestPending || Boolean(quoteData.is_locked)}
        onClick={() => submit('request')}
        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 enabled:hover:from-amber-400 enabled:hover:to-orange-400 text-slate-950 text-xs font-black shadow-md shadow-amber-500/20 transition-all enabled:hover:scale-[1.02] enabled:active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
        title={requestPending ? `Editing requested for Option ${requestedIndex + 1}. Awaiting approver permission.` : `Request editing of Option ${index + 1}`}
      >
        {requestPending ? <Clock className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
        <span>{requestPending ? 'Edit request pending' : busy ? 'Sending request…' : 'Request for editing'}</span>
      </button>
    );
  }

  if (!showApprovalBanner && !isRevisionOptionReadOnly(quoteData)) return null;

  const buttonClass = 'rounded-lg bg-amber-500 px-3 py-2 text-slate-950 font-bold disabled:opacity-50';
  return (
    <div className="sticky top-16 z-30 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-950 shadow-sm no-print">
      {!showApprovalBanner ? <>
        <span>This option is read-only. Option {revision + 1} is open for editing.</span>
        <button type="button" className={buttonClass} onClick={() => updateQuoteData({ activeOptionIndex: revision })}>
          Edit option {revision + 1}
        </button>
      </> : <>
        <div role="status">
          <span>Editing requested for Option {requestedIndex + 1} by {pending.requested_by}. Awaiting approver permission.</span>
          <p className="mt-1 font-normal">{pending.notes}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="rounded-lg border border-amber-300 px-3 py-2 disabled:opacity-50" disabled={busy} onClick={() => submit('decline')}>
            Decline
          </button>
          <button type="button" className={buttonClass} disabled={busy || Boolean(quoteData.is_locked)} onClick={() => submit('grant')}>
            Grant editing permission
          </button>
        </div>
      </>}
    </div>
  );
}
