import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('post title is followed by the editor, not by focusable formatting buttons', () => {
  const composer = read('../../app/feed/editor-ui.tsx');
  assert.match(composer, /name=\{mode === 'create' \? 'new_post_title' : 'edit_post_title'\}[\s\S]*?\/>\s*<RichTextEditor\b/);

  const editor = read('../../app/components/rich-text-editor.tsx');
  assert.match(editor, /function InlineBtn\([\s\S]*?<button[\s\S]*?tabIndex=\{-1\}/);
  assert.match(editor, /function BlockBtn\([\s\S]*?<button[\s\S]*?tabIndex=\{-1\}/);
  assert.match(editor, /<div tabIndex=\{-1\} className="[^"]*overflow-x-auto/);
  assert.match(editor, /ref=\{editorRef\}\s+contentEditable/);
});
