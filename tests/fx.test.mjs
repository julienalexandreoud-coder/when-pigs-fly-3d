import test from 'node:test';
import assert from 'node:assert/strict';
import { createFx } from '../js/fx.js';

// Records where text is drawn; every other canvas call is a no-op.
function fakeCanvas(textWidth) {
  const drawn = [];
  const target = { measureText: () => ({ width: textWidth }), strokeText: (str, x, y) => drawn.push({ str, x, y }), fillText() {} };
  const g = new Proxy(target, { get: (o, k) => (k in o ? o[k] : () => {}), set: () => true });
  return { g, drawn };
}

test('floating texts stay on screen and below the HUD row', () => {
  const W = 400;
  for (const at of [[-50, -80], [W + 90, 20], [200, 300]]) {
    const fx = createFx();
    fx.text(0, 0, '+100 COINS', { rise: 40 });
    const { g, drawn } = fakeCanvas(120);
    fx.drawTexts(g, () => at, W);
    assert.equal(drawn.length, 1);
    assert.ok(drawn[0].x >= 60 && drawn[0].x <= W - 60, `x ${drawn[0].x}`);
    assert.ok(drawn[0].y >= 90, `y ${drawn[0].y}`);
  }
});

test('a text wider than the screen is still drawn', () => {
  const fx = createFx();
  fx.text(0, 0, 'VERY LONG', {});
  const { g, drawn } = fakeCanvas(900);
  fx.drawTexts(g, () => [200, 300], 400);
  assert.equal(drawn[0].x, 200);
});
