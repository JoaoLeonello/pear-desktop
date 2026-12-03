type Entry = { el: HTMLDivElement; img: HTMLImageElement; item: Element; title: string };

export const createCoverFlow = () => {
  const SIDE_ANGLE = 62;
  const SIDE_GAP = 70;
  const STEP = 34;
  const WINDOW = 14;

  const root = document.createElement('div');
  root.className = 'jao-coverflow';
  const title = document.createElement('div');
  title.className = 'jao-coverflow-title';

  let entries: Entry[] = [];
  let center = 0;
  let observer: MutationObserver | null = null;
  let rebuildTimer: ReturnType<typeof setTimeout> | undefined;
  let video: HTMLVideoElement | null = null;

  const hiRes = (src?: string) => (src || '').replace(/=w\d+-h\d+/, '=w544-h544').replace(/\/(default|mqdefault|hqdefault)\.jpg/, '/hqdefault.jpg');

  const queueItems = () => [...document.querySelectorAll('ytmusic-player-page ytmusic-player-queue ytmusic-player-queue-item')].filter((it) => !it.closest('#counterpart-renderer'));

  const selectedIndex = (items: Element[]) => {
    const i = items.findIndex((it) => it.hasAttribute('selected'));
    return i >= 0 ? i : Math.max(0, items.findIndex((it) => it.getAttribute('play-button-state') === 'playing'));
  };

  const layout = () => {
    entries.forEach((entry, i) => {
      const d = i - center;
      const visible = Math.abs(d) <= WINDOW;
      entry.el.style.display = visible ? '' : 'none';
      if (!visible) return;
      let t: string;
      if (d === 0) {
        t = 'translateX(0) translateZ(40px) rotateY(0deg) scale(1.05)';
      } else {
        const s = Math.sign(d);
        t = `translateX(${s * SIDE_GAP + d * STEP}px) translateZ(0) rotateY(${-s * SIDE_ANGLE}deg) scale(0.9)`;
      }
      entry.el.style.transform = t;
      entry.el.style.zIndex = String(100 - Math.abs(d));
      entry.el.style.filter = d === 0 ? 'none' : `brightness(${Math.max(0.35, 0.85 - Math.abs(d) * 0.06)})`;
    });
    title.textContent = entries[center] ? entries[center].title : '';
  };

  const play = (item: Element) => {
    const target = item.querySelector('.song-info') || item;
    for (const type of ['mousedown', 'mouseup', 'click']) {
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, composed: true, view: window }));
    }
  };

  const rebuild = () => {
    const items = queueItems();
    const keep = new Map(entries.map((e) => [e.item, e] as const));
    const next = items.map((item) => {
      const img = item.querySelector<HTMLImageElement>('.left-items img');
      const src = hiRes(img && img.src);
      const name = item.querySelector('.song-title')?.textContent ?? '';
      let entry = keep.get(item);
      if (!entry) {
        const el = document.createElement('div');
        el.className = 'jao-coverflow-item';
        const im = document.createElement('img');
        el.append(im);
        const created: Entry = { el, img: im, item, title: '' };
        entry = created;
        el.addEventListener('click', () => {
          const idx = entries.indexOf(created);
          if (idx === center) play(created.item);
          else { center = idx; layout(); }
        });
      }
      if (src && entry.img.src !== src) entry.img.src = src;
      entry.title = name.trim();
      return entry;
    });
    entries.forEach((e) => { if (!next.includes(e)) e.el.remove(); });
    entries = next;
    entries.forEach((e) => { if (!e.el.isConnected) root.insertBefore(e.el, title); });
    center = selectedIndex(items);
    layout();
  };

  const scheduleRebuild = () => {
    clearTimeout(rebuildTimer);
    rebuildTimer = setTimeout(rebuild, 300);
  };

  const onWheel = (ev: WheelEvent) => {
    ev.preventDefault();
    const dir = Math.sign(ev.deltaY || ev.deltaX);
    if (!dir) return;
    center = Math.min(entries.length - 1, Math.max(0, center + dir));
    layout();
  };

  const mount = () => {
    const panel = document.querySelector('ytmusic-player-page #main-panel');
    const queue = document.querySelector('ytmusic-player-page ytmusic-player-queue');
    if (!panel || !queue) return false;
    root.append(title);
    panel.append(root);
    root.addEventListener('wheel', onWheel, { passive: false });
    observer = new MutationObserver(scheduleRebuild);
    observer.observe(queue, { childList: true, subtree: true, attributes: true, attributeFilter: ['selected', 'play-button-state', 'src'] });
    video = document.querySelector('video');
    video?.addEventListener('loadeddata', scheduleRebuild);
    rebuild();
    return true;
  };

  const unmount = () => {
    observer?.disconnect();
    clearTimeout(rebuildTimer);
    root.removeEventListener('wheel', onWheel);
    video?.removeEventListener('loadeddata', scheduleRebuild);
    root.remove();
    root.replaceChildren();
    entries = [];
  };

  return { mount, unmount, rebuild };
};
