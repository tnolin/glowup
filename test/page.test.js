import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = (name) => readFile(new URL(`../${name}`, import.meta.url), 'utf8');

// Browsers keep style.css and app.js for a while. Without a version in the link, a returning
// visitor gets the new page with the old files, which looks broken.
for (const name of ['style.css', 'app.js']) {
  test(`index.html links to the current ${name}`, async () => {
    const version = createHash('sha256').update(await read(name)).digest('hex').slice(0, 8);
    assert.ok((await read('index.html')).includes(`"${name}?v=${version}"`), `${name} changed. In index.html, link to ${name}?v=${version}`);
  });
}

test('Share can be clicked before anything is chosen, so it can say what to do', async () => {
  const [button] = (await read('index.html')).match(/<button[^>]*id="share"[^>]*>/);
  assert.doesNotMatch(button, /disabled/);
  assert.match(button, /class="send"/);
  assert.match(await read('index.html'), /id="pick-first"[^>]*role="alert"[^>]*hidden/);
});
