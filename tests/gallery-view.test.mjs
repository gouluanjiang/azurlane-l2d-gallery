import assert from 'node:assert/strict';
import test from 'node:test';
import '../desktop/gallery-view.js';

const { createList, searchIndex, cardIndex, favoriteWriter, artworkFrame, clampPan, zoomPan } = globalThis.GalleryView;
const catalog = [
  { id: 'a', character: '角色 A', name: '夏日 午后' },
  { id: 'b', character: '角色 B', name: '夏日 海边' },
  { id: 'c', character: 'C', name: '冬天' }
];

test('gallery and picker use the same width-insensitive, unordered search terms', () => {
  const matches = searchIndex(catalog);
  const ids = input => catalog.filter(matches(input)).map(row => row.id);
  assert.deepEqual(ids(' 夏日　ａ  角色 '), ['a']);
  assert.deepEqual(ids('海边 角色 b'), ['b']);
  assert.deepEqual(ids('夏日'), ['a', 'b']);
  assert.deepEqual(ids('  '), ['a', 'b', 'c']);
  assert.deepEqual(ids('冬天 夏日'), []);
});

test('keyboard navigation keeps the column of an incomplete last row', () => {
  assert.equal(cardIndex('ArrowUp', 239, 7, 240), 232);
  assert.equal(cardIndex('ArrowDown', 232, 7, 240), 239);
  assert.equal(cardIndex('Home', 18, 7, 240), 0);
  assert.equal(cardIndex('End', 18, 7, 240), 239);
  assert.equal(cardIndex('ArrowLeft', 0, 7, 240), -1);
  assert.equal(cardIndex('Tab', 18, 7, 240), null);
});

test('artwork fits without stretching and preserves explicit zoom across resizes', () => {
  const portrait = { w: 1600, h: 2400 };
  const fit = artworkFrame(portrait, 1216, 616);
  assert.deepEqual(fit, { w: 400, h: 600, stageW: 1216, stageH: 616, zoom: 1 });
  const resized = artworkFrame(portrait, 216, 616, fit.w * 4);
  assert.equal(resized.w * resized.zoom, portrait.w);
  assert.equal(resized.h * resized.zoom, portrait.h);
  const expanded = artworkFrame(portrait, 2016, 3016, fit.w);
  assert.equal(expanded.w, portrait.w);
  assert.equal(expanded.zoom, 1);
  const minimized = artworkFrame(portrait, 0, 0, 99999);
  assert.ok(minimized.w > 0 && minimized.h > 0);
  assert.equal(minimized.w * minimized.zoom, portrait.w * 3);
});

test('panning never loses the artwork and keeps shorter axes centered', () => {
  assert.equal(clampPan(-400, 400, 600), 0);
  assert.equal(clampPan(50, 600, 600), 0);
  assert.equal(clampPan(20.5, 800, 600), 20.5);
  assert.equal(clampPan(-500, 800, 600), -100);
  assert.equal(clampPan(500, 800, 600), 100);
});

test('wheel and two-finger gestures preserve the point under the pointer', () => {
  const start = { x: 20, y: -40, zoom: 2, panX: -10, panY: 10 };
  assert.deepEqual(zoomPan(start, 4), { panX: -40, panY: 60 });
  const shifted = { x: 100, y: -64 };
  assert.deepEqual(zoomPan(start, 2, shifted), { panX: 70, panY: -14 });
  assert.deepEqual(zoomPan(start, 4, shifted), { panX: 40, panY: 36 });
});

test('stable cards survive filtering, reordering, empty results and clearing the search', () => {
  const children = [];
  let creates = 0,
    writes = 0;
  const container = {
    get firstElementChild() {
      return children[0] ?? null;
    },
    insertBefore(node, cursor) {
      assert.ok(cursor === null || children.includes(cursor));
      if (children.includes(node)) children.splice(children.indexOf(node), 1);
      children.splice(cursor ? children.indexOf(cursor) : children.length, 0, node);
      writes++;
    }
  };
  const list = createList(
    container,
    (row, index) => {
      creates++;
      return {
        id: row.id,
        index,
        get nextElementSibling() {
          return children[children.indexOf(this) + 1] ?? null;
        },
        remove() {
          children.splice(children.indexOf(this), 1);
          writes++;
        }
      };
    },
    (node, row, index) => {
      node.index = index;
    }
  );
  const check = rows => {
    list.update(rows);
    assert.deepEqual(
      children.map(node => node.id),
      rows.map(row => row.id)
    );
    children.forEach((node, i) => assert.equal(node.index, i));
  };
  check(catalog);
  const original = [...children];
  check(catalog.map(row => ({ ...row })));
  assert.equal(writes, 3);
  check([catalog[0], catalog[2]]);
  assert.equal(writes, 4);
  check([catalog[2], catalog[1], catalog[0]]);
  check([]);
  check(catalog);
  assert.equal(creates, 3);
  original.forEach((node, i) => assert.equal(children[i], node));
});

test('favorites ignore double clicks and continue in order after a failed save', async () => {
  const writes = [],
    applied = [],
    errors = [];
  const first = Promise.withResolvers();
  const save = favoriteWriter(
    async (id, on) => {
      writes.push([id, on]);
      if (writes.length === 1) return first.promise;
      return [id];
    },
    ids => applied.push(ids),
    error => errors.push(error.message)
  );
  const pending = save('a', true);
  save('a', true);
  const next = save('b', true);
  await Promise.resolve();
  assert.deepEqual(writes, [['a', true]]);
  assert.deepEqual(applied, []);
  first.reject(new Error('disk full'));
  await Promise.all([pending, next]);
  assert.deepEqual(errors, ['disk full']);
  assert.deepEqual(applied, [['b']]);
  await save('a', true);
  assert.deepEqual(writes, [
    ['a', true],
    ['b', true],
    ['a', true]
  ]);
  assert.deepEqual(applied, [['b'], ['a']]);
});
