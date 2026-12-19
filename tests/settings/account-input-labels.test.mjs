import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('account fields keep their visible labels connected to each field', () => {
  const code = readFileSync(new URL('../../app/settings/account/account-content.tsx', import.meta.url), 'utf8');
  for (const id of ['fname', 'lname', 'desk', 'city', 'address', 'work']) {
    assert.match(code, new RegExp('<label htmlFor="' + id + '"[^>]*>[^<]+</label>'));
    assert.match(code, new RegExp('<input id="' + id + '"'));
  }
  assert.match(code, /<CountrySelect\s+ariaLabel=\{lang\?\.country/);
});
