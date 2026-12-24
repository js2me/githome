import assert from 'node:assert/strict';
import test from 'node:test';
import {
  discussionPath,
  filePath,
  host,
  mrApiPath,
} from '../browser/discussion/fixture.mjs';
import { reviewRequests } from './fixture.mjs';

test('demo and benchmark serve the same patch and all discussion pages', async () => {
  for (const [count, threads] of [
    [30, 15],
    [255, 50],
    [3000, 240],
  ]) {
    const serve = reviewRequests(count);
    const read = async (url) => {
      let data;
      await serve({
        url: () => url,
        method: () => 'GET',
        respond: ({ status, body }) => {
          assert.equal(status, 200);
          data = JSON.parse(body);
        },
      });
      return data;
    };
    const proxy = `http://127.0.0.1/git-proxy/${host}`;
    const files = await read(`https://${host}${mrApiPath}/diffs`);
    assert.equal(files.length, count);
    assert.equal(files[0].new_path, filePath);
    assert.equal(
      files[0].diff.split('\n').length - 1,
      count === 30 ? 300 : 10_000,
    );
    assert.deepEqual(
      (await read(`${proxy}/diffs_batch.json`)).diff_files,
      files,
    );
    const notes = [];
    for (let i = 1; i <= Math.ceil(threads / 100) + 1; i++) {
      const page = await read(`${proxy}${discussionPath}?page=${i}`);
      assert.ok(page.length <= 100);
      notes.push(...page);
    }
    assert.equal(notes.length, threads);
    assert.equal(new Set(notes.map((thread) => thread.id)).size, threads);
    assert.equal(notes[0].notes[0].position.old_path, filePath);
    assert.equal(notes[0].notes[0].can_update, true);
  }
});

test('rejects unsupported review sizes', () => {
  assert.throws(() => reviewRequests(0), /Unknown review size/);
});
