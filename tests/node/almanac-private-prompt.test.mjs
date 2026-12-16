import assert from 'node:assert/strict';
import { mkdtempSync, statSync, readFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { withPrivatePrompt } from '../../extensions/almanac-process-worker.mjs';
const root = mkdtempSync(join(tmpdir(), 'almanac-security-test-'));
const previous = process.env.TMPDIR;
process.env.TMPDIR = root;
const previousMask = process.umask(0);
try {
  let path;
  const result = await withPrivatePrompt('synthetic private transcript', async (file) => {
    path = file;
    assert.equal(statSync(dirname(file)).mode & 0o777, 0o700);
    assert.equal(statSync(file).mode & 0o777, 0o600);
    assert.equal(readFileSync(file, 'utf8'), 'synthetic private transcript');
    await Promise.resolve();
    assert.ok(existsSync(file));
    return 'done';
  });
  assert.equal(result, 'done');
  assert.ok(!existsSync(dirname(path)));
  await assert.rejects(withPrivatePrompt('fixture', async (file) => {
    path = file;
    throw new Error('simulated child failure');
  }), /simulated child failure/);
  assert.ok(!existsSync(dirname(path)));
  await assert.rejects(withPrivatePrompt({}, () => assert.fail('write must fail first')));
  assert.deepEqual(readdirSync(root), []);
  const paths = [];
  await Promise.all([1, 2].map(() => withPrivatePrompt('fixture', async (file) => {
    paths.push(file);
    await Promise.resolve();
  })));
  assert.equal(new Set(paths.map(dirname)).size, 2);
  assert.deepEqual(readdirSync(root), []);
  console.log(JSON.stringify({passed: ['private_modes_under_umask_zero', 'async_lifetime', 'success_cleanup', 'child_failure_cleanup', 'write_failure_cleanup', 'unique_concurrent_directories'], repository_code_executed: true}));
} finally {
  process.umask(previousMask);
  if (previous === undefined) delete process.env.TMPDIR;
  else process.env.TMPDIR = previous;
  rmSync(root, {recursive:true, force:true});
}
