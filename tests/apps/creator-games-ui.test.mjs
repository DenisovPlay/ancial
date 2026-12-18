import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const source = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('Creators uses the original Pulse publishing flows and the external OAuth area', () => {
  const home = source('app/creators/creators-workspace.tsx');
  const nav = source('app/creators/creators-navigation.ts');
  assert.match(home, /href: '\/creators\/pulse\/upload\?mode=single'/);
  assert.match(home, /href: '\/creators\/pulse\/upload\?mode=album'/);
  assert.match(nav, /href: '\/creators\/oauth'/);
});

test('live play uses the same opaque-origin sandbox without referrer', () => {
  const frame = source('app/apps/overlay/sandbox-game-frame.tsx');
  assert.match(frame, /sandbox="allow-scripts"/);
  assert.match(frame, /referrerPolicy="no-referrer"/);
  assert.doesNotMatch(frame, /allow-same-origin|allow-top-navigation|allow-popups|postMessage/);
  const play = source('app/apps/overlay/published-game.tsx');
  assert.match(play, /creatorGamesApi\.play\(id\)/);
  assert.match(play, /<SandboxGameFrame title=\{game\.name\} url=\{game\.launch_url\}/);
});

test('published games and HGL render through one fullscreen overlay instead of a play page', () => {
  const overlay = source('app/apps/overlay/apps-overlay.tsx');
  const frame = source('app/apps/overlay/game-overlay-frame.ts');
  const play = source('app/apps/overlay/published-game.tsx');
  const verified = source('app/apps/overlay/verified-game-frame.tsx');
  assert.match(overlay, /<GameOverlayShell backHref="\/apps"><PublishedGame/);
  assert.match(overlay, /<GameOverlayShell backHref=\{game.backHref\}>/);
  assert.match(overlay, /apps-overlay-route/);
  assert.match(overlay, /className=\{gameOverlayFrameClass\}/);
  assert.match(frame, /h-dvh.*w-full/);
  assert.match(verified, /className=\{gameOverlayFrameClass\}/);
  assert.match(verified, /GameBridgeFrame\.php/);
  assert.doesNotMatch(play, /<h1|<main/);
  assert.equal(existsSync(new URL('../../app/apps/play/[id]/page.tsx', import.meta.url)), false);
});

test('Creators games only submits and displays the current author’s submissions', () => {
  const author = source('app/creators/games/creator-games-content.tsx');
  assert.match(author, /creatorGamesApi\.list\(\)/);
  const form = source('app/creators/games/new/game-submission.tsx');
  assert.match(form, /action: 'submit'/);
  assert.match(author, /row\.review_note/);
  assert.doesNotMatch(author, /canReview|setQueue|SandboxGameFrame/);
  const api = source('app/creators/creator-games-api.ts');
  assert.doesNotMatch(api, /view=review|can_review|action: 'approve'|action: 'reject'/);
});

test('Creators text fields reuse the neutral account-settings borders', () => {
  const styles = source('app/creators/account-form-style.ts');
  assert.doesNotMatch(styles, /focus[^'\n]*(?:ring|outline)-purple/);
  assert.match(styles, /settingsPill = '[^']*border-zinc-600\/30/);
});
