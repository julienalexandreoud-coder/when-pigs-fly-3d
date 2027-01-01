// CrazyGames wants the same title in the listing, the page and the logo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { logoHTML } from '../js/logo.js';

const NAME = 'When Pigs Fly 3D';
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('the logo spells the whole game name in order', () => {
  const words = [...logoHTML().matchAll(/data-t="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(words.join(' '), NAME.toUpperCase());
});

test('page title, screen reader names and loading screen use the same name', () => {
  const page = read('index.html');
  assert.match(page, new RegExp(`<title>${NAME}</title>`));
  assert.match(page, new RegExp(`<h1 class="logo" aria-label="${NAME}">`));
  assert.match(page, new RegExp(`<div id="boot" class="boot"><p>${NAME}</p>`));
});

test('the listing title is the same name', () => {
  assert.match(read('SUBMISSION.md'), new RegExp(`\\*\\*Title:\\*\\* ${NAME}\\s`));
});
