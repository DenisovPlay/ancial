import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';
import * as rating from '../../app/lib/comment-rating.ts';
import * as htmlRoutes from '../../app/lib/html-route-actions.ts';
import * as voteLayout from '../../app/components/vote-control-layout.ts';

const runtime = createRequire(import.meta.url);
const source = path => readFileSync(new URL(`../../app/components/${path}.tsx`, import.meta.url), 'utf8');

test('comments and replies use post vote spacing without losing their reply action', async () => {
  const dom = new JSDOM('<div id="root"></div>');
  const previous = {
    window: globalThis.window, document: globalThis.document,
    IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT, ResizeObserver: globalThis.ResizeObserver,
  };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true,
    ResizeObserver: class { observe() {} disconnect() {} },
  });
  const container = document.getElementById('root');
  const root = createRoot(container);
  const sent = [];
  const replies = [];
  const noop = () => null;
  const mocks = {
    'next/navigation': { useRouter: () => ({}) },
    '../context/AuthContext': { useAuth: () => ({ isAuthenticated: true, lang: {} }) },
    '../hooks/use-comments': { COMMENT_EVENT: 'comment-event', emitCommentEvent: noop },
    '../lib/api-v2': { AncialAPI: { likeComment: async (id, value) => {
      sent.push([id, value]);
      return { liked: false, likes_count: 0, rating: -1, my_vote: value };
    } } },
    '../lib/user-blocks': { useIsUserHidden: () => false, useUserBlockAction: () => noop },
    '../lib/cn': { cn: (...classes) => classes.filter(Boolean).join(' ') },
    '../lib/comment-rating': rating,
    '../lib/html-route-actions': htmlRoutes,
    '../lib/use-sanitized-html': { useSanitizedHtml: () => ({ __html: '' }) },
    '../lib/time': { formatRelativeTime: () => 'now' },
    './account-name': { default: noop },
    './app-image': { default: noop },
    './comment-photo': { default: noop },
    './image-viewer-modal': { default: noop },
    './dropdown-icon-actions': { DropdownIconActions: noop },
    './navigation': { Dropdown: noop, DropdownItem: noop },
    './post-parser': { parsePostContentToHtml: noop },
    './svg-icon': { default: ({ name, className }) => React.createElement('span', { 'data-icon': name, className }) },
    './vote-control-layout': voteLayout,
  };
  const exports = {};
  const code = ts.transpileModule(source('comment-card'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
  }).outputText;
  new Function('exports', 'require', code)(exports, name => mocks[name] ?? runtime(name));
  const CommentCard = exports.default;
  const props = { deleteLabel: 'Delete', reportLabel: 'Report', replyLabel: 'Reply', onReport: noop, onDelete: noop, onNavigateToUser: noop, onReply: item => replies.push(item.id) };
  const render = (comment, nested) => act(() => root.render(React.createElement(CommentCard, { ...props, comment, nested })));
  const base = { id: 1, content: '', date: '', likes_count: 0, my_vote: 0, rating: 0, user: { id: 2, name: 'Author', username: 'author', img: '' } };
  try {
    assert.match(source('posts-renderer'), /className=\{VOTE_SCORE\} id=/);
    for (const nested of [false, true]) {
      await render({ ...base, id: nested ? 2 : 1 }, nested);
      const up = container.querySelector('[aria-label="Повысить рейтинг"]');
      const down = container.querySelector('[aria-label="Понизить рейтинг"]');
      const score = up.nextElementSibling;
      const reply = container.querySelector('[aria-label="Reply"]');
      assert.equal(score.className, voteLayout.VOTE_SCORE);
      assert.equal(score.nextElementSibling, down);
      assert.equal(score.textContent, '0');
      assert.equal(up.parentElement.nextElementSibling, reply);
      assert.ok(reply.classList.contains(voteLayout.VOTE_NEXT_ACTION));
      for (const button of [up, down, reply]) {
        assert.doesNotMatch(button.className, /\bh-8\b|\bw-8\b|\bp-\d/);
        assert.match(button.firstElementChild.className, /h-6 w-6/);
        assert.ok(button.firstElementChild.classList.contains('transition-colors'));
        assert.ok(button.firstElementChild.classList.contains('duration-300'));
        assert.ok(button.classList.contains('duration-300'));
      }
      await act(() => reply.click());
      await act(async () => down.click());
      assert.equal(score.textContent, '-1');
    }
    assert.deepEqual(replies, [1, 2]);
    assert.deepEqual(sent, [[1, -1], [2, -1]]);
    await render({ ...base, rating: null }, false);
    const unavailable = container.querySelector('[aria-label^="Понизить рейтинг"]');
    assert.equal(unavailable.getAttribute('aria-disabled'), 'true');
    await act(() => unavailable.click());
    assert.equal(sent.length, 2);
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    Object.assign(globalThis, previous);
  }
});
