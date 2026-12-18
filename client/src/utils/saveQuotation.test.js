import assert from 'node:assert/strict';
import { test } from 'node:test';
import axios from 'axios';
import { saveQuotation } from './saveQuotation.js';

test('forwarding waits for autosave and uses its confirmed revision', async t => {
  let finishAutosave;
  const firstResponse = new Promise(resolve => { finishAutosave = resolve; });
  const sent = [];
  t.mock.method(axios, 'post', async (url, body) => {
    assert.equal(url, '/api/quotes');
    sent.push(body);
    return body.is_autosave ? firstResponse : { data: { row_revision: '12' } };
  });

  const quote = { quote_id: 'Forward-test', row_revision: '10' };
  const autosave = saveQuotation({ ...quote, is_autosave: true });
  const forward = saveQuotation({ ...quote, status: 'Forwarded to Front Office', is_estimator_forward: true });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sent.length, 1);
  finishAutosave({ data: { row_revision: '11' } });
  await autosave;
  await forward;
  assert.deepEqual(sent.map(body => body.row_revision), ['10', '11']);
  assert.equal(sent[1].is_estimator_forward, true);
});
