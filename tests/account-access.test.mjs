import assert from 'node:assert/strict';
import test from 'node:test';
import { accountEmailAllowed } from '../lib/server/account-access-policy.ts';

test('Vercel requires explicit membership even when the allowlist is missing', () => {
  const original = process.env;
  try {
    process.env = { ...original, VERCEL: '1' };
    delete process.env.ALLOWED_ACCOUNT_EMAILS;
    assert.equal(accountEmailAllowed('owner@example.test'), false);
    process.env.ALLOWED_ACCOUNT_EMAILS = ' , ; ';
    assert.equal(accountEmailAllowed('owner@example.test'), false);
    process.env.ALLOWED_ACCOUNT_EMAILS = 'Owner@example.test,second@example.test';
    assert.equal(accountEmailAllowed('owner@example.test'), true);
    assert.equal(accountEmailAllowed('third@example.test'), false);
    process.env.ALLOWED_ACCOUNT_EMAILS += ',third@example.test,fourth@example.test';
    assert.equal(accountEmailAllowed('owner@example.test'), false);
    delete process.env.VERCEL;
    delete process.env.ALLOWED_ACCOUNT_EMAILS;
    assert.equal(accountEmailAllowed('owner@example.test'), true);
  } finally {
    process.env = original;
  }
});
