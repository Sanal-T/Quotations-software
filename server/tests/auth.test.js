const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { once } = require('node:events');

test('reset only changes the selected employee after successful delivery', async t => {
  const staff = [
    { id: 1, name: 'Ann Lee', email: 'first@example.invalid' },
    { id: 2, name: 'Ann', email: 'second@example.invalid' }
  ];
  let delivery, saved, fail = false;
  process.env.SMTP_USER = 'fixture@example.invalid';
  process.env.SMTP_PASS = 'fixture';
  require.cache[require.resolve('nodemailer')] = { exports: {
    createTransport: () => ({ sendMail: async message => {
      delivery = message;
      if (fail) throw new Error('fixture');
    } })
  } };
  require.cache[require.resolve('../db')] = { exports: {
    all: (_, params, done) => done(null, staff.map(row => ({ ...row }))),
    run(sql, [hash, id, name, email], done) {
      assert.match(sql, /WHERE id = \? AND name = \? AND email = \?/);
      const row = staff.find(u => u.id === id && u.name === name && u.email === email);
      if (row) saved = { hash, id };
      done.call({ changes: row ? 1 : 0 }, null);
    }
  } };
  const app = express();
  app.use(express.json(), require('../routes/auth'));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const post = (route, body) => fetch('http://127.0.0.1:' + server.address().port + '/' + route, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const send = () => post('send-otp', { name: 'ANN' });
  const reset = () => post('reset-password', { name: 'Ann', otp: delivery.subject.slice(0, 6), newPassword: 'fixture-password' });
  assert.equal((await post('send-otp', { name: 'An' })).status, 404);
  fail = true;
  assert.equal((await send()).status, 503);
  assert.equal((await reset()).status, 400);
  fail = false;
  assert.equal((await send()).status, 200);
  assert.equal(delivery.to, staff[1].email);
  staff[1].email = 'changed@example.invalid';
  assert.equal((await reset()).status, 400);
  assert.equal(saved, undefined);
  assert.equal((await send()).status, 200);
  assert.equal((await reset()).status, 200);
  assert.equal(saved.id, 2);
  assert.match(saved.hash, /^scrypt\$/);
  assert.equal((await reset()).status, 400);
});
