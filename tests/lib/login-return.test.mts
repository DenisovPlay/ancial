import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loginHref, loginReturnPath } from '../../app/lib/login-return.ts';

test('login returns to the exact local screen including query and hash', () => {
  for (const path of ['/creators', '/creators/pulse/upload?mode=album#files', '/creators/oauth/edit?id=a%2Bb&foo=other', '/apps/library/']) {
    assert.equal(loginReturnPath(new URL(loginHref(path), 'https://zypo.cc').search), path);
  }
  assert.equal(loginReturnPath(''), '/');
});

test('login only accepts internal destinations, excluding authentication screens', () => {
  for (const path of ['https://elsewhere.invalid', '//elsewhere.invalid', '/\\elsewhere.invalid', '/.//elsewhere.invalid', '/login?x=1', '/signup/', 'javascript:void(0)']) {
    assert.equal(loginReturnPath(new URL(loginHref(path), 'https://zypo.cc').search), '/', path);
  }
});
