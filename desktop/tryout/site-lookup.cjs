// Finds l2d.su online IDs for gallery skins through the site's own UI: its ship
// search, the costume tiles (name and Live2D / Live2D+ / Spine tag) and the
// model label shown after a tile is opened. The site's catalog files are
// encrypted; they are neither read nor decoded here.

// Names differ in spacing, quotes, accents and full-width punctuation between the WIKI and the site
// (甜蜜夏日 / “甜蜜”夏日, Loisirsbalneaires / Loisirs balnéaires).
function normalizeName(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .normalize('NFKC')
    .replace(/[\s　"'“”‘’「」『』]+/g, '')
    .replace(/[·•・]/g, '·')
    .replace(/[～〜]/g, '~')
    .toLowerCase();
}

function titleMatches(title, skin, norm = normalizeName) {
  const parts = /^(.*?)\s*·\s*「(.*)」\s*(?:[-–—]|$)/.exec(title || '');
  return !!parts && norm(parts[1]) === norm(skin.character) && norm(parts[2]) === norm(skin.name);
}

// Serialized into the page with both pure matching helpers.
async function lookupInPage(query, norm = normalizeName, matches = titleMatches) {
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const label = () => {
    const button = document.querySelector('.model-settings-inline');
    const text = button?.querySelector('.skin-title-metadata')?.textContent || button?.textContent || '';
    return /\b(Live2D\+?|Spine)\s*#(\d{5,8})(?!\d)/i.exec(text);
  };
  const TILE = '.ship-skin-tile, .resource-costume-tile';
  const list = () => document.querySelector('nav[aria-label="舰船列表"]');
  // Avatar placeholders and alternate names can precede/follow the actual ship name.
  // When the model panel is open, the list stays mounted but innerText can be empty.
  const matchingShips = () =>
    [...(list()?.querySelectorAll('button') || [])].filter(button => {
      if (!/#\d+/.test(button.textContent)) return false;
      const name =
        button.querySelector('.name-with-censored > span:first-child')?.textContent ||
        button.querySelector('strong')?.textContent ||
        button.innerText.trim().split(/\s+/)[0];
      return norm(name) === norm(query.character);
    });
  const tiles = () =>
    [...document.querySelectorAll(TILE)].filter(
      tile => norm(tile.getAttribute('title') || tile.querySelector('strong')?.textContent) === norm(query.name)
    );
  async function until(check, ms) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const value = check();
      if (value) return value;
      await sleep(150);
    }
    return null;
  }
  async function showList() {
    if (list()) return true;
    document.querySelector('.model-settings-inline')?.click();
    return Boolean(await until(list, 3000));
  }
  const out = { character: query.character, name: query.name, ships: [], candidates: [] };
  if (!(await showList())) return { ...out, error: 'SHIP_LIST_NOT_FOUND' };
  // Initial page hydration can replace the search input or reset its filter.
  for (const delay of [1500, 4500]) {
    const input = document.querySelector('input[aria-label="搜索"]');
    if (!input) return { ...out, error: 'SEARCH_NOT_FOUND' };
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    if (input.value === query.character) {
      set.call(input, '');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await sleep(150);
    }
    set.call(input, query.character);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    if (await until(() => matchingShips().length, delay)) break;
  }
  const ships = matchingShips();
  out.ships = ships.map(b => b.textContent.replace(/\s+/g, ' ').slice(0, 80));
  if (ships.length > 1) return { ...out, error: '同名舰船不唯一' };
  if (!ships.length) return out;
  async function expand() {
    if (!(await showList())) return false;
    const ship = matchingShips()[0];
    if (!ship) return false;
    if (ship.getAttribute('aria-expanded') !== 'true') ship.click();
    await sleep(300);
    return Boolean(await until(() => document.querySelector(TILE), 5000));
  }
  if (!(await expand())) return { ...out, error: '换装列表未就绪' };
  const count = tiles().length;
  for (let i = 0; i < count; i++) {
    if (i && !tiles().length && !(await expand())) return { ...out, error: '换装列表已关闭' };
    const tile = tiles()[i];
    if (!tile) return { ...out, error: '换装列表发生变化' };
    const tagText = tile.querySelector('.resource-costume-tags')?.textContent || tile.innerText || tile.textContent;
    const tag = /(Live2D\+?|Spine)\s*$/i.exec(tagText)?.[1] || '';
    const previousId = label()?.[2];
    const selected = tile.getAttribute('aria-pressed') === 'true';
    tile.click();
    const model = await until(() => {
      const m = label();
      if (!m || (!selected && m[2] === previousId) || !matches(document.title, query, norm)) return null;
      if (!['/azurlane/skins/', '/cn/skins/'].some(prefix => location.pathname === prefix + m[2] + '/')) return null;
      if (tag && /^spine$/i.test(tag) !== /^spine$/i.test(m[1])) return null;
      return m;
    }, 8000);
    if (!model) return { ...out, error: '模型编号、标题或页面地址未能核实' };
    const live = !/^spine$/i.test(model[1]);
    out.candidates.push({
      onlineId: model[2],
      dynamicType: live ? 'live2d' : 'spine',
      isLive2d: live,
      isLive2dPlus: live && (model[1].endsWith('+') || tag.endsWith('+')),
      tileTag: tag,
      title: document.title
    });
  }
  return out;
}

// Turns one lookup into a mapping record, or a review reason when it is not exact.
function recordFrom(skin, result, verifiedAt) {
  const base = { id: skin.id, character: skin.character, name: skin.name, type: skin.type };
  if (result.error) return { ...base, status: 'review', reason: `网站查找失败：${result.error}`, candidates: [] };
  const good = result.candidates.filter(c => /^\d{5,8}$/.test(c?.onlineId) && titleMatches(c.title, skin));
  const live = good.filter(c => c.dynamicType === 'live2d'),
    spine = good.filter(c => c.dynamicType === 'spine');
  const candidates = [...live, ...spine].map(c => ({
    character: skin.character,
    name: skin.name,
    onlineId: c.onlineId,
    dynamicType: c.dynamicType,
    isLive2d: c.isLive2d,
    isLive2dPlus: c.isLive2dPlus
  }));
  if (!result.ships.length) return { ...base, status: 'review', reason: '网站上没有找到同名舰船', candidates };
  if (!result.candidates.length)
    return {
      ...base,
      status: 'review',
      reason: '网站上有这艘舰船，但没有同名皮肤（可能尚未上线或名称写法不同）',
      candidates
    };
  if (good.length !== result.candidates.length || new Set(good.map(c => c.onlineId)).size !== good.length)
    return { ...base, status: 'review', reason: '模型编号或换装名称未能唯一核实', candidates };
  if (live.length !== 1 || spine.length > 1)
    return {
      ...base,
      status: 'review',
      reason: live.length ? '网站上同名皮肤对应多个模型，需人工确认' : '网站上没有该皮肤的 Live2D 模型',
      candidates
    };
  if (skin.type === '双形态' && !spine.length)
    return {
      ...base,
      status: 'matched',
      reason: `网站逐页查找一致（${verifiedAt}）；本地标为双形态，网站只提供 Live2D`,
      candidates
    };
  return { ...base, status: 'matched', reason: `网站逐页查找一致（${verifiedAt}）`, candidates };
}

module.exports = {
  normalizeName,
  lookupInPage,
  recordFrom,
  lookupScript: query =>
    `(${lookupInPage.toString()})(${JSON.stringify({ character: query.character, name: query.name })},${normalizeName.toString()},${titleMatches.toString()})`
};
