import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const batch = require('../desktop/tryout/batch.cjs');
const auto = require('../desktop/tryout/auto-verify.cjs');
const { normalizeName, recordFrom } = require('../desktop/tryout/site-lookup.cjs');
const catalog = JSON.parse(fs.readFileSync(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const synced = { id: 'azl-0123456789abcdef', character: '测试舰', name: '新上线的换装', variant: '换装', type: 'L2D', releaseDate: '2026-12-01' };
const withSynced = { ...catalog, skins: [...catalog.skins, synced] };
const found = (id, kind = 'LIVE2D', plus = false) => ({ onlineId: id, dynamicType: kind === 'SPINE' ? 'spine' : 'live2d', isLive2d: kind !== 'SPINE', isLive2dPlus: plus, title: `${synced.character} ·「 ${synced.name}」- 碧蓝航线` });

test('names match across spacing, quotes, accents and full-width punctuation', () => {
  for (const [a, b] of [['甜蜜夏日', '“甜蜜”夏日'], ['Loisirsbalneaires', 'Loisirs balnéaires'], ['HappyDating！', 'Happy Dating!'], ['CharmingRabbit', 'Charming Rabbit']]) assert.equal(normalizeName(a), normalizeName(b));
  assert.notEqual(normalizeName('突袭！黑暗基地！'), normalizeName('突袭！暗黑基地！'));
});

test('only one Live2D (plus at most one Spine) on the same character becomes a match', () => {
  const ships = ['测试舰 #99999'];
  assert.equal(recordFrom(synced, { ships, candidates: [found('9999901')] }, '2026-12-02').status, 'matched');
  assert.deepEqual(recordFrom(synced, { ships, candidates: [found('9999901'), found('9999902', 'SPINE')] }, 'x').candidates.map(c => c.dynamicType), ['live2d', 'spine']);
  assert.equal(recordFrom(synced, { ships, candidates: [found('9999901'), found('9999903')] }, 'x').status, 'review');
  assert.equal(recordFrom(synced, { ships, candidates: [found('9999902', 'SPINE')] }, 'x').status, 'review');
  assert.equal(recordFrom(synced, { ships, candidates: [{ ...found('9999901'), title: '别的舰船 ·「 新上线的换装」' }] }, 'x').status, 'review');
  assert.equal(recordFrom(synced, { ships: [], candidates: [] }, 'x').status, 'review');
  assert.equal(recordFrom(synced, { ships, candidates: [], error: 'TIMEOUT' }, 'x').status, 'review');
});

test('a skin verified on this computer opens in the full release only, and shipped records win', () => {
  const store = { schemaVersion: 1, records: [], attempts: {} };
  assert.equal(batch.batchFrom(withSynced, batch.fullRelease).availability.at(-1).status, 'review');
  auto.applyResult(store, synced, { ships: ['测试舰'], candidates: [found('9999901')] }, '2026-12-02T00:00:00.000Z');
  const opened = batch.batchFrom(withSynced, batch.fullRelease, { extraRecords: store.records });
  const sample = opened.samples.find(s => s.id === synced.id);
  assert.equal(sample.onlineId, '9999901'); assert.equal(sample.label, '本机自动核对'); assert.equal(sample.verifiedAt, '2026-12-02');
  assert.equal(batch.batchFrom(withSynced, 4, { extraRecords: store.records }).availability.at(-1).status, 'review');
  const shipped = catalog.skins[0];
  const conflicting = [{ ...store.records[0], id: shipped.id, character: shipped.character, name: shipped.name, type: shipped.type, candidates: [{ ...store.records[0].candidates[0], onlineId: '1' }] }];
  const full = batch.batchFrom(catalog, batch.fullRelease), overridden = batch.batchFrom(catalog, batch.fullRelease, { extraRecords: conflicting });
  assert.equal(overridden.samples.find(s => s.id === shipped.id).onlineId, full.samples.find(s => s.id === shipped.id).onlineId);
});

test('pending skins: review only, newest first, skip verified and recent attempts, keep a limit', () => {
  // The shipped catalog may itself hold skins still awaiting review (a fresh update the site has not listed yet);
  // leave those out so the test only sees the skins it adds.
  const realPending = new Set(auto.pendingSkins(catalog, batch.batchFrom(catalog, batch.fullRelease).availability, { schemaVersion: 1, records: [], attempts: {} }, { limit: Infinity }).map(s => s.id));
  const settled = { ...catalog, skins: catalog.skins.filter(s => !realPending.has(s.id)) };
  const withSynced = { ...settled, skins: [...settled.skins, synced] };
  const availability = batch.batchFrom(withSynced, batch.fullRelease).availability;
  const store = { schemaVersion: 1, records: [], attempts: {} };
  assert.deepEqual(auto.pendingSkins(withSynced, availability, store).map(s => s.id), [synced.id]);
  const now = Date.parse('2026-12-02T00:00:00Z');
  store.attempts[synced.id] = { at: '2026-12-01T00:00:00.000Z', status: 'review' };
  assert.equal(auto.pendingSkins(withSynced, availability, store, { now }).length, 0);
  assert.equal(auto.pendingSkins(withSynced, availability, store, { now: now + 4 * 86400000 }).length, 1);
  auto.applyResult(store, synced, { ships: ['测试舰'], candidates: [found('9999901')] });
  assert.equal(auto.pendingSkins(withSynced, availability, store, { now: now + 9 * 86400000 }).length, 0);
  const many = { ...settled, skins: [...settled.skins, ...Array.from({ length: 30 }, (_, i) => ({ ...synced, id: `azl-${String(i).padStart(16, '0')}`, name: `换装${i}` }))] };
  const top = auto.pendingSkins(many, batch.batchFrom(many, batch.fullRelease).availability, { schemaVersion: 1, records: [], attempts: {} });
  assert.equal(top.length, 20);
  const dated = { ...settled, skins: [...settled.skins, { ...synced, id: 'azl-00000000000000a1', name: '旧换装', releaseDate: '2026-01-01' }, synced] };
  assert.deepEqual(auto.pendingSkins(dated, batch.batchFrom(dated, batch.fullRelease).availability, { schemaVersion: 1, records: [], attempts: {} }).map(s => s.id), [synced.id, 'azl-00000000000000a1']);
});

test('the local store survives a restart and an unreadable file is set aside, not trusted', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'l2d-auto-'));
  try {
    assert.deepEqual(auto.loadStore(root), { schemaVersion: 1, records: [], attempts: {} });
    const store = auto.loadStore(root); auto.applyResult(store, synced, { ships: ['测试舰'], candidates: [found('9999901')] }); auto.saveStore(root, store);
    assert.equal(auto.loadStore(root).records[0].candidates[0].onlineId, '9999901');
    fs.writeFileSync(path.join(root, auto.STORE), '{broken');
    assert.equal(auto.loadStore(root).records.length, 0);
    assert(fs.readdirSync(path.join(root, '.desktop-data')).some(name => name.includes('unreadable')));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('a stalled page is reopened through the other accepted address of the same skin', () => {
  const { alternateModelUrl, allowedModelUrl } = require('../desktop/tryout/samples.cjs');
  const sample = { onlineId: '299034' };
  const fromNew = alternateModelUrl('https://l2d.su/azurlane/skins/299034/', sample), fromOld = alternateModelUrl('https://l2d.su/cn/skins/299034/', sample);
  assert.equal(fromNew, 'https://l2d.su/cn/skins/299034/'); assert.equal(fromOld, 'https://l2d.su/azurlane/skins/299034/');
  for (const url of [fromNew, fromOld, alternateModelUrl('', sample)]) assert.equal(allowedModelUrl(url, sample), true);
});

test('new and least recently checked skins get a turn even on infrequent starts', () => {
  const skins = Array.from({length:21}, (_,i) => ({id:'s'+i,releaseDate:'2026-10-'+String(25-i).padStart(2,'0'),status:'review'}));
  const store = {records:[], attempts:{}};
  const first = Date.UTC(2026,10,1);
  for(let i=0;i<20;i++) store.attempts[skins[i].id]={at:new Date(first-i*1000).toISOString()};
  const batch = auto.pendingSkins({skins},skins,store,{now:first+4*86400000});
  assert.equal(batch.length,20);
  assert.equal(batch[0].id,'s20');
  assert.equal(batch[1].id,'s19');
  assert.equal(batch.at(-1).id,'s1');
});

for (const syncFailed of [false,true]) for (const lookupFailed of [false,true]) {
  test(`independent sync and lookup outcomes (syncFailed=${syncFailed}, lookupFailed=${lookupFailed})`, async () => {
    const {checkModels} = require('../desktop/auto-update.cjs');
    const sync = {phase:syncFailed?'error':'success',message:syncFailed?'同步失败':'新增 2 款',lines:['sync log']};
    const states = [];
    const opened = await checkModels({
      sync,pending:[synced],publish:state=>states.push(state),
      verify:async (skins,{progress})=>{
        progress('lookup log');
        if (lookupFailed) throw new Error('offline');
        return {opened:skins,unresolved:[]};
      }
    });
    const final = states.at(-1);
    assert.equal(states[0].phase,'running');
    assert.equal(final.phase,syncFailed||lookupFailed?'error':'success');
    assert.ok(final.message.includes(sync.message));
    assert.ok(final.message.includes(lookupFailed?'offline':'开放 1 款'));
    assert.ok(final.lines.includes('sync log') && final.lines.includes('lookup log'));
    assert.equal(opened,lookupFailed?0:1);
  });
}

test('broken preferences neither re-enable automatic network requests nor get overwritten', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'gallery-prefs-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const {readSettings,writeSettings} = require('../desktop/auto-update.cjs').updateSettings(root);
  assert.equal(readSettings().autoSync,true);
  writeSettings({autoSync:false,autoTryout:false});
  writeSettings({lastAutoSync:'2026-12-03T00:00:00.000Z'});
  assert.equal(readSettings().autoSync,false);
  const file = path.join(root,'.desktop-data/auto-update.json');
  for (const raw of ['{','null','[]','{}','{"autoSync":false}','{"autoTryout":false}','{"autoSync":"false"}']) {
    fs.writeFileSync(file,raw);
    const loaded = readSettings();
    assert.equal(loaded.autoSync,false);
    assert.equal(loaded.autoTryout,false);
    assert.ok(loaded.error);
    assert.throws(()=>writeSettings({autoSync:true}));
    assert.equal(fs.readFileSync(file,'utf8'),raw);
  }
});
test('malformed, stale or conflicting local models stay retryable without blocking startup',()=>{
  const store={records:[],attempts:{}};
  auto.applyResult(store,synced,{ships:['测试舰'],candidates:[found('9999901')]});
  const row=store.records[0], original=batch.batchFrom(catalog,batch.fullRelease).samples[0];
  for(const extraRecords of [[null],[{...row,name:'旧名字'}],[{...row,candidates:[]}],[{...row,candidates:[null]}],
    [{...row,candidates:[{...row.candidates[0],onlineId:original.onlineId}]}],[row,structuredClone(row)]]){
    const data=batch.batchFrom(withSynced,batch.fullRelease,{extraRecords});
    assert.equal(data.availability.at(-1).status,'review');
    assert.ok(auto.pendingSkins(withSynced,data.availability,{records:extraRecords,attempts:{}}).some(r=>r.id===synced.id));
  }
  const record=auto.applyResult(store,synced,{ships:['测试舰'],candidates:[found(original.onlineId)]});
  assert.equal(record.status,'review');
});

test('a live tryout gets the new catalog and note permissions without restarting', async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'gallery-live-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const handlers=new Map(), Module=require('node:module'), load=Module._load;
  Module._load=function(name,...args){
    return name==='electron'?{ipcMain:{handle:(k,fn)=>handlers.set(k,fn)}}:load.call(this,name,...args);
  };
  t.after(()=>{Module._load=load});
  const {TryoutManager,pageUrl}=require('../desktop/tryout/manager.cjs');
  const manager=new TryoutManager({parent:{on(){}},libraryRoot:root,batch:5,catalog:withSynced});
  const messages=[];
  const sender={mainFrame:{url:pageUrl},isDestroyed:()=>false,send:(...args)=>messages.push(args)};
  manager.shell={webContents:sender};
  manager.model={open:async()=>{},state:{}};
  const store=auto.loadStore(root);
  auto.applyResult(store,synced,{ships:['测试舰'],candidates:[found('9999901')]});
  auto.saveStore(root,store);
  manager.refreshCatalog(withSynced);
  const snapshot=messages.find(([channel])=>channel==='tryout:catalog')?.[1];
  assert.ok(snapshot?.samples.some(s=>s.id===synced.id));
  const event={sender,senderFrame:sender.mainFrame};
  const result=await handlers.get('tryout:select')(event,synced.id);
  assert.equal(result.notes.revision,0);
  assert.equal(handlers.get('tryout:init')(event).selectedId,synced.id);
  assert.throws(()=>manager.notes.get('other'));
});
