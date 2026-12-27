import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import lookup from '../desktop/tryout/site-lookup.cjs';

const skin = { id: 'azl-test', character: '阿尔萨斯', name: '受缚的幻梦', type: '双形态' };
// Replay only the public search UI. In model mode Chromium returns blank innerText
// for the ship list even though the text nodes and buttons are still mounted.
async function replay({ legacy = false, hidden = false, oldTitle = false, wrongPath = false, stale = false } = {}) {
  let time = 0,
    expanded = false;
  const document = { title: '瑟堡 ·「 旧换装」- 碧蓝航线' };
  const location = { pathname: '/azurlane/skins/818011/' };
  const label = {
    textContent: 'LIVE2D #818011',
    querySelector() {
      return null;
    }
  };
  const text = textContent => ({ textContent });
  const ship = {
    innerText: hidden ? '' : legacy ? '阿尔萨斯\n#80503' : '阿尔\n阿尔萨斯\n别名\n#80503',
    textContent: '阿尔阿尔萨斯别名#80503',
    querySelector: sel =>
      sel.includes('name-with-censored') ? text('阿尔萨斯') : sel === 'strong' ? text('阿尔萨斯别名') : null,
    getAttribute: () => String(expanded),
    click() {
      expanded = true;
    }
  };
  const costumes = ['Live2D', 'Spine'].map((tag, i) => ({
    innerText: hidden ? '' : skin.name + '\n' + tag,
    textContent: skin.name + tag,
    getAttribute: key => (key === 'title' && legacy ? skin.name : null),
    querySelector: sel =>
      legacy ? null : sel === 'strong' ? text(skin.name) : sel.includes('costume-tags') ? text(tag) : null,
    click() {
      if (stale) return;
      const id = String(805033 + i);
      label.textContent = (legacy ? tag.toUpperCase() : tag) + ' #' + id + skin.name + skin.character;
      location.pathname = '/azurlane/skins/' + (wrongPath ? '805032' : id) + '/';
      document.title = '阿尔萨斯 ·「 ' + (oldTitle ? '圣宵之鬼的微醺' : skin.name) + '」- 碧蓝航线 丨 Live2D Viewer';
    }
  }));
  class Input {
    set value(v) {
      this.term = v;
    }
    dispatchEvent() {}
  }
  const input = new Input();
  const nav = { querySelectorAll: sel => (sel === 'button' && input.term === skin.character ? [ship] : []) };
  document.querySelectorAll = sel => (expanded && sel.includes('tile') ? costumes : []);
  document.querySelector = sel =>
    sel.startsWith('nav')
      ? nav
      : sel.startsWith('input')
        ? input
        : sel === '.model-settings-inline'
          ? label
          : document.querySelectorAll(sel)[0];
  const result = await vm.runInNewContext(lookup.lookupScript(skin), {
    document,
    location,
    HTMLInputElement: Input,
    Event,
    Date: { now: () => time },
    setTimeout(fn, ms) {
      time += ms;
      fn();
    }
  });
  return lookup.recordFrom(skin, result, '2026-12-27');
}
for (const options of [{ legacy: true }, {}, { hidden: true }]) {
  test('lookup follows both forms through the serialized page script ' + JSON.stringify(options), async () => {
    const result = await replay(options);
    assert.equal(result.status, 'matched', result.reason);
    assert.deepEqual(
      Array.from(result.candidates, c => [c.onlineId, c.dynamicType]),
      [
        ['805033', 'live2d'],
        ['805034', 'spine']
      ]
    );
  });
}
test('an old title, a stale label or a different model URL is not a missing or confirmed Live2D', async () => {
  for (const options of [{ oldTitle: true }, { wrongPath: true }, { stale: true }]) {
    const result = await replay(options);
    assert.equal(result.status, 'review');
    assert.doesNotMatch(result.reason, /没有该皮肤的 Live2D/);
  }
});
test('a different costume on the same ship cannot be mapped to the new skin', () => {
  const candidate = { onlineId: '805032', dynamicType: 'live2d', title: '阿尔萨斯 ·「 圣宵之鬼的微醺」- 碧蓝航线' };
  assert.equal(lookup.recordFrom(skin, { ships: ['阿尔萨斯'], candidates: [candidate] }, 'x').status, 'review');
});
