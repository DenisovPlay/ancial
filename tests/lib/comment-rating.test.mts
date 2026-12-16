import assert from 'node:assert/strict';
import test from 'node:test';
import { nextCommentVote } from '../../app/lib/comment-rating.ts';

test('comment ratings mirror post votes and preserve the legacy like toggle', () => {
  for (const direction of [1, -1] as const) {
    assert.equal(nextCommentVote(0, direction, true), direction);
    assert.equal(nextCommentVote(direction, direction, true), null);
    assert.equal(nextCommentVote(-direction, direction, true), 0);
  }
  assert.equal(nextCommentVote(0, 1, false), 1);
  assert.equal(nextCommentVote(1, 1, false), 0);
  assert.equal(nextCommentVote(0, -1, false), null);
});
