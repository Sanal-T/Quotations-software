const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const { test } = require('node:test');
const ExcelJS = require('exceljs');
const JSZip = require('jszip');
const exportRoutes = require('../routes/export');
const quoteRoutes = require('../routes/quotes');
const db = require('../db');
const { eventVersion } = require('../services/quoteVersions');

test('history entry resolves its own saved version and compares it with the preceding save', async t => {
  const previous = { quote_no: '42-V1', project_name: 'Original' };
  const snapshot = { quote_no: '42-V2', project_name: 'Revised' };
  const queries = t.mock.method(db.pool, 'query', async (sql, args) => {
    if (sql.includes('quotation_activity_logs')) {
      assert.deepEqual(args, ['42', '7']);
      return { rows: [{ details: '{"activity_id":"event-7"}' }] };
    }
    if (sql.includes("v.actor->>'activity_id' = $2")) {
      assert.deepEqual(args, ['42', 'event-7']);
      return { rows: [{ quotation_id: '5', version: '12', snapshot }] };
    }
    assert.deepEqual(args, ['5', '12']);
    return { rows: [{ snapshot: previous }] };
  });
  const res = { json(data) { this.data = data; } };
  await eventVersion({ params: { id: '42', eventId: '7' } }, res, quote => quote);
  assert.equal(res.data.quotation.quote_no, '42-V2');
  assert.ok(res.data.changes.some(change => change.before === 'Original' && change.after === 'Revised'));
  assert.equal(queries.mock.callCount(), 3);
});

test('removing a saved quotation changes only its vault membership', async t => {
  const patch = quoteRoutes.stack.find(layer => layer.route?.path === '/:id/vault').route.stack[0].handle;
  const remove = quoteRoutes.stack.find(layer => layer.route?.path === '/:id' && layer.route.methods.delete).route.stack[0].handle;
  const row = { id: 7, quote_id: 'Fixture', saved_to_vault: 1, approval_status: 'approved', is_locked: 1 };
  t.mock.method(db, 'all', () => {});
  t.mock.method(db, 'get', (sql, args, callback) => {
    if (sql.startsWith('SELECT')) return callback(null, row);
    assert.match(sql, /^UPDATE quotations SET saved_to_vault = \?\s+WHERE id::text = \? AND COALESCE\(saved_to_vault, 0\) <> \?/);
    assert.equal(args[1], '7');
    if (row.saved_to_vault === args[0]) return callback(null, undefined);
    row.saved_to_vault = args[0];
    callback(null, row);
  });
  t.mock.method(db, 'run', () => assert.fail('Removing from Saved Quotes must never delete a row'));
  const req = { baseUrl: '/api/saved-quotes', params: { id: '7' }, staff: { name: 'Staff' } };
  const res = { status(code) { this.code = code; return this; }, json(data) { this.data = data; } };
  await patch({ ...req, body: { saved_to_vault: false } }, res);
  assert.equal(res.data.saved_to_vault, false);
  assert.equal(row.approval_status, 'approved');
  assert.equal(row.is_locked, 1);
  await patch({ ...req, body: { saved_to_vault: false } }, res);
  assert.equal(res.data.saved_to_vault, false);
  await patch({ ...req, body: { saved_to_vault: true } }, res);
  assert.equal(res.data.saved_to_vault, true);
  await remove(req, res);
  assert.equal(res.code, 405);
  assert.equal(row.saved_to_vault, 1);
});

test('only approvers can delete quotations with open revisions and locked quotations remain protected', async t => {
  const remove = quoteRoutes.stack.find(layer => layer.route?.path === '/:id' && layer.route.methods.delete).route.stack[0].handle;
  const row = { id: 70, quote_id: 'DeleteFixture', row_revision: '8', revision_option_id: 'option1', is_locked: 0 };
  t.mock.method(db, 'get', (sql, args, callback) => callback(null, row));
  let deletes = 0;
  t.mock.method(db, 'run', (sql, args, callback) => {
    if (sql.startsWith('DELETE FROM quotations')) {
      assert.deepEqual(args, [row.id, row.row_revision]);
      deletes++;
    }
    callback.call({ changes: 1 }, null);
  });
  async function attempt(staff) {
    const res = { code: 200, status(code) { this.code = code; return this; }, json(data) { this.data = data; } };
    await remove({ baseUrl: '/api/quotes', params: { id: String(row.id) }, staff }, res);
    return res;
  }
  const employee = { id: 1, name: 'Staff', department: 'Cost Managers' };
  const approver = { id: 2, name: 'Reviewer', department: 'Admin' };
  assert.equal((await attempt(employee)).code, 403);
  row.is_locked = 1;
  assert.equal((await attempt(approver)).code, 403);
  assert.equal(deletes, 0);
  row.is_locked = 0;
  const deleted = await attempt(approver);
  assert.equal(deleted.code, 200);
  assert.equal(deleted.data.deletedQuote.revision_option_id, 'option1');
  assert.equal(deletes, 1);
});

test('new options can be deleted during a revision without deleting approved options', async t => {
  const options = ['original', 'copy1', 'copy2'].map(id => ({
    id, title: id, products: [{ id: 'p-' + id, title: id, material_items: [], expenses: [] }]
  }));
  const approved = { id: 71, quote_id: 'CopyFixture', options: JSON.stringify([options[0]]), active_option_index: 0,
    approval_status: 'approved', approved_by: 'Reviewer', status: 'Forwarded to Front Office' };
  let row = { ...approved, options: JSON.stringify(options), active_option_index: 2, approval_status: 'rejected',
    revision_option_id: 'copy1', additional_revision_option_ids: ['copy2'], row_revision: '1' };
  t.mock.method(db.pool, 'query', async sql => ({ rows: [sql.includes('quotation_versions') ? { snapshot: approved } : row] }));
  t.mock.method(db, 'all', () => {});
  t.mock.method(db, 'get', (sql, args, callback) => {
    const keys = sql.slice(sql.indexOf('SET ') + 4, sql.indexOf(', updated_at')).split(', ').map(field => field.split(' = ')[0]);
    const changes = Object.fromEntries(keys.map((key, index) => [key, args[index]]));
    row = { ...row, ...changes, additional_revision_option_ids: JSON.parse(changes.additional_revision_option_ids),
      edit_request: changes.edit_request && JSON.parse(changes.edit_request), row_revision: String(Number(row.row_revision) + 1) };
    callback(null, row);
  });
  const get = quoteRoutes.stack.find(layer => layer.route?.path === '/:id/options/deletable').route.stack[0].handle;
  const remove = quoteRoutes.stack.find(layer => layer.route?.path === '/:id/options/:optionId').route.stack[0].handle;
  async function call(handler, optionId) {
    const res = { code: 200, status(code) { this.code = code; return this; }, json(data) { this.data = data; } };
    await handler({ params: { id: row.quote_id, optionId }, body: { row_revision: row.row_revision }, staff: { id: 1, name: 'Designer', department: 'Designers' } }, res);
    return res;
  }
  assert.deepEqual((await call(get)).data.ids, ['copy1', 'copy2']);
  assert.equal((await call(remove, 'original')).code, 403);
  row.is_locked = 1;
  assert.equal((await call(remove, 'copy1')).code, 403);
  row.is_locked = 0;
  assert.equal((await call(remove, 'copy1')).code, 200);
  assert.equal(row.revision_option_id, 'copy2');
  assert.deepEqual(JSON.parse(row.options), [options[0], options[2]]);
  assert.equal((await call(remove, 'copy2')).code, 200);
  assert.equal(row.revision_option_id, null);
  assert.equal(row.approval_status, 'approved');
  assert.equal(row.approved_by, 'Reviewer');
  assert.deepEqual(JSON.parse(row.options), [options[0]]);
});

test('revision requests limit saves to the selected option until approval', async t => {
  const options = ['first', 'second'].map(id => ({ id, title: id, products: [{ id: 'product-' + id, title: id }] }));
  let row = {
    id: 1, quote_id: 'Scoped', quote_version: 7, quote_no: 'Scoped-V7', row_revision: '1', approval_status: 'approved',
    client_name: 'Original client', options: JSON.stringify(options)
  };
  const route = path => quoteRoutes.stack.find(layer => layer.route?.path === path && layer.route.methods.post).route.stack[0].handle;
  const response = () => ({
    code: 200,
    status(code) { this.code = code; return this; },
    json(data) { this.data = data; }
  });
  const approver = { name: 'Reviewer', department: 'Admin' };
  const designer = { name: 'Designer', department: 'Designers' };
  const estimator = { name: 'Estimator', department: 'Cost Managers' };
  t.mock.method(db.pool, 'query', async () => ({ rows: [row] }));
  t.mock.method(db, 'all', () => {});
  t.mock.method(db, 'get', (sql, args, callback) => {
    if (sql.startsWith('SELECT')) return callback(null, row);
    if (sql.includes('edit_request = ?::jsonb')) {
      row = { ...row, edit_request: JSON.parse(args[0]), row_revision: String(Number(row.row_revision) + 1) };
    } else if (sql.includes("approval_status = 'rejected'")) {
      assert.deepEqual(args, ['second', '[]', 'Change cost', 'Scoped', '4']);
      row = { ...row, edit_request: null, revision_option_id: args[0], approval_status: 'rejected', row_revision: '5' };
    } else {
      assert.match(sql, /revision_option_id = NULL/);
      row = { ...row, revision_option_id: null, approval_status: 'approved', row_revision: '4' };
    }
    return callback(null, row);
  });
  let saves = 0;
  t.mock.method(db, 'run', (sql, args, callback) => {
    const value = field => args[(sql.slice(0, sql.indexOf(field + ' =')).match(/\?/g) || []).length];
    const updated = JSON.parse(value('options'));
    assert.deepEqual(updated[0], options[0]);
    assert.equal(updated[1].products[0].title, 'Revised product');
    assert.equal(value('client_name'), 'Original client');
    assert.equal(value('active_option_index'), 1);
    assert.equal(value('status'), 'Forwarded to Front Office');
    assert.equal(value('quote_version'), 8);
    assert.equal(value('quote_no'), 'Scoped-V8');
    row = { ...row, options: JSON.stringify(updated), quote_version: 8, quote_no: 'Scoped-V8',
      approval_status: 'pending', row_revision: '3' };
    saves++;
    callback.call({ row, changes: 1 }, null);
  });

  const requestRevision = async (body, staff = approver) => {
    const res = response();
    await route('/:id/reject')({ params: { id: 'Scoped' }, staff, body }, res);
    return res;
  };
  const editRequest = async (action, staff = designer, fields = {}) => {
    const res = response();
    await route('/:id/edit-request')({
      params: { id: 'Scoped' }, staff,
      body: { action, row_revision: row.row_revision, option_id: 'second', notes: 'Change cost', ...fields }
    }, res);
    return res;
  };
  const save = async (payload, staff = estimator) => {
    const res = response();
    await route('/')({
      staff,
      body: {
        quote_id: 'Scoped', row_revision: row.row_revision,
        options: structuredClone(options), products: [{ id: 'product-second', title: 'Revised product' }],
        activeOptionIndex: 1, client_name: 'Changed client', ...payload
      }
    }, res);
    return res;
  };
  const approve = async () => {
    const res = response();
    await route('/:id/approve')({ params: { id: 'Scoped' }, staff: approver, body: { row_revision: row.row_revision } }, res);
    return res;
  };

  assert.equal((await save({ is_estimator_forward: true })).code, 409);
  assert.equal((await requestRevision({ row_revision: '1' })).code, 400);
  assert.equal((await editRequest('request', designer, { option_id: 'missing' })).code, 400);
  assert.equal((await requestRevision({ row_revision: '0', option_id: 'second' })).code, 409);
  assert.equal((await requestRevision({ row_revision: '1', option_id: 'second' }, designer)).code, 403);
  assert.equal((await requestRevision({ row_revision: '1', option_id: 'second', notes: 'Change cost' })).code, 409);
  const pending = (await editRequest('request')).data;
  assert.equal(pending.approval_status, 'approved');
  assert.equal(pending.edit_request.option_id, 'second');
  assert.equal((await save({})).code, 409);
  assert.equal((await editRequest('grant')).code, 403);
  assert.equal((await editRequest('request')).code, 409);
  assert.equal((await editRequest('decline', approver)).data.edit_request, null);
  assert.equal((await editRequest('request')).code, 200);
  assert.equal((await editRequest('grant', approver, { row_revision: '2' })).code, 409);
  const granted = (await editRequest('grant', approver)).data;
  assert.equal(granted.revision_option_id, 'second');
  assert.equal(granted.edit_request, null);
  assert.equal((await approve()).code, 409);
  assert.equal((await save({ activeOptionIndex: 0 })).code, 403);
  assert.equal((await save({ activeOptionIndex: 0 }, designer)).code, 403);
  assert.equal((await save({ options: [options[1], options[0]] })).code, 403);
  const mixed = structuredClone(options);
  mixed[0].title = 'Unauthorized change';
  const forwarded = await save({ options: mixed, is_estimator_forward: true, quote_version: 1, quote_no: 'Stale-V1' });
  assert.equal(forwarded.data.revision_option_id, 'second');
  assert.equal(forwarded.data.quote_no, 'Scoped-V8');
  assert.equal((await save({ activeOptionIndex: 0 })).code, 403);
  assert.equal((await approve()).data.revision_option_id, null);
  assert.equal((await save({})).code, 409);
  assert.equal(saves, 1);
});

test('another option can be granted editing while a revision is still open', async t => {
  const options = ['first', 'second', 'third'].map(id => ({
    id, title: id, products: [{ id: 'product-' + id, title: id }]
  }));
  let row = {
    id: 1, quote_id: 'Queued', row_revision: '1', approval_status: 'pending',
    revision_option_id: 'first', active_option_index: 0, options: JSON.stringify(options)
  };
  t.mock.method(db.pool, 'query', async () => ({ rows: [row] }));
  t.mock.method(db, 'all', () => {});
  t.mock.method(db, 'get', (sql, args, callback) => {
    if (sql.startsWith('SELECT')) return callback(null, row);
    if (sql.includes('edit_request = ?::jsonb')) {
      row = { ...row, edit_request: JSON.parse(args[0]) };
    } else if (sql.includes("approval_status = 'approved'")) {
      row = { ...row, approval_status: 'approved', revision_option_id: null, additional_revision_option_ids: [] };
    } else if (sql.includes("approval_status = 'rejected'")) {
      row = { ...row, approval_status: 'rejected', revision_option_id: args[0], additional_revision_option_ids: JSON.parse(args[1]), edit_request: null };
    } else {
      throw new Error('Unexpected update');
    }
    row.row_revision = String(Number(row.row_revision) + 1);
    return callback(null, row);
  });
  const estimator = { name: 'Estimator', department: 'Cost Managers' };
  const approver = { name: 'Approver', department: 'Admin' };
  async function call(path, staff, fields) {
    const response = { code: 200, status(code) { this.code = code; return this; }, json(data) { this.data = data; } };
    const route = quoteRoutes.stack.find(layer => layer.route?.path === path && layer.route.methods.post).route.stack[0].handle;
    await route({ params: { id: row.quote_id }, staff, body: { row_revision: row.row_revision, ...fields } }, response);
    return response;
  }

  assert.equal((await call('/:id/edit-request', estimator, { action: 'request', option_id: 'first' })).code, 409);
  const queued = await call('/:id/edit-request', estimator, { action: 'request', option_id: 'second', notes: 'Change Option 2' });
  assert.equal(queued.code, 200);
  assert.equal(queued.data.revision_option_id, 'first');
  assert.equal(queued.data.approval_status, 'pending');
  assert.equal(queued.data.edit_request.option_id, 'second');
  assert.equal((await call('/:id/reject', approver, { option_id: 'second' })).code, 409);
  assert.equal((await call('/:id/edit-request', estimator, { action: 'grant' })).code, 403);
  const granted = await call('/:id/edit-request', approver, { action: 'grant' });
  assert.equal(granted.code, 200);
  assert.equal(granted.data.revision_option_id, 'first');
  assert.deepEqual(granted.data.additional_revision_option_ids, ['second']);
  assert.equal(granted.data.edit_request, null);
  assert.equal((await call('/:id/edit-request', estimator, { action: 'request', option_id: 'second' })).code, 409);
  assert.equal((await call('/:id/approve', approver, {})).code, 409);
  const editedOptions = structuredClone(options);
  editedOptions[0].title = 'First revised';
  editedOptions[1].title = 'Second revised';
  editedOptions[2].title = 'Unauthorized edit';
  t.mock.method(db, 'run', (sql, args, callback) => {
    const value = field => args[(sql.slice(0, sql.indexOf(field + ' =')).match(/\?/g) || []).length];
    const updated = JSON.parse(value('options'));
    assert.equal(updated[0].title, 'First revised');
    assert.equal(updated[1].title, 'Second revised');
    assert.deepEqual(updated[2], options[2]);
    row = { ...row, options: JSON.stringify(updated), approval_status: 'pending', row_revision: '4' };
    callback.call({ row, changes: 1 }, null);
  });
  assert.equal((await call('/', estimator, { quote_id: 'Queued', options: editedOptions, products: options[2].products, activeOptionIndex: 2 })).code, 403);
  const forwarded = await call('/', estimator, { quote_id: 'Queued', options: editedOptions, products: options[1].products, activeOptionIndex: 1, is_estimator_forward: true });
  assert.equal(forwarded.code, 200);
  const approved = await call('/:id/approve', approver, {});
  assert.equal(approved.code, 200);
  assert.equal(approved.data.revision_option_id, null);
  assert.deepEqual(approved.data.additional_revision_option_ids, []);
});

test('approver edit requests grant immediately and employee requests still need approval', async t => {
  const options = ['first', 'second', 'third'].map(id => ({ id, title: id, products: [{ id: 'product-' + id, title: id }] }));
  let row = {
    id: 1, quote_id: 'AutomaticEdit', row_revision: '1', approval_status: 'approved',
    revision_option_id: null, additional_revision_option_ids: [], options: JSON.stringify(options)
  };
  t.mock.method(db.pool, 'query', async () => ({ rows: [row] }));
  t.mock.method(db, 'all', () => {});
  t.mock.method(db, 'get', (sql, args, callback) => {
    if (sql.includes("approval_status = 'rejected'")) {
      row = {
        ...row, approval_status: 'rejected', revision_option_id: args[0],
        additional_revision_option_ids: JSON.parse(args[1]),
        edit_request: sql.includes('edit_request = NULL') ? null : row.edit_request
      };
    } else {
      row = { ...row, edit_request: JSON.parse(args[0]) };
    }
    row.row_revision = String(Number(row.row_revision) + 1);
    return callback(null, row);
  });
  const employee = { name: 'Estimator', department: 'Cost Managers' };
  const approver = { name: 'Approver', department: 'Admin' };
  const handler = quoteRoutes.stack.find(layer => layer.route?.path === '/:id/edit-request').route.stack[0].handle;
  async function request(staff, action, optionId) {
    const response = { code: 200, status(code) { this.code = code; return this; }, json(data) { this.data = data; } };
    await handler({ params: { id: row.quote_id }, staff, body: { action, option_id: optionId, row_revision: row.row_revision } }, response);
    return response;
  }

  const first = await request(approver, 'request', 'first');
  assert.equal(first.code, 200);
  assert.equal(first.data.revision_option_id, 'first');
  assert.equal(first.data.approval_status, 'rejected');
  assert.equal(first.data.edit_request, null);

  const pending = await request(employee, 'request', 'second');
  assert.equal(pending.data.edit_request.option_id, 'second');
  assert.deepEqual(pending.data.additional_revision_option_ids, []);
  assert.equal((await request(employee, 'grant')).code, 403);

  const third = await request(approver, 'request', 'third');
  assert.equal(third.code, 200);
  assert.deepEqual(third.data.additional_revision_option_ids, ['third']);
  assert.equal(third.data.edit_request.option_id, 'second');
  const granted = await request(approver, 'grant');
  assert.deepEqual(granted.data.additional_revision_option_ids, ['third', 'second']);
  assert.equal(granted.data.edit_request, null);
  assert.deepEqual(JSON.parse(row.options), options);
});

test('approved quotation allows adding multiple options scoped as revisions without altering existing options', async t => {
  const existingOpt = { id: 'opt_1', title: 'Option 1', products: [{ id: 'p1', title: 'Approved Board' }] };
  let row = {
    id: 2, quote_id: 'AddOpt', quote_version: 2, quote_no: 'AddOpt-V2', row_revision: '10',
    approval_status: 'approved', is_locked: 0, revision_option_id: null, additional_revision_option_ids: [],
    client_name: 'Client A', options: JSON.stringify([existingOpt])
  };
  const route = path => quoteRoutes.stack.find(layer => layer.route?.path === path && layer.route.methods.post).route.stack[0].handle;
  const response = () => ({
    code: 200,
    status(code) { this.code = code; return this; },
    json(data) { this.data = data; }
  });
  const staff = { name: 'Neethu', department: 'Front Office' };
  const approver = { name: 'Reviewer', department: 'Admin' };

  t.mock.method(db.pool, 'query', async () => ({ rows: [row] }));
  t.mock.method(db, 'all', () => {});
  t.mock.method(db, 'get', (sql, args, callback) => {
    if (sql.startsWith('SELECT')) return callback(null, row);
    if (sql.includes('SET options = ?')) {
      const updatedOpts = JSON.parse(args[0]);
      assert.deepEqual(updatedOpts[0], existingOpt);
      assert.equal(args[3], 'rejected');
      row = {
        ...row,
        options: args[0],
        active_option_index: args[1],
        revision_option_id: args[2],
        additional_revision_option_ids: JSON.parse(args[8]),
        approval_status: 'rejected',
        row_revision: String(Number(row.row_revision) + 1)
      };
      return callback(null, row);
    }
    row = { ...row, revision_option_id: null, additional_revision_option_ids: [], approval_status: 'approved', row_revision: String(Number(row.row_revision) + 1) };
    return callback(null, row);
  });
  t.mock.method(db, 'run', (sql, args, callback) => {
    const value = field => args[(sql.slice(0, sql.indexOf(field + ' =')).match(/\?/g) || []).length];
    const updated = JSON.parse(value('options'));
    assert.equal(updated[0].products[0].title, 'Approved Board');
    row = { ...row, options: JSON.stringify(updated), approval_status: 'pending', row_revision: String(Number(row.row_revision) + 1) };
    callback.call({ row, changes: 1 }, null);
  });

  const addOption = async (body) => {
    const res = response();
    await route('/:id/options')({ params: { id: 'AddOpt' }, staff, body }, res);
    return res;
  };

  assert.equal((await addOption({ option: { title: 'Option 2' } })).code, 409);
  assert.equal((await addOption({ option: { title: 'Option 2' }, row_revision: '9' })).code, 409);

  const added2 = await addOption({
    option: { id: 'opt_1', title: 'Option 2', products: [{ id: 'p2', title: 'New Option Board' }] },
    row_revision: '10'
  });
  assert.equal(added2.code, 200);
  assert.equal(added2.data.options.length, 2);
  assert.notEqual(added2.data.options[1].id, 'opt_1');
  assert.equal(added2.data.revision_option_id, added2.data.options[1].id);
  assert.deepEqual(added2.data.additional_revision_option_ids, []);
  assert.equal(added2.data.approval_status, 'rejected');

  // Adding Option 3 and Option 4 while Option 2 revision is open keeps Option 1 read-only and adds new IDs to additional_revision_option_ids
  const added3 = await addOption({
    option: { title: 'Option 3', products: [{ id: 'p3', title: 'Third Option Board' }] },
    row_revision: row.row_revision
  });
  assert.equal(added3.code, 200);
  assert.equal(added3.data.options.length, 3);
  assert.equal(added3.data.revision_option_id, added2.data.options[1].id);
  assert.deepEqual(added3.data.additional_revision_option_ids, [added3.data.options[2].id]);

  const added4 = await addOption({
    option: { title: 'Option 4', products: [{ id: 'p4', title: 'Fourth Option Board' }] },
    row_revision: row.row_revision
  });
  assert.equal(added4.code, 200);
  assert.equal(added4.data.options.length, 4);
  assert.equal(added4.data.revision_option_id, added2.data.options[1].id);
  assert.deepEqual(added4.data.additional_revision_option_ids, [added3.data.options[2].id, added4.data.options[3].id]);

  // Existing approved option (0) cannot be saved, while new options (1..3) can be saved and forwarded
  const saveRes0 = response();
  await route('/')({ staff, body: { quote_id: 'AddOpt', row_revision: row.row_revision, options: JSON.parse(row.options), activeOptionIndex: 0 } }, saveRes0);
  assert.equal(saveRes0.code, 403);

  const saveRes3 = response();
  await route('/')({
    staff,
    body: {
      quote_id: 'AddOpt', row_revision: row.row_revision, options: JSON.parse(row.options),
      products: [{ id: 'p4', title: 'Fourth Option Board Updated' }], activeOptionIndex: 3, is_estimator_forward: true
    }
  }, saveRes3);
  assert.equal(saveRes3.code, 200);
  assert.equal(saveRes3.data.approval_status, 'pending');
  assert.equal(saveRes3.data.options[3].products[0].title, 'Fourth Option Board Updated');

  const approveRes = response();
  await route('/:id/approve')({ params: { id: 'AddOpt' }, staff: approver, body: { row_revision: row.row_revision } }, approveRes);
  assert.equal(approveRes.code, 200);
  assert.equal(approveRes.data.revision_option_id, null);
  assert.deepEqual(approveRes.data.additional_revision_option_ids, []);
  assert.equal(approveRes.data.approval_status, 'approved');
});

test('version comparison follows products by id and shows labour and the quoted total once', () => {
  const { compare } = require('../services/quoteVersions');
  const product = qty => ({
    id: 'p',
    title: 'Panel',
    pre_tax_total: qty * 200,
    main_signage_total: qty * 200,
    grand_total: qty * 200,
    rounded_total: qty * 200,
    rate: qty * 200,
    expenses: { production_labour: { qty, rate: 200, amount: qty * 200 } }
  });
  const other = { id: 'q', title: 'Panel', expenses: {} };
  const snapshot = (products, total) => ({ rounded_total: total, options: JSON.stringify([{
    id: 'a', products, rounded_total: total, grand_total: total,
    quotation_line_items: [{ id: 'p', title: 'Panel', amount: total, rate: total, rounded_total: total }]
  }]) });
  const changes = compare(snapshot([product(1), other], 200), snapshot([other, product(2)], 400));
  assert.deepEqual(changes, [
    { field: 'Option 1 › Panel › production labour', before: 'Qty 1', after: 'Qty 2' },
    { field: 'Option 1 › Quoted total', before: 200, after: 400, kind: 'total' }
  ]);
});

test('version comparison lists changed, removed and added materials before the total', () => {
  const { compare } = require('../services/quoteVersions');
  const snapshot = (material_items, rounded_total) => ({
    products: [{ id: 'p', title: 'Sign', material_items }], rounded_total
  });
  const strip = { id: 'strip', name: 'LED strip', sqft: 2, rate: 50, total: 100 };
  const before = snapshot([strip, { id: 'old', name: 'Old PSU', sqft: 1, rate: 200, total: 200 }], 300);
  const after = snapshot([
    { ...strip, sqft: 3, total: 150 },
    { id: 'new', name: 'New PSU', sqft: 1, rate: 300, total: 300 }
  ], 450);
  assert.deepEqual(compare(before, after), [
    { field: 'Sign › LED strip', before: 'Qty 2', after: 'Qty 3' },
    { field: 'Sign › Old PSU', before: 'Qty 1 · Rate 200 · Amount 200', after: undefined, kind: 'removed' },
    { field: 'Sign › New PSU', before: undefined, after: 'Qty 1 · Rate 300 · Amount 300', kind: 'added' },
    { field: 'Quotation › Quoted total', before: 300, after: 450, kind: 'total' }
  ]);
});

async function generateDocument(format, data) {
  const route = exportRoutes.stack.find(layer => layer.route?.path === '/' + format);
  const handler = route.route.stack.at(-1).handle;
  const response = new PassThrough();
  const chunks = [];
  response.on('data', chunk => chunks.push(chunk));
  response.setHeader = () => {};
  response.send = buffer => response.end(buffer);
  response.status = code => {
    throw new Error('Export failed with HTTP ' + code);
  };
  await handler({ body: data }, response);
  return Buffer.concat(chunks);
}

test('estimate downloads include LED strip layers alongside the material name', async () => {
  const item = { name: 'LED Strip White', layer_count: 3, unit: 'MTR', sqft: 10, rate: 56, total: 560 };
  const data = { documentFormat: 'estimate', products: [{ title: 'Sign', material_items: [item] }] };
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await generateDocument('excel', data));
  const name = workbook.worksheets[0].getCell('B15');
  assert.equal(name.value, 'LED Strip White\n(3 layers)');
  assert.equal(name.alignment.wrapText, true);
  const zip = await JSZip.loadAsync(await generateDocument('docx', data));
  const xml = await zip.file('word/document.xml').async('string');
  assert.ok(/LED Strip White<\/w:t><\/w:r><\/w:p><w:p>.*?\(3 layers\)/.test(xml));
});

test('Excel and Word use each option’s own subtotal and tax settings', async () => {
  const { recalculateQuoteTotals } = await import('../../client/src/utils/productUtils.js');
  const products = [116543, 129672].map((subtotal, index) => ({
    id: 'product-' + index,
    title: 'Signage',
    profit_percent: 0,
    material_items: [{ total: subtotal - 2400 }],
    expenses: [{ name: 'Transportation', amount: 2400 }]
  }));
  const options = products.map((product, index) => ({
    title: 'Option ' + (index + 1),
    products: [product],
    include_tax: true,
    gst_percent: index === 0 ? 18 : 5,
    custom_rounded_total: 116543,
    custom_amount_override: false,
    custom_adjustments: index === 0 ? [] : [{ amount: 100, type: 'subtract' }]
  }));
  const quote = recalculateQuoteTotals({
    quote_id: 'Option-Test',
    documentFormat: 'quotation',
    optionsViewMode: 'combined',
    products: [products[0]],
    options
  });
  assert.deepEqual(quote.options.map(option => option.grand_total), [137521, 136056]);

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await generateDocument('excel', quote));
  const taxLabels = ['ADD 18% GST', 'ADD 5% GST'];
  const labelColumn = workbook.worksheets[0].getColumn(1).values;
  taxLabels.forEach(label => assert.ok(labelColumn.includes(label)));
  const excelTotals = [];
  workbook.worksheets[0].eachRow(row => {
    if (row.getCell(1).value === 'TOTAL AMOUNT (INCLUDING TAX)') {
      excelTotals.push(row.getCell(6).text.replace(/[^0-9.]/g, ''));
    }
  });
  assert.deepEqual(excelTotals, ['137521.00', '136056.00']);

  const zip = await JSZip.loadAsync(await generateDocument('docx', quote));
  const xml = await zip.file('word/document.xml').async('string');
  const document = xml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  taxLabels.forEach(label => assert.ok(document.includes(label)));
  const wordTotals = [...document.matchAll(/TOTAL AMOUNT \(INCLUDING TAX\)\s*₹([\d,]+\.\d{2})/g)]
    .map(match => match[1].replaceAll(',', ''));
  assert.deepEqual(wordTotals, excelTotals);
});

test('quotation visual proofs include design and night images only for the displayed options', async () => {
  const { recalculateQuoteTotals } = await import('../../client/src/utils/productUtils.js');
  const { getQuotationProofs } = await import('../../client/src/utils/quotationProofs.js');
  const { PNG } = require('pngjs');
  const image = 'data:image/png;base64,' + PNG.sync.write(new PNG({ width: 4, height: 4 })).toString('base64');
  const products = [
    { id: 'first', title: 'First Sign', images: { signage: image } },
    { id: 'second', title: 'Second Sign', images: { signage: image, day_view: image, night_view: image } }
  ].map(product => ({ ...product, category: 'Signage (BS)', profit_percent: 0, material_items: [{ total: 100 }] }));
  const quote = recalculateQuoteTotals({
    quote_id: 'ProofTest', documentFormat: 'quotation', optionsViewMode: 'combined',
    products: [products[0]], options: products.map((product, i) => ({ title: 'Option ' + (i + 1), products: [product] }))
  });
  const single = { ...quote, ...quote.options[1], optionsViewMode: 'single', activeOptionIndex: 1 };
  assert.equal(getQuotationProofs(quote, true).length, 3);
  assert.deepEqual(getQuotationProofs(single).map(proof => proof.title.split(' — ')[1]), ['Design Proof', 'Night View']);
  for (const data of [quote, single]) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await generateDocument('excel', data));
    const worksheet = workbook.worksheets[0];
    const cells = JSON.stringify(worksheet.getSheetValues());
    const zip = await JSZip.loadAsync(await generateDocument('docx', data));
    const xml = await zip.file('word/document.xml').async('string');
    for (const output of [cells, xml]) {
      assert.match(output, /Second Sign — Design Proof/i);
      assert.match(output, /Second Sign — Night View/i);
      assert.doesNotMatch(output, /Day View/i);
      if (data === single) assert.doesNotMatch(output, /First Sign — Design Proof/i);
      else assert.match(output, /First Sign — Design Proof/i);
    }
    assert.ok(worksheet.getImages().length >= (data === single ? 2 : 3));
  }
});

test('quotation display choices affect preview, Excel and Word without editing approved prices', async t => {
  const { recalculateQuoteTotals, getClientQuotationPricing } = await import('../../client/src/utils/productUtils.js');
  const quote = recalculateQuoteTotals({
    quote_id: 'Display', approval_status: 'approved', is_locked: true,
    products: [{
      id: 'sample', title: 'Signage', specification: 'Brushed finish on stainless steel letters with concealed mounting', show_specification: false,
      profit_percent: 0, material_items: [{ total: 100 }], include_frame: true,
      frame_margin_percent: 0, frame_items: [{ name: 'Square Pipe', description: '16 Gauge', unit: 'NOS', rate: 200, qty: 1 }]
    }]
  });
  const quotationDisplay = { msRateMode: 'combined', showSpecs: true };
  const preview = getClientQuotationPricing(quote, undefined, quotationDisplay);
  assert.deepEqual(preview.lines.map(line => line.amount), [300]);
  assert.equal(preview.total, 354);
  const original = getClientQuotationPricing(quote);
  assert.deepEqual(original.lines.map(line => line.amount), [100, 200]);
  assert.equal(original.lines[0].show_specification, false);
  const split = getClientQuotationPricing({ ...quote, ms_rate_mode: 'combined' }, undefined, { msRateMode: 'separate' });
  assert.deepEqual(split.lines.map(line => line.amount), [100, 200]);

  const row = {
    ...quote, id: 1, row_revision: '5', products: JSON.stringify(quote.products),
    options: JSON.stringify(quote.options)
  };
  t.mock.method(db.pool, 'query', async () => ({ rows: [row] }));
  async function download(format) {
    const route = exportRoutes.stack.find(layer => layer.route?.path === '/' + format);
    const req = { body: { quote_id: row.quote_id, row_revision: '5', quotationDisplay, optionsViewMode: 'single', activeOptionIndex: 0 } };
    let approved = false;
    await route.route.stack[0].handle(req, {}, () => { approved = true; });
    assert.equal(approved, true);
    return generateDocument(format, req.body);
  }
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await download('excel'));
  const description = workbook.worksheets[0].getColumn(2).values.findIndex(cell => cell?.richText?.some(run => run.text.includes('Brushed finish')));
  assert.ok(description > 0 && workbook.worksheets[0].getRow(description).height > 38);
  const zip = await JSZip.loadAsync(await download('docx'));
  const xml = await zip.file('word/document.xml').async('string');
  for (const text of [JSON.stringify(workbook.worksheets[0].getSheetValues()), xml]) {
    assert.match(text, /Brushed finish/i);
    assert.match(text, /Square Pipe.*16 Gauge/i);
    assert.doesNotMatch(text, /MS WORK/i);
  }
  quotationDisplay.msRateMode = 'separate';
  const separateWorkbook = new ExcelJS.Workbook();
  await separateWorkbook.xlsx.load(await download('excel'));
  const separateWord = await JSZip.loadAsync(await download('docx'));
  for (const text of [JSON.stringify(separateWorkbook.worksheets[0].getSheetValues()), await separateWord.file('word/document.xml').async('string')]) {
    assert.match(text, /MS Work/i);
    assert.match(text, /Square Pipe.*16 Gauge/i);
  }
  quotationDisplay.showSpecs = false;
  const hidden = await JSZip.loadAsync(await download('docx'));
  assert.doesNotMatch(await hidden.file('word/document.xml').async('string'), /Brushed finish|Square Pipe/i);
});

test('official export takes its content from the approved database revision', async t => {
  const product = { id: 'original', title: 'Approved scope', profit_percent: 0, material_items: [{ total: 100 }] };
  const row = {
    id: 1,
    quote_id: 'Fixture',
    client_name: 'Approved client',
    row_revision: '12',
    approval_status: 'approved',
    grand_total: 118,
    rounded_total: 100,
    products: JSON.stringify([product]),
    options: JSON.stringify([{ products: [product], rounded_total: 100, grand_total: 118 }])
  };
  t.mock.method(db.pool, 'query', async () => ({ rows: [row] }));
  const route = exportRoutes.stack.find(layer => layer.route?.path === '/excel');
  const gate = route.route.stack[0].handle;
  const req = { body: { quote_id: 'Fixture', row_revision: '12', client_name: 'Other client', grand_total: 9000 } };
  let errorStatus;
  let released = false;
  const res = { status(code) { errorStatus = code; return this; }, json() {} };
  await gate(req, res, () => { released = true; });
  assert.equal(errorStatus, undefined);
  assert.equal(released, true);
  assert.equal(req.body.client_name, 'Approved client');
  assert.equal(req.body.grand_total, 118);

  row.grand_total = 9000;
  await gate(req, res, () => { released = true; });
  assert.equal(errorStatus, undefined);
  assert.equal(req.body.grand_total, 118);

  const approve = quoteRoutes.stack.find(layer => layer.route?.path === '/:id/approve').route.stack[0].handle;
  const otherRevision = { body: { row_revision: '11' }, params: { id: 'Fixture' }, staff: { department: 'Admin' } };
  await approve(otherRevision, res);
  assert.equal(errorStatus, 409);
});

test('quotation save recalculates duplicate charges before writing totals', async t => {
  const product = { id: 'p', title: 'Signage', profit_percent: 0, material_items: [{ total: 100 }] };
  const line = { id: 'p', title: 'Signage', amount: 100 };
  const req = { body: { quote_id: 'Fixture', grand_total: 236, products: [product], quotation_line_items: [line, { ...line }] } };
  let recordedTotal;
  t.mock.method(db, 'get', (sql, args, callback) => callback(null, { id: 1, row_revision: '1', approval_status: 'pending' }));
  t.mock.method(db, 'run', (sql, args, callback) => {
    const prefix = sql.slice(0, sql.indexOf('grand_total = ?'));
    recordedTotal = args[(prefix.match(/\?/g) || []).length];
    callback.call({ changes: 0 }, null);
  });
  const save = quoteRoutes.stack.find(layer => layer.route?.path === '/' && layer.route.methods.post).route.stack[0].handle;
  await save(req, { status() { return this; }, json() {} });
  assert.equal(recordedTotal, 118);
});


test('round-off eligibility comes from quotation creation and survives saves', async t => {
  const product = { id: 'p', title: 'Signage', profit_percent: 0, material_items: [{ total: 100 }] };
  const save = quoteRoutes.stack.find(layer => layer.route?.path === '/' && layer.route.methods.post).route.stack[0].handle;
  let existingRow;
  let savedOptions;
  t.mock.method(db, 'get', (sql, args, callback) => callback(null, existingRow));
  t.mock.method(db, 'run', (sql, args, callback) => {
    const options = args.filter(value => typeof value === 'string' && value.startsWith('[') && value.includes('"round_client_total"'))
      .map(value => JSON.parse(value)).find(value => value[0]?.products);
    if (options) savedOptions = options;
    callback.call({ changes: 0 }, null);
  });
  t.mock.method(db, 'all', (sql, args, callback) => callback(null, []));
  const response = { status() { return this; }, json() {} };
  const submit = roundClientTotal => save({
    body: { quote_id: 'Fixture', products: [product], round_client_total: roundClientTotal }
  }, response);

  existingRow = { id: 1, approval_status: 'rejected', options: '[]' };
  await submit(true);
  assert.equal(savedOptions[0].round_client_total, false);

  existingRow.options = JSON.stringify([{ round_client_total: true }]);
  await submit(false);
  assert.equal(savedOptions[0].round_client_total, true);

  existingRow = undefined;
  savedOptions = undefined;
  await submit(false);
  assert.equal(savedOptions[0].round_client_total, true);
});


test('filing an approved quotation updates only vault membership and rejects stale revisions', async t => {
  const approved = { id: 11, quote_id: 'Approved', row_revision: '10', approval_status: 'approved', grand_total: 118 };
  const save = quoteRoutes.stack.find(layer => layer.route?.path === '/' && layer.route.methods.post).route.stack[0].handle;
  let writes = 0;
  t.mock.method(db, 'get', (sql, args, callback) => {
    if (sql.startsWith('SELECT')) return callback(null, approved);
    assert.match(sql, /SET saved_to_vault = 1\s+WHERE id = \? AND xmin::text = \?/);
    assert.deepEqual(args, [11, '10']);
    writes++;
    callback(null, { ...approved, saved_to_vault: 1, row_revision: '11' });
  });
  t.mock.method(db, 'all', (sql, args, callback) => callback(null, []));
  t.mock.method(db, 'run', () => {});
  const req = { staff: { name: 'Test' }, body: { ...approved, vault_only: true, grand_total: 999 } };
  const res = { status(code) { this.code = code; return this; }, json(data) { this.data = data; } };
  await save(req, res);
  assert.equal(res.data.saved_to_vault, true);
  assert.equal(res.data.grand_total, 118);
  req.body.row_revision = '9';
  await save(req, res);
  assert.equal(res.code, 409);
  assert.equal(writes, 1);
});
