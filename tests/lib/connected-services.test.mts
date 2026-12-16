import assert from 'node:assert/strict';
import test from 'node:test';
import { connectedServiceKey, connectedServiceScopes, connectedServiceUrl } from '../../app/lib/connected-services.ts';

test('a game and OAuth client with the same ID do not alias', () => {
  assert.notEqual(connectedServiceKey({ client_id: '42', service_type: 'game' }), connectedServiceKey({ client_id: '42' }));
});

test('service detail metadata accepts HTTPS and no credentials', () => {
  assert.equal(connectedServiceUrl('https://host.example/path')?.hostname, 'host.example');
  for (const value of ['javascript:alert(1)', '//host.example', '/private', 'http://host.example', 'https://user@host.example']) {
    assert.equal(connectedServiceUrl(value), null);
  }
  assert.deepEqual(connectedServiceScopes('player_id  achievements achievements'), ['player_id', 'achievements']);
});
