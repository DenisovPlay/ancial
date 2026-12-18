# ZYNT Game SDK v1

Copy `zynt-v1.js` into your game's static assets, or load the pinned
`https://zypo.cc/sdk/zynt-v1.js` after the SDK is deployed. Initialize one
client per game document **before the window load event**. Include it
even if your game is also playable directly: it does nothing outside a
verified ZYNT frame.

```html
<script defer src="./zynt-v1.js"></script>
<script defer src="./game.js"></script>
```

```js
const connect = document.querySelector('#connect-zynt'); // Initially hidden.
const zynt = ZYNT.createClient({
  onConnected: () => { connect.hidden = false; },
  onDisconnected: () => { connect.hidden = true; },
});

connect.addEventListener('click', async () => {
  connect.disabled = true; // One permission prompt per visit.
  try {
    const { scopes } = await zynt.requestAccess(['achievements']);
    if (!scopes.includes('achievements')) return; // Local play remains available.
    const { achievements } = await zynt.listAchievements();
    // Sync only earned game keys which appear in these approved definitions.
    for (const item of achievements) {
      if (!item.earned_at && myLocalAwards.has(item.key)) await zynt.earnAchievement(item.key);
    }
  } catch {
    // Refused, revoked, unavailable, or disconnected. Continue without ZYNT.
  }
});
```

| Method | Result |
| --- | --- |
| `client.connected` | Boolean; indicates transport, not consent or login. |
| `waitForConnection(timeoutMs = 9000)` | Resolves when connected, rejects `unavailable` outside the bridge or at the deadline. Optional: never block local play. |
| `requestAccess(scopes)` | `{ scopes }`. Supported scopes are `player_id`, `player_login`, `achievements`. Request all needed scopes together at a user action; the host includes `player_id`. |
| `getIdentity()` | `{ player_id }` after consent. This per-game pseudonym is **not proof of login**. |
| `requestLoginCode(challenge)` | With login consent, returns a single-use code for a publisher-server-generated SHA-256 base64url challenge. Exchange it securely from your server as described below. |
| `listAchievements()` | `{ achievements: [{ key, title, description, earned_at }] }`, approved keys only; an unearned key has a null timestamp. |
| `earnAchievement(key)` | `{ earned_at }` for an approved key. Existing awards retain their original timestamp. |
| `disconnect()` | Permanently closes this client and rejects pending calls. Reload the game document to establish a new session. |

Requests can fail with `error.code`, including `unavailable`,
`permission_denied`, `permission_prompt_already_shown`,
`not_authenticated`, `unsupported_request`, `rate_limited`,
`conflict`, `invalid_params`, and `timeout`. Do not automatically
repeat permission prompts. Sequential achievement sync is recommended.

For server login the publisher server generates a fresh 32-byte random
verifier, encodes it in base64url, and binds it to the active pre-login
attempt. Give only the SHA-256 ASCII-verifier challenge to the browser.
Send the returned code to that same publisher server over HTTPS; the
publisher server consumes the pre-login attempt and directly POSTs
`{ app_id, code, verifier }` to
`https://zypo.cc/api/V2/apps/GameLogin.php` without following redirects.
Fix the approved app ID on the server; verify HTTP 200, `success: true`,
the matching `data.app_id`, and a 32-character lowercase hex
`data.player_id` before establishing a publisher session. Do not log
codes or verifiers, and never trust a player ID supplied directly by
the game client. Codes expire in 60 seconds and may be used once.
Revoking a ZYNT grant blocks further access and exchanges, not an already
established publisher session.

ZYNT does not store game scores or save states. Store progress locally
or on your authenticated publisher server. Only a reviewed dedicated
HTTPS origin with an exact approved launch URL and operator enrollment
gets a bridge. For operator configuration and deployment details, see
`php-v2-api/CREATOR_GAME_BRIDGE.md` in the project checkout.
