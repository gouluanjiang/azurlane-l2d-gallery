import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import favorites from '../desktop/favorites.cjs';

test('favorites are stored per computer in .desktop-data and survive bad files', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'l2d-favorites-'));
  try {
    const store = new favorites.FavoritesStore(root);
    assert.deepEqual(store.list(), []);
    assert.deepEqual(store.set('azl-e6548902747dbc36', true), ['azl-e6548902747dbc36']);
    assert.deepEqual(store.set('azl-a17232397b1db5bb', true), ['azl-e6548902747dbc36', 'azl-a17232397b1db5bb']);
    assert.deepEqual(store.set('azl-e6548902747dbc36', true), ['azl-a17232397b1db5bb', 'azl-e6548902747dbc36']);
    assert.deepEqual(store.set('azl-a17232397b1db5bb', false), ['azl-e6548902747dbc36']);
    assert.deepEqual(new favorites.FavoritesStore(root).list(), ['azl-e6548902747dbc36']);
    assert.equal(JSON.parse(fs.readFileSync(path.join(root, '.desktop-data/favorites.json'), 'utf8')).schemaVersion, 1);
    for (const [id, on] of [['../x', true], ['', true], [42, true], ['azl-1', 'yes']]) assert.throws(() => store.set(id, on));
    const backup = store.file + '.bak';
    const saved = fs.readFileSync(backup, 'utf8');
    assert.deepEqual(JSON.parse(saved).ids, ['azl-a17232397b1db5bb','azl-e6548902747dbc36']);
    for (const raw of ['{broken', 'null', '{"schemaVersion":2,"ids":[]}', '{"schemaVersion":1,"ids":["ok","../bad"]}']) {
      fs.writeFileSync(store.file, raw);
      assert.equal(store.listOrNull(), null);
      assert.throws(() => store.set('new', true));
      assert.equal(fs.readFileSync(store.file, 'utf8'), raw);
      assert.equal(fs.readFileSync(backup, 'utf8'), saved);
    }
    fs.unlinkSync(store.file);
    assert.throws(() => store.set('new', true));
    assert.equal(fs.existsSync(store.file), false);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('a transient read error cannot replace favorites or their backup', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'l2d-favorites-'));
  t.after(() => fs.rmSync(root, {recursive:true,force:true}));
  const store = new favorites.FavoritesStore(root);
  store.set('a', true);
  store.set('b', true);
  const read = t.mock.method(fs, 'readFileSync', () => { throw Object.assign(new Error(), {code:'EIO'}); });
  assert.throws(() => store.set('c', true));
  read.mock.restore();
  assert.deepEqual(store.list(), ['a', 'b']);
  assert.deepEqual(JSON.parse(fs.readFileSync(store.file+'.bak','utf8')).ids, ['a']);
});

test('repeating the saved choice retains the previous recovery point', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'gallery-repeat-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const store = new favorites.FavoritesStore(root);
  store.set('a',true);
  store.set('b',true);
  store.set('b',true);
  store.set('c',false);
  assert.deepEqual(JSON.parse(fs.readFileSync(store.file+'.bak','utf8')).ids,['a']);
});
