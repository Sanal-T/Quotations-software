import React, { useEffect, useState } from 'react';
import axios from 'axios';

const time = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'medium'
});

function label(v) {
  const action = v.actor?.autosave ? 'Autosave' : v.operation;
  const amount = v.total == null ? '' : ` · Option ${Number(v.option_index || 0) + 1} · ₹${Number(v.total).toLocaleString('en-IN')}`;
  return `V${v.version} · ${time.format(new Date(v.saved_at))} · ${v.actor?.name || 'Unknown'} · ${action}${amount}`;
}

export default function QuotationVersions({ quoteId }) {
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [changes, setChanges] = useState([]);
  const [message, setMessage] = useState('');
  const url = '/api/quotes/' + encodeURIComponent(quoteId) + '/versions';

  useEffect(() => {
    if (!open) {
      setFrom('');
      setTo('');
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
      setMessage(data.length ? '' : 'No changes in the compared fields.');
    }).catch(() => {
      if (!controller.signal.aborted) setMessage('Comparison unavailable. Reselect versions to retry.');
    });
    return () => controller.abort();
  }, [open, url, from, to]);

  return <details className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-xs"
    onToggle={e => setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer font-bold">Compare saved versions</summary>
    <p className="my-2">Times in IST. Totals reflect the active option at each save. Unknown means no account was recorded.</p>
    {versions.length > 0 && [['From', from, setFrom], ['To', to, setTo]].map(([name, value, select]) =>
      <label key={name} className="block my-2 font-semibold">{name}
        <select className="block w-full rounded border p-2 bg-white dark:bg-slate-900" value={value}
          onChange={e => select(e.target.value)}>
          {versions.map(v => <option key={v.version} value={v.version}>{label(v)}</option>)}
        </select>
      </label>)}
    {message ? <p role="status">{message}</p> :
      <div className="max-h-80 overflow-auto">
        <table className="w-full table-fixed text-left break-words">
          <thead><tr><th className="w-1/2">Changed field</th><th>Before</th><th>After</th></tr></thead>
          <tbody>{changes.map(({field, before, after}, i) =>
            <tr key={i} className="border-t border-slate-200 dark:border-slate-700">
              <td className="py-2 pr-2">{field}</td>
              <td>{String(before ?? '—')}</td><td className="font-bold">{String(after ?? '—')}</td>
            </tr>)}</tbody>
        </table>
      </div>}
  </details>;
}
