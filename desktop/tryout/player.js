(() => {
  'use strict';
  const api=window.l2dTryout, $=id=>document.getElementById(id);
  document.body.classList.toggle('mac',api.isMac);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ICONS={
    back:'<path d="M10 6l-6 6 6 6M4 12h16"/>',swap:'<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
    left:'<path d="M14.5 5l-7 7 7 7"/>',right:'<path d="M9.5 5l7 7-7 7"/>',
    star:'<path class="star" d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
    mute:'<path d="M4 9.5h3l4-3.5v12l-4-3.5H4z"/><path d="M16 9.5l4.5 5M20.5 9.5l-4.5 5"/>',
    sound:'<path d="M4 9.5h3l4-3.5v12l-4-3.5H4z"/><path d="M15 9a4.2 4.2 0 010 6M17.6 6.4a8 8 0 010 11.2"/>',
    panel:'<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 4.5v15"/>',
    sharpen:'<path d="M10.5 3.5l1.8 4.9 4.9 1.8-4.9 1.8-1.8 4.9-1.8-4.9-4.9-1.8 4.9-1.8z"/><path d="M18 14.5v5M15.5 17h5"/>',
    reload:'<path d="M19.5 12a7.5 7.5 0 11-2.2-5.3"/><path d="M19.6 4.3v4.2h-4.2"/>',
    video:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.3v5.4l4.6-2.7z" fill="currentColor" stroke="none"/>',
    ext:'<path d="M13.5 5H19v5.5M19 5l-8 8"/><path d="M17 14.5V18a1 1 0 01-1 1H6a1 1 0 01-1-1V8a1 1 0 011-1h3.5"/>',
    search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',close:'<path d="M6 6l12 12M18 6L6 18"/>',
    warn:'<path d="M12 4l9 15.5H3z"/><path d="M12 10v4.5M12 17.2v.3"/>'
  };
  const icon=name=>`<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  for(const node of document.querySelectorAll('[data-icon]'))node.insertAdjacentHTML('afterbegin',icon(node.dataset.icon));


  GalleryView.installTooltips();

  let samples=[], availability=[], favorites=null, current, switching=false, closing=false, currentPhase='idle', favoritesOnly=false;
  const RECENT_KEY='l2d-tryout-recent', RECENT_MAX=8;
  // A disabled or full browser store must not prevent the model from opening.
  function read(key){try{return localStorage.getItem(key);}catch{return null;}}
  function store(key,value){try{localStorage.setItem(key,value);}catch{/* optional preferences */}}
  function recentIds(){
    try{
      const value=JSON.parse(read(RECENT_KEY));
      return Array.isArray(value)?[...new Set(value.filter(id=>typeof id==='string'))].slice(0,RECENT_MAX):[];
    }catch{return [];}
  }
  const remember=id=>store(RECENT_KEY,JSON.stringify([id,...recentIds().filter(x=>x!==id)].slice(0,RECENT_MAX)));
  const resource=relative=>'l2d://gallery/'+relative.split('/').map(encodeURIComponent).join('/');
  // Small card pictures are made by the app on first use (desktop/thumbs.cjs).
  const thumb=row=>resource('thumbs/'+row.artworkPath);
  // Audio and progress events can repeat without changing the live region.
  function setMessage(text, detail=text) {
    const message=$('state-message');
    if(message.textContent!==text)message.textContent=text;
    if((message.getAttribute('title')??message.dataset.tip)!==detail)message.title=detail;
  }
  function showError(error) { setMessage(error.message||String(error));document.body.dataset.phase='error'; }

  // The site's own left column (actions / parameters / parts) inside the model view.
  let actionsCollapsed=read('l2d-actions-collapsed')==='1';
  const renderActionsToggle=()=>{const label=actionsCollapsed?'展开动作栏':'收起动作栏';$('toggle-actions').title=label;$('toggle-actions').setAttribute('aria-label',label);$('toggle-actions').setAttribute('aria-pressed',String(actionsCollapsed));};
  $('toggle-actions').addEventListener('click',()=>{actionsCollapsed=!actionsCollapsed;store('l2d-actions-collapsed',actionsCollapsed?'1':'0');renderActionsToggle();api.panel(actionsCollapsed).catch(showError);});
  // Optional light sharpening of the model, off by default; remembered like the action column.
  let sharpen=read('l2d-sharpen')==='1';
  const renderSharpen=()=>{const label=sharpen?'关闭画面锐化':'开启画面锐化';$('sharpen').title=label;$('sharpen').setAttribute('aria-label',label);$('sharpen').setAttribute('aria-pressed',String(sharpen));};
  $('sharpen').addEventListener('click',()=>{sharpen=!sharpen;store('l2d-sharpen',sharpen?'1':'0');renderSharpen();api.sharpen(sharpen).catch(showError);});

  // The model is a separate view over the page, so it is hidden while the picker is open.
  const picker=$('skin-picker');
  $('choose-skin').addEventListener('click',async()=>{try{await api.occlude(true);renderPicker();picker.showModal();$('skin-search').focus();}catch(e){showError(e);}});
  function closePicker(){
    if(!picker.open||picker.classList.contains('closing'))return;
    picker.classList.add('closing');
    setTimeout(()=>{picker.classList.remove('closing');picker.close();},reduced?0:180);
  }
  $('close-picker').addEventListener('click',closePicker);
  picker.addEventListener('cancel',event=>{event.preventDefault();closePicker();});
  picker.addEventListener('click',event=>{if(event.target===picker)closePicker();});
  picker.addEventListener('close',()=>api.occlude(false).catch(showError));

  function choice(row) {
    const playable=row.status==='playable';
    const b=document.createElement('button');b.type='button';b.className='sample-choice';b.dataset.skinId=row.id;b.dataset.status=row.status;
    b.setAttribute('aria-label',`${playable?'试玩':'暂不能试玩'}：${row.character}「${row.name}」`);
    const img=document.createElement('img');img.src=thumb(row);img.alt='';img.loading='lazy';img.decoding='async';
    const text=document.createElement('span'),title=document.createElement('strong'),sub=document.createElement('small');text.className='cap';
    title.textContent=row.character;sub.textContent=row.name;b.title=`${row.character}「${row.name}」 · ${row.type} · ${row.releaseDate}`;
    text.append(title,sub);
    if(!playable){const reason=document.createElement('small');reason.className='match-reason';reason.textContent=row.status==='no-model'?'网站上暂无 Live2D 模型':`试玩模型待核对${row.reason?`：${row.reason}`:''}`;text.append(reason);}
    b.append(img,text);
    refreshChoice(b,row);
    if(playable)b.addEventListener('click',()=>{picker.close();selectSample(row.id);});
    return b;
  }
  function refreshChoice(button,row){
    const disabled=row.status!=='playable'||switching,pressed=String(row.id===current?.id);
    if(button.disabled!==disabled) button.disabled=disabled;
    if(button.getAttribute('aria-pressed')!==pressed) button.setAttribute('aria-pressed',pressed);
    const star=button.querySelector('.mark');
    if(!favorites?.has(row.id)) star?.remove();
    else if(!star){
      const mark=document.createElement('span');mark.className='mark on';mark.innerHTML=icon('star');button.append(mark);
    }
  }
  const choices=GalleryView.createList($('samples'),choice,refreshChoice);
  const recentChoices=GalleryView.createList($('recent-list'),choice,refreshChoice);
  const byId=new Map();
  let matchesSearch=GalleryView.searchIndex([]);
  const byName=new Intl.Collator('zh-CN').compare;
  const newest=(a,b)=>b.releaseDate.localeCompare(a.releaseDate)||byName(a.character,b.character);
  function renderPicker() {
    const query=$('skin-search').value.trim(), year=$('skin-year').value;
    const matches=matchesSearch(query);
    const rows=availability.filter(s=>(year==='all'||s.releaseDate.startsWith(year+'-'))&&(!favoritesOnly||favorites?.has(s.id))&&matches(s));
    choices.update(rows);
    const recent=query||year!=='all'||favoritesOnly?[]:recentIds().map(id=>byId.get(id)).filter(s=>s?.status==='playable');
    $('recent-box').hidden=!recent.length;
    recentChoices.update(recent);
    $('picker-count').textContent=query||year!=='all'||favoritesOnly?`找到 ${rows.length} 款`:`全部 ${rows.length} 款，从新到旧`;$('picker-empty').hidden=rows.length>0;
    $('picker-favorites').hidden=!favorites;$('picker-favorites').setAttribute('aria-pressed',String(favoritesOnly));
  }
  $('skin-search').addEventListener('input',event=>{if(!event.isComposing)renderPicker();});
  $('skin-search').addEventListener('compositionend',renderPicker);
  // Enter plays the first match (not while an input method is still composing the text).
  $('skin-search').addEventListener('keydown',event=>{
    if(event.key!=='Enter'||event.isComposing||event.keyCode===229||!$('skin-search').value.trim())return;
    const first=$('samples').querySelector('.sample-choice:not(:disabled)');
    if(first){event.preventDefault();first.click();}
  });
  $('skin-year').addEventListener('change',renderPicker);
  $('picker-favorites').addEventListener('click',()=>{favoritesOnly=!favoritesOnly;renderPicker();});
  let boundsFrame=0;
  function sendBounds(){
    if(boundsFrame)return;
    boundsFrame=requestAnimationFrame(()=>{
      boundsFrame=0;
      const rect=$('stage').getBoundingClientRect();
      api.bounds({x:rect.left+1,y:rect.top+1,width:rect.width-2,height:rect.height-2}).catch(showError);
    });
  }
  new ResizeObserver(sendBounds).observe($('stage'));window.addEventListener('resize',sendBounds);

  const FAILURES={
    'site-down':{title:'l2d.su 网站暂时无法访问',detail:'在线模型由 l2d.su 提供，现在是这个网站连不上或出错，不是本程序的故障。图鉴和原图仍可正常使用；可以稍后点“重新尝试”，或“在浏览器打开”确认网站状态。'},
    offline:{title:'电脑似乎没有联网',detail:'试玩需要联网。图鉴里已下载的原图仍可离线查看；联网后点“重新尝试”。'}
  };
  function renderState(state) {
    if(state.sampleId&&current&&state.sampleId!==current.id)return;
    currentPhase=state.phase;document.body.dataset.phase=state.phase;
    const failed=state.phase==='error';
    // A whole-site outage or a missing network is not this program failing: say so plainly.
    // Anything else is this one model failing while the site itself answers.
    const failure=failed?(FAILURES[state.reason]||{title:'这款模型暂时没能打开',detail:state.message}):null;
    setMessage(state.phase==='ready'?'可以开始试玩':failure?failure.title:state.message||'',state.message||'');
    const elapsed=state.phase==='ready'?`${(state.readyMs/1000).toFixed(1)} 秒`:!failed&&state.elapsedMs?`已等待 ${Math.floor(state.elapsedMs/1000)} 秒`:'';
    if($('elapsed').textContent!==elapsed)$('elapsed').textContent=elapsed;
    $('placeholder').hidden=state.phase==='ready';
    $('spinner').hidden=failed;$('failure-actions').hidden=!failed;$('failure-icon').hidden=!failed;
    const percent=/(\d{1,3})\s*%/.exec(state.message||'');
    $('spinner').classList.toggle('unknown',!percent);$('progress-bar').style.transform=percent?`scaleX(${Math.min(100,Number(percent[1]))/100})`:'';
    $('placeholder-title').textContent=failure?failure.title:'正在准备互动模型';
    $('placeholder-message').textContent=failure?failure.detail:'一般需要 5～15 秒，取决于网络。';
    $('stage').dataset.reason=failed&&state.reason||'';
    const muted=Boolean(state.muted),label=muted?'取消静音':'静音',mute=$('mute');
    if(!mute.firstElementChild||mute.getAttribute('aria-pressed')!==String(muted)){
      mute.setAttribute('aria-pressed',String(muted));mute.title=label;mute.setAttribute('aria-label',label);
      mute.innerHTML=icon(muted?'mute':'sound');
    }
    $('stage').dataset.state=state.phase;
  }
  // Dual-form skins: Live2D opens first; the Spine form is the same skin.
  function renderForms(target,active) {
    const box=$('form-switch');box.replaceChildren();
    const forms=target.forms||[];box.hidden=forms.length<2;
    forms.forEach((form,index)=>{
      const b=document.createElement('button');b.type='button';b.disabled=switching;b.dataset.formIndex=String(index);b.textContent=form.label;
      b.setAttribute('aria-pressed',String(index===active));b.setAttribute('aria-label',`切换到${form.label}形态`);
      b.addEventListener('click',async()=>{if(switching||b.getAttribute('aria-pressed')==='true'&&currentPhase!=='error')return;setSwitching(true);
        try{renderState({phase:'connecting',sampleId:target.id,message:`正在切换到${form.label}…`,elapsedMs:0});await api.form(index);
          for(const x of box.children)x.setAttribute('aria-pressed',String(x===b));}
        catch(e){showError(e);}finally{setSwitching(false);}});
      box.append(b);
    });
  }
  function renderFavorite() {
    const button=$('favorite');button.hidden=!favorites||!current;if(button.hidden)return;
    const on=favorites.has(current.id),label=on?'取消收藏':'收藏';
    button.setAttribute('aria-pressed',String(on));button.title=label;button.setAttribute('aria-label',label);
  }
  function refreshFavorites(ids){
    if(!favorites||!Array.isArray(ids))return;
    $('favorite-warning').textContent='';
    favorites=new Set(ids);renderFavorite();
    if(picker.open)renderPicker();
  }
  // A disk error leaves the model running and the last saved star intact.
  const saveFavorite=GalleryView.favoriteWriter((id,on)=>api.setFavorite(id,on),refreshFavorites,()=>{
    $('favorite-warning').textContent='收藏未保存，请重试';
  });
  $('favorite').addEventListener('click',()=>{
    if(favorites&&current)saveFavorite(current.id,!favorites.has(current.id));
  });
  // Previous / next skin in release order, newest first.
  const neighbour=delta=>samples[samples.indexOf(current)+delta];
  const renderNeighbours=()=>{$('prev-skin').disabled=switching||!neighbour(-1);$('next-skin').disabled=switching||!neighbour(1);};
  // The gallery can send another selection while a previous model or form
  // is opening. Finish the current switch, then show the latest request.
  let queuedSkin=null;
  function setSwitching(value){
    switching=value;
    $('choose-skin').disabled=value;
    for(const button of $('form-switch').children)button.disabled=value;
    renderNeighbours();
    if(!value&&queuedSkin){
      const next=queuedSkin;queuedSkin=null;
      void selectSample(next);
    }
  }
  $('prev-skin').addEventListener('click',()=>{const next=neighbour(-1);if(next)selectSample(next.id);});
  $('next-skin').addEventListener('click',()=>{const next=neighbour(1);if(next)selectSample(next.id);});
  async function selectSample(id,initial=false) {
    if(switching||(!initial&&current?.id===id))return;
    setSwitching(true);
    try {
      const target=samples.find(s=>s.id===id);if(!target)throw new Error('找不到这款皮肤');
      current=target;document.body.dataset.skinId=id;remember(id);
      $('selected-art').src=thumb(target);$('selected-title').textContent=target.character;$('selected-meta').textContent=`${target.name} · ${target.type}`;
      document.title=`${target.character}「${target.name}」 · L2D 试玩台`;
      $('loading-art').src=resource(target.artworkPath);$('stage-bg').style.backgroundImage=`url("${thumb(target)}")`;
      renderForms(target,0);renderFavorite();
      renderState({phase:'connecting',sampleId:id,message:'正在连接在线模型…',elapsedMs:0});
      await api.select(id);sendBounds();
    }catch(error){showError(error);}finally{setSwitching(false);}
  }
  const retry=()=>api.retry().catch(showError);
  $('retry').addEventListener('click',retry);$('stage-retry').addEventListener('click',retry);
  for(const id of ['open-browser','stage-browser'])$(id).addEventListener('click',()=>api.browser().catch(showError));
  $('search-guide').addEventListener('click',()=>api.search().catch(showError));
  $('mute').addEventListener('click',()=>api.mute($('mute').getAttribute('aria-pressed')!=='true').catch(showError));

  // "返回图鉴" hides this page and the model; the model stays loaded for the next visit.
  async function close() {
    if(closing)return;closing=true;
    try{await api.occlude(true);document.body.classList.add('leaving');await new Promise(resolve=>setTimeout(resolve,reduced?0:200));await api.close();}
    catch(e){showError(e);}finally{closing=false;}
  }
  const enter=()=>{document.body.classList.remove('leaving');document.body.classList.add('entering');requestAnimationFrame(()=>requestAnimationFrame(()=>document.body.classList.remove('entering')));};
  $('back-gallery').addEventListener('click',close);
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!picker.open&&!event.defaultPrevented)close();});
  api.onShown(()=>{enter();if(!picker.open)api.occlude(false).catch(showError);sendBounds();});
  api.onState(renderState);
  api.onSelect(id=>{
    if(switching||!current)queuedSkin=id;
    else selectSample(id);
  });
  api.onFavorites(refreshFavorites);
  renderState({phase:'connecting',message:'正在准备试玩台…',elapsedMs:0});
  function updateCatalog(data){
    for(const list of [choices,recentChoices]){ list.update([]); list.nodes.clear(); }
    byId.clear();
    // Newest first: the order of the picker and of the previous / next buttons.
    samples=[...data.samples].sort(newest);
    availability=[...data.availability].sort((a,b)=>Number(b.status==='playable')-Number(a.status==='playable')||newest(a,b));
    for(const row of availability) byId.set(row.id,row);
    matchesSearch=GalleryView.searchIndex(availability);
    if(current)current=samples.find(s=>s.id===current.id);
    const yearSelect=$('skin-year'), selectedYear=yearSelect.value;
    yearSelect.replaceChildren(yearSelect.options[0]);
    const years=[...new Set(availability.map(s=>s.releaseDate.slice(0,4)))].sort().reverse();
    for(const year of years){const option=document.createElement('option');option.value=year;option.textContent=year;$('skin-year').append(option);}
    if(years.includes(selectedYear))yearSelect.value=selectedYear;
    const waiting=availability.length-samples.length;
    $('mapping-summary').textContent=`共 ${samples.length} 款可试玩${waiting?`，${waiting} 款暂不能试玩`:''}`;
    if(current)renderNeighbours();
    if(picker.open)renderPicker();
  }
  api.onCatalog(updateCatalog);
  api.init().then(async data=>{
    favorites=Array.isArray(data.favorites)?new Set(data.favorites):null;
    if(!availability.length)updateCatalog(data);
    renderActionsToggle();renderSharpen();await api.panel(actionsCollapsed);await api.sharpen(sharpen);
    enter();
    const initial=queuedSkin||data.selectedId;
    queuedSkin=null;
    await selectSample(initial,true);document.documentElement.dataset.tryoutReady='true';
  }).catch(showError);
})();
