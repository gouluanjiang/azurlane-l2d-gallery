// Classic script so the same helpers work over file:// and in both desktop views.
globalThis.GalleryView = (() => {
  const normalize = value => value.normalize('NFKC').trim().toLocaleLowerCase('zh-CN');

  function searchIndex(skins) {
    const text = new Map(skins.map(skin => [skin.id, normalize(skin.character + ' ' + skin.name)]));
    return input => {
      const terms = normalize(input).split(/\s+/).filter(Boolean);
      return skin => terms.every(term => text.get(skin.id).includes(term));
    };
  }

  // Each list owns one node per skin. A stable row keeps its image, event
  // handlers and focus, even when siblings are filtered out or restored.
  function createList(container, create, refresh) {
    const nodes = new Map();
    let visible = new Set();
    function update(rows) {
      const keep = new Set(rows.map(row => row.id));
      for (const id of visible) if (!keep.has(id)) nodes.get(id).remove();
      let cursor = container.firstElementChild;
      for (const [index, row] of rows.entries()) {
        let node = nodes.get(row.id);
        if (!node) {
          node = create(row, index);
          nodes.set(row.id, node);
        } else {
          refresh(node, row, index);
        }
        if (node === cursor) cursor = cursor.nextElementSibling;
        else container.insertBefore(node, cursor);
      }
      visible = keep;
    }
    return { nodes, update };
  }

  // Each save returns the complete favorite set. Apply snapshots in order,
  // leaving the visible list intact on a failed write or a repeated click.
  function favoriteWriter(save, apply, onError) {
    const pending = new Set();
    let tail = Promise.resolve();
    return (id, on) => {
      if (pending.has(id)) return tail;
      pending.add(id);
      tail = tail
        .then(() => save(id, on))
        .then(apply)
        .catch(onError)
        .finally(() => pending.delete(id));
      return tail;
    };
  }

  function cardIndex(key, index, columns, count) {
    switch (key) {
      case 'ArrowLeft':
        return index - 1;
      case 'ArrowRight':
        return index + 1;
      case 'ArrowUp':
        return index - columns;
      case 'ArrowDown':
        return index + columns;
      case 'Home':
        return 0;
      case 'End':
        return count - 1;
      default:
        return null;
    }
  }
  // Zoom 1 always fits the stage. On resize retain an explicit zoom's
  // rendered pixel width until the new minimum scale overtakes it.
  function artworkFrame(natural, stageW, stageH, keepWidth = 0) {
    const scale = Math.min(Math.max(1, stageW - 16) / natural.w, Math.max(1, stageH - 16) / natural.h, 1);
    const w = natural.w * scale,
      h = natural.h * scale;
    return { w, h, stageW, stageH, zoom: Math.max(1, Math.min(keepWidth / w, 3 / scale)) };
  }

  function clampPan(offset, extent, stage) {
    const limit = (extent - stage) / 2;
    if (limit <= 0) return 0;
    return Math.max(-limit, Math.min(limit, offset));
  }

  // Keep the same image point below the cursor or the moving pinch midpoint.
  function zoomPan(start, zoom, point = start) {
    const ratio = zoom / start.zoom;
    return {
      panX: point.x + (start.panX - start.x) * ratio,
      panY: point.y + (start.panY - start.y) * ratio
    };
  }

  // Both views accept plain title attributes, including dynamically created
  // controls. Watch for changes only while a tooltip is pending or visible.
  function installTooltips() {
    const tip = document.createElement('div');
    tip.className = 'tip';
    tip.setAttribute('role', 'tooltip');
    document.body.append(tip);
    let target = null,
      timer = 0;
    function hide() {
      clearTimeout(timer);
      observer.disconnect();
      target = null;
      tip.classList.remove('show');
    }
    function adopt() {
      const text = target.getAttribute('title');
      if (text === null) return;
      target.removeAttribute('title');
      if (text) target.dataset.tip = text;
      else delete target.dataset.tip;
    }
    function paint() {
      const text = target?.dataset.tip;
      if (!text || !target.isConnected || !target.getClientRects().length) return hide();
      const key = /^(.*?)（([^（）]{1,12})）$/.exec(text);
      tip.textContent = key ? key[1] : text;
      if (key) {
        const kbd = document.createElement('kbd');
        kbd.textContent = key[2];
        tip.append(kbd);
      }
      const box = target.getBoundingClientRect(),
        width = tip.offsetWidth,
        height = tip.offsetHeight;
      const center = box.left + box.width / 2;
      // In the tryout toolbar stay to the side, clear of the native model view.
      const side = target.closest('.topbar');
      const x = side ? (center < innerWidth / 2 ? box.right + 10 : box.left - width - 10) : center - width / 2;
      const y = side
        ? box.top + (box.height - height) / 2
        : box.top - height - 9 >= 6
          ? box.top - height - 9
          : box.bottom + 9;
      const clamp = (value, max) => Math.round(Math.max(8, Math.min(max - 8, value)));
      tip.style.transition = tip.classList.contains('show') ? '' : 'opacity .16s ease';
      tip.style.transform =
        'translate(' + clamp(x, innerWidth - width) + 'px,' + clamp(y, innerHeight - height) + 'px)';
      tip.classList.add('show');
    }
    const observer = new MutationObserver(() => {
      if (!target?.isConnected || target.closest('[hidden]')) return hide();
      if (target.hasAttribute('title')) {
        adopt();
        if (tip.classList.contains('show')) paint();
      }
    });
    function show(event) {
      const node = event.target instanceof Element ? event.target.closest('[title],[data-tip]') : null;
      if (node === target) return;
      const delay = tip.classList.contains('show') ? 60 : 380;
      hide();
      if (!node || (event.type === 'focusin' && !node.matches(':focus-visible'))) return;
      target = node;
      adopt();
      observer.observe(document.body, { subtree: true, childList: true, attributeFilter: ['title', 'hidden'] });
      timer = setTimeout(paint, delay);
    }
    document.addEventListener('pointerover', show);
    document.addEventListener('focusin', show);
    for (const event of ['focusout', 'pointerdown', 'keydown', 'scroll']) document.addEventListener(event, hide, true);
    document.documentElement.addEventListener('pointerleave', hide);
    window.addEventListener('blur', hide);
  }
  return { searchIndex, createList, cardIndex, favoriteWriter, installTooltips, artworkFrame, clampPan, zoomPan };
})();
