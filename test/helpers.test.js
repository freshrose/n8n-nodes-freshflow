'use strict';

// run after `npm run build`: node --test test/
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

const { normalizeBaseUrl, filled, ids, date, eventLabel } = require('../dist/nodes/Freshflow/GenericFunctions');
const { expectedSignature, isValidSignature } = require('../dist/nodes/FreshflowTrigger/FreshflowTrigger.node');

test('normalizeBaseUrl keeps scheme, host and path, drops the trailing slash', () => {
  assert.equal(normalizeBaseUrl('app.calendee.cz'), 'https://app.calendee.cz');
  assert.equal(normalizeBaseUrl(' https://app.calendee.cz/ '), 'https://app.calendee.cz');
  assert.equal(normalizeBaseUrl('https://ff.example.com/release/'), 'https://ff.example.com/release');
  assert.equal(normalizeBaseUrl('http://localhost:8088'), 'http://localhost:8088');
});

test('normalizeBaseUrl refuses what is not an http(s) address', () => {
  for (const bad of ['', 'ftp://app.calendee.cz', 'https://user:pw@app.calendee.cz', 'not a url', 'javascript:alert(1)']) {
    assert.equal(normalizeBaseUrl(bad), null, bad);
  }
});

test('filled drops empty values and empty lists', () => {
  assert.deepEqual(filled({ a: 1, b: '', c: null, d: undefined, e: [], f: 0, g: [1] }), { a: 1, f: 0, g: [1] });
});

test('ids parses comma lists and arrays', () => {
  assert.deepEqual(ids('12, 15;x 3'), [12, 15, 3]);
  assert.deepEqual(ids([4, '5']), [4, 5]);
  assert.equal(ids(''), undefined);
});

test('date cuts a dateTime to the day', () => {
  assert.equal(date('2026-12-01T10:00:00.000+01:00'), '2026-12-01');
  assert.equal(date(''), undefined);
});

test('eventLabel', () => {
  assert.equal(eventLabel('businessCase.won'), 'Business Case won');
});

test('signature matches FreshFlow: sha256= HMAC(event + id + body)', () => {
  const body = '{"event":"contact.created","id":"evt_1","data":{"uid":1}}';
  const reference = 'sha256=' + crypto.createHmac('sha256', 's3cret').update('contact.createdevt_1' + body).digest('hex');
  assert.equal(expectedSignature('s3cret', 'contact.created', 'evt_1', Buffer.from(body)), reference);
  assert.equal(isValidSignature('s3cret', 'contact.created', 'evt_1', Buffer.from(body), reference), true);
  assert.equal(isValidSignature('other', 'contact.created', 'evt_1', Buffer.from(body), reference), false);
  assert.equal(isValidSignature('s3cret', 'contact.created', 'evt_1', Buffer.from(body + ' '), reference), false);
  assert.equal(isValidSignature('s3cret', 'contact.created', 'evt_1', Buffer.from(body), undefined), false);
});

test('isFresh accepts recent deliveries only', () => {
  const { isFresh, MAX_AGE_MS } = require('../dist/nodes/FreshflowTrigger/FreshflowTrigger.node');
  const now = Date.parse('2026-11-30T20:00:00+01:00');
  assert.equal(isFresh('2026-11-30T19:59:00+01:00', now), true);
  assert.equal(isFresh(new Date(now - MAX_AGE_MS - 1000).toISOString(), now), false);
  assert.equal(isFresh('2026-11-30T21:00:00+01:00', now), false);
  assert.equal(isFresh(undefined, now), false);
  assert.equal(isFresh('nonsense', now), false);
});
