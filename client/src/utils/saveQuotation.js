import axios from 'axios';

const saves = new Map();

export function saveQuotation(quote) {
  const previous = saves.get(quote.quote_id);
  const state = previous || { pending: Promise.resolve(), revisions: new Map() };
  saves.set(quote.quote_id, state);
  const next = state.pending.catch(() => {}).then(async () => {
    const revision = state.revisions.get(quote.row_revision) ?? quote.row_revision;
    const response = await axios.post('/api/quotes', { ...quote, row_revision: revision });
    if (response.data.row_revision) {
      for (const key of state.revisions.keys()) {
        if (state.revisions.get(key) === revision) state.revisions.set(key, response.data.row_revision);
      }
      state.revisions.set(quote.row_revision, response.data.row_revision);
    }
    return response;
  });
  state.pending = next;
  return next;
}
