const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
async function until(check, label, timeout=15000) {
  const end = Date.now()+timeout;
  while(Date.now()<end){ const result=await check(); if(result)return result; await wait(100); }
  throw new Error(`等待超时：${label}`);
}
exports.run = async ({window,libraryRoot,errors,currentState,liveSync}) => {
  const evaluate = code => window.webContents.executeJavaScript(code,true);
  await until(()=>evaluate("document.documentElement.dataset.desktopReady === 'true'"),'图形界面初始化');
  // The view (filters, layout) is remembered between runs; start every test from the default view.
  await evaluate('window.l2dGallery.resetView()');
  await until(()=>evaluate("document.querySelectorAll('.card-play').length>0"),'试玩入口');
  const initial = await evaluate(`({cards:document.querySelectorAll('article.card').length,originals:document.querySelectorAll('[data-open-artwork]').length,guideUi:document.querySelectorAll('.badge-guide,[data-filter="ready"],#viewGuideFromArtwork').length,newest:document.querySelector('article.card')?.dataset.skinId,bridge:typeof window.l2dDesktop.start,nodeExposed:typeof window.require,buttons:[...document.querySelectorAll('.desktop-actions button')].map(b=>b.textContent),title:document.title})`);
  assert.equal(initial.cards,currentState().total);
  assert.equal(initial.originals,initial.cards);
  assert.equal(initial.guideUi,0); // gameplay guides were retired in 2026-11
  assert.equal(initial.nodeExposed,'undefined');
  if(process.platform==='darwin'){
    assert.ok(require('electron').Menu.getApplicationMenu(),'macOS 应用菜单');
    const macSearch=await evaluate(`(()=>{
      const field=document.getElementById('search');
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'f',metaKey:true}));
      const focused=document.activeElement===field;
      field.blur();
      return document.body.classList.contains('mac')&&focused;
    })()`);
    assert.ok(macSearch,'macOS 通过 ⌘F 聚焦搜索框');
  }
  // Searching and clearing must preserve the original cards and their images.
  const result = await evaluate(`(()=>{
    const grid=document.querySelector('#grid'), search=document.querySelector('#search');
    const cards=[...grid.children], images=cards.map(card=>card.querySelector('.thumb'));
    const viewIcon=document.querySelector('#viewToggle svg');
    const skin=window.L2D_SKINS_DATA.skins.find(row=>row.id===cards[0].dataset.skinId);
    search.value=skin.name+'　'+skin.character;
    search.dispatchEvent(new Event('input'));
    const visible=()=>getComputedStyle(grid).opacity==='1'&&!grid.getAnimations().length;
    const match=grid.firstElementChild===cards[0]&&visible();
    search.value='A'.repeat(350);
    search.dispatchEvent(new Event('input'));
    const clear=document.querySelector('#activeChips [data-clear="search"]');
    const box=clear.getBoundingClientRect();
    const reachable=clear.contains(document.elementFromPoint(box.left+box.width/2,box.top+box.height/2));
    clear.click();
    return match && reachable && visible() && !search.value && viewIcon===document.querySelector('#viewToggle svg') &&
      cards.length===grid.children.length && cards.every((card,i)=>
      card===grid.children[i] && card.querySelector('.thumb')===images[i]);
  })()`);
  assert.equal(result,true);
  assert.equal(initial.bridge,'function');
  // Each card's favorite star and tryout button must be clickable, not covered by one another.
  // The newest skin may still be waiting for its tryout check (no play button), so use the first playable card.
  const cardButtons = await until(()=>evaluate("(()=>{const card=document.querySelector('article.card .card-play')?.closest('article.card');const star=card?.querySelector('.card-favorite'),play=card?.querySelector('.card-play');if(!star||!play)return null;card.scrollIntoView({block:'center'});const hit=e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===e||e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));};const a=star.getBoundingClientRect(),b=play.getBoundingClientRect();return {star:hit(star),play:hit(play),overlap:!(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top)};})()"),'卡片收藏与试玩按钮');
  assert.deepEqual(cardButtons,{star:true,play:true,overlap:false});
  await evaluate("document.querySelector('#search').value='午夜频道';document.querySelector('#search').dispatchEvent(new Event('input',{bubbles:true}));");
  assert.equal(await evaluate("document.querySelectorAll('article.card').length"),1);
  await evaluate("document.querySelector('[data-open-artwork]').click()");
  const original = await until(()=>evaluate("(()=>{const i=document.querySelector('#guideImage');return !document.querySelector('#guideModal').hidden&&i.complete&&i.naturalWidth?{width:i.naturalWidth,height:i.naturalHeight,src:i.getAttribute('src'),alt:i.alt}:null})()"),'打开高清原图');
  assert.equal(original.width,1000); assert.equal(original.height,1500);
  const zoom = await evaluate(`(()=>{
    const image=document.querySelector('#guideImage'), fitted=image.offsetWidth;
    const toggle=()=>{
      image.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,clientX:innerWidth/2,clientY:innerHeight/2}));
      return Math.round(image.getBoundingClientRect().width);
    };
    return {fitted,actual:toggle(),restored:toggle()};
  })()`);
  assert.equal(zoom.actual,original.width);
  assert.equal(zoom.restored,zoom.fitted);
  // Every skin, including one that used to have a guide, offers the video search and shows only its artwork.
  assert.equal(await evaluate("!document.querySelector('#searchVideo').hidden"),true);
  await evaluate("document.querySelector('#guideClose').click();document.querySelector('#search').value='清凉的甜蜜滋味';document.querySelector('#search').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-open-artwork]').click()");
  const guide = await until(()=>evaluate("(()=>{const i=document.querySelector('#guideImage');return !document.querySelector('#guideModal').hidden&&i.complete&&i.naturalWidth?{src:i.getAttribute('src'),search:!document.querySelector('#searchVideo').hidden}:null})()"),'原图与视频搜索');
  assert.ok(guide.src.startsWith('assets/skins/')&&guide.search);
  // Paging: from the first card, the right arrow opens the second skin of the same list.
  await evaluate("document.querySelector('#guideClose').click();document.querySelector('#clearSearch').click();document.querySelector('[data-open-artwork]').click()");
  await until(()=>evaluate("document.querySelector('#viewerCounter').textContent.startsWith('1 /')"),'查看器第一款');
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}))");
  const paging = await until(()=>evaluate("(()=>{const c=document.querySelector('#viewerCounter').textContent,i=document.querySelector('#guideImage');return c.startsWith('2 /')&&i.complete&&i.naturalWidth?{counter:c,skinId:document.querySelector('#guideModal').dataset.skinId,second:document.querySelectorAll('article.card')[1].dataset.skinId}:null})()"),'查看器翻到下一款');
  assert.equal(paging.skinId,paging.second);
  // Newly added skins can occupy any position before their models are verified.
  // Check all card entries against the desktop catalog, then exercise both
  // viewer states independently of which skin currently sorts second.
  const playable = new Set(await evaluate("window.l2dDesktop.tryoutCatalog().then(({samples})=>samples.map(s=>s.id))"));
  const cards = await evaluate("[...document.querySelectorAll('article.card')].map(card=>({id:card.dataset.skinId,play:!!card.querySelector('.card-play')}))");
  assert.equal(cards.length, initial.cards);
  for (const card of cards) assert.equal(card.play, playable.has(card.id), card.id);
  paging.tryoutButton = await evaluate("!document.querySelector('#viewerPlay').hidden");
  assert.equal(paging.tryoutButton, playable.has(paging.skinId));
  for (const expected of [true, false]) {
    const index = cards.findIndex(card => card.play === expected);
    if (index < 0 && !expected) continue;
    assert.ok(index >= 0, '至少应有一款已核对的试玩皮肤');
    const entry = await evaluate(`(()=>{
      document.querySelector('#guideClose').click();
      document.querySelectorAll('article.card')[${index}].querySelector('[data-open-artwork]').click();
      return {id:document.querySelector('#guideModal').dataset.skinId, play:!document.querySelector('#viewerPlay').hidden};
    })()`);
    assert.deepEqual(entry, cards[index]);
  }
  paging.playableCount = cards.filter(card => card.play).length;
  await evaluate("document.querySelector('#guideClose').click()");
  await until(()=>evaluate("document.querySelector('#guideModal').hidden && !document.body.classList.contains('guide-open')"),'大图已关闭');
  await evaluate("document.querySelector('#desktop-settings').click()");
  assert.equal(await evaluate("document.querySelector('#desktop-settings-dialog').open"),true);
  assert.equal(await evaluate("document.getElementById('desktop-program').closest('.desktop-row').hidden"),!currentState().programUpdates);
  await evaluate("document.querySelector('#desktop-settings-dialog [data-close]').click();document.querySelector('#desktop-details').click()");
  assert.equal(await evaluate("document.querySelector('#desktop-log-dialog').open"),true);
  await evaluate("document.querySelector('#desktop-log-dialog [data-close]').click()");
  let synchronization;
  if(liveSync){
    const reloaded = new Promise(resolve=>window.webContents.once('did-finish-load',resolve));
    await evaluate("document.querySelector('#desktop-sync').click()");
    await until(()=>currentState().job.phase==='running','软件内开始同步');
    assert.equal(await evaluate("document.querySelector('#desktop-sync').disabled"),true);
    const duplicate = await evaluate("window.l2dDesktop.start('sync')");
    assert.equal(duplicate.busy,true);
    await until(()=>currentState().job.phase!=='running','真实云端同步',120000);
    synchronization = currentState().job;
    assert.equal(synchronization.phase,'success',JSON.stringify(synchronization));
    await Promise.race([reloaded,wait(15000).then(()=>{throw new Error('同步后的页面未完成重载');})]);
    await until(()=>evaluate("document.documentElement.dataset.desktopReady === 'true' && !document.querySelector('#desktop-sync').disabled"),'同步后刷新');
  }
  const final = await evaluate("({cards:document.querySelectorAll('article.card').length,message:document.querySelector('#desktop-message').textContent,ready:document.documentElement.dataset.desktopReady})");
  assert.equal(final.cards,currentState().total);
  await until(()=>evaluate(`(()=>{
    const grid=document.querySelector('#grid'), bounds=grid.getBoundingClientRect();
    const visible=[...grid.querySelectorAll('img.thumb')].filter(image=>{
      const r=image.getBoundingClientRect();
      return r.width>0&&r.top<bounds.bottom&&r.bottom>bounds.top;
    });
    return visible.length>0&&getComputedStyle(grid).opacity==='1'&&visible.every(image=>image.complete&&image.naturalWidth>0);
  })()`),'首屏图片加载');
  await until(()=>evaluate("document.querySelector('.desktop-brand img').complete && document.querySelector('.desktop-brand img').naturalWidth>0"),'应用图标');
  await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
  const verification=path.join(libraryRoot,'verification'); fs.mkdirSync(verification,{recursive:true});
  const capture = await window.webContents.capturePage();
  fs.writeFileSync(path.join(verification,'desktop-preview.png'),capture.toPNG());
  const runtime = {platform:process.platform, arch:process.arch, electron:process.versions.electron, packaged:require('electron').app.isPackaged, liveSync};
  const report={status:'passed',testedAt:new Date().toISOString(),execution:'Native Electron BrowserWindow',runtime,initial,original,guide,paging,settingsAndLogsOpened:true,synchronization,final,consoleErrors:errors,screenshot:'verification/desktop-preview.png'};
  assert.equal(errors.length,0,JSON.stringify(errors));
  fs.writeFileSync(path.join(verification,'desktop-acceptance.json'),JSON.stringify(report,null,2)+'\n');
};
