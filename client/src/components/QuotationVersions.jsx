import React, { useEffect, useState } from 'react';
import axios from 'axios';
import ClientQuotationDocument from './ClientQuotationDocument';
import SavedEstimateBoq from './SavedEstimateBoq';

const time = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'medium'
});
const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2
});

function label(v) {
  const amount = v.total == null ? '' : ` · Option ${Number(v.option_index || 0) + 1} · ₹${Number(v.total).toLocaleString('en-IN')}`;
  return `${v.quote_no || 'Draft'} · Save #${v.version} · ${time.format(new Date(v.saved_at))} · ${v.actor?.name || 'Unknown'}${amount}`;
}

export default function QuotationVersions({ quoteId }) {
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [changes, setChanges] = useState([]);
  const [message, setMessage] = useState('');
  const [previewVersion, setPreviewVersion] = useState(null);
  const url = '/api/quotes/' + encodeURIComponent(quoteId) + '/versions';

  useEffect(() => {
    if (!open) {
      setFrom('');
      setTo('');
      setPreviewVersion(null);
      return;
    }
    const controller = new AbortController();
    setMessage('Loading versions…');
    setVersions([]);
    setFrom('');
    setTo('');
    axios.get(url, { signal: controller.signal }).then(({ data }) => {
      if (!Array.isArray(data)) throw new Error();
      setVersions(data);
      setMessage(data.length < 2 ? 'Two saved versions are needed to compare.' : '');
      setFrom(data[1]?.version || '');
      setTo(data[0]?.version || '');
    }).catch(() => {
      if (!controller.signal.aborted) setMessage('Unable to load versions. Reopen to retry.');
    });
    return () => controller.abort();
  }, [open, url]);

  useEffect(() => {
    if (!open || !from || !to) return;
    const controller = new AbortController();
    setMessage('Comparing…');
    axios.get(url, { params: { from, to }, signal: controller.signal }).then(({ data }) => {
      if (!Array.isArray(data)) throw new Error();
      setChanges(data);
      setMessage(data.length ? '' : 'No changes to the quotation details.');
    }).catch(() => {
      if (!controller.signal.aborted) setMessage('Comparison unavailable. Reselect versions to retry.');
    });
    return () => controller.abort();
  }, [open, url, from, to]);

  return <details className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-xs"
    onToggle={e => setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer font-bold">Compare saved versions</summary>
    <p className="my-2">Every submission for approval saves a version. Open a saved version to review its BOQ and client quotation. Times in IST.</p>
    {versions.length > 0 && [['From', from, setFrom], ['To', to, setTo]].map(([name, value, select]) =>
      <label key={name} className="block my-2 font-semibold">{name}
        <select className="block w-full rounded border p-2 bg-white dark:bg-slate-900" value={value}
          onChange={e => select(e.target.value)}>
          {versions.map(v => <option key={v.version} value={v.version}>{label(v)}</option>)}
        </select>
      </label>)}
    {versions.length > 0 && <div className="my-2 flex flex-wrap gap-3">
      {[['From', from], ['To', to]].map(([name, version]) =>
        <button type="button" key={name} disabled={!version}
          className="rounded border px-2 py-1 font-bold disabled:opacity-50"
          onClick={() => setPreviewVersion(version)}>
          View {name} version
        </button>)}
      {previewVersion && <button type="button" onClick={() => setPreviewVersion(null)} className="underline">
        Close preview
      </button>}
    </div>}
    {previewVersion && <SavedVersionPreview key={previewVersion} url={`${url}/${previewVersion}`} />}
    {message ? <p role="status">{message}</p> : <VersionChanges changes={changes} />}
  </details>;
}

function VersionChanges({ changes }) {
  return <div className="max-h-80 overflow-auto">
    <table className="w-full table-fixed text-left break-words">
      <thead><tr><th className="w-1/2">Change</th><th>Before</th><th>After</th></tr></thead>
      <tbody>{changes.map(({ field, before, after, kind }, i) => {
        const total = kind === 'total';
        const delta = total && before != null && after != null ? Number(after) - Number(before) : null;
        const display = value => value == null ? '—' : total ? currency.format(Number(value)) : String(value);
        return <tr key={i} className={`border-t border-slate-200 dark:border-slate-700 ${total ? 'bg-slate-50 font-bold dark:bg-slate-900' : ''}`}>
          <td className="py-2 pr-2">
            {kind === 'added' && <span className="mr-1 font-bold text-emerald-700 dark:text-emerald-400">Added</span>}
            {kind === 'removed' && <span className="mr-1 font-bold text-rose-700 dark:text-rose-400">Removed</span>}
            {field}
          </td>
          <td>{display(before)}</td>
          <td className="font-bold">
            {display(after)}
            {delta != null && Number.isFinite(delta) && <span className="block font-normal">
              {delta > 0 ? '+' : ''}{currency.format(delta)}
            </span>}
          </td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

function useSavedQuotation(url) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    axios.get(url, { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setResult(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [url]);
  return { result, error };
}

function SavedVersionPreview({ url }) {
  const { result, error } = useSavedQuotation(url);
  if (error) return <p role="status">Unable to load the saved quotation.</p>;
  if (!result) return <p role="status">Loading saved quotation…</p>;
  return <div className="my-3 space-y-2 rounded-lg border p-3">
    <p><strong>{result.quotation.quote_no || 'Draft'}</strong> · {time.format(new Date(result.saved_at))} IST</p>
    <SavedQuotationDetails quotation={result.quotation} />
  </div>;
}

function SavedQuotationDetails({ quotation }) {
  return <div className="space-y-3">
    <SavedEstimateBoq quotation={quotation} />
    <details>
      <summary className="cursor-pointer font-semibold">Client quotation</summary>
      <div className="overflow-x-auto"><ClientQuotationDocument quoteData={quotation} /></div>
    </details>
  </div>;
}

export function QuotationEventVersion({ quoteId, eventId }) {
  const { result, error } = useSavedQuotation(`/api/quotes/${encodeURIComponent(quoteId)}/history/${eventId}`);
  const [showDocument, setShowDocument] = useState(false);

  if (error) return <p role="status">Unable to load the saved quotation. Reopen this entry to retry.</p>;
  if (!result) return <p role="status">Loading saved quotation…</p>;
  const { quotation, saved_at, legacy, changes } = result;
  if (!quotation) return <p role="status">No saved quotation could be linked to this event.</p>;

  return <div className="space-y-3">
    <p>
      <strong>{quotation.quote_no || `Quotation #${quotation.quote_id}`}</strong>
      {' · '}{time.format(new Date(saved_at))} IST
      {legacy && ' · Matched to the recorded event time'}
    </p>
    <button type="button" aria-expanded={showDocument} onClick={() => setShowDocument(!showDocument)}
      className="font-bold text-amber-700 underline dark:text-amber-300">
      {showDocument ? 'Hide saved estimate' : 'View saved estimate'}
    </button>
    {showDocument && <SavedQuotationDetails quotation={quotation} />}
    {changes?.length ? <div>
      <h4 className="mb-2 font-bold">Changes since the previous save</h4>
      <VersionChanges changes={changes} />
    </div> : <p>
      {changes ? 'No quotation details changed since the previous save.' : 'This is the first available save.'}
    </p>}
  </div>;
}
