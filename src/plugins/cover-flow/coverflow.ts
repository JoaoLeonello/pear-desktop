type Entry = { el: HTMLDivElement; img: HTMLImageElement; item: Element; title: string; artist: string };

type QueueData = {
  title?: { runs?: { text: string }[] };
  shortBylineText?: { runs?: { text: string }[] };
  thumbnail?: { thumbnails?: { url: string }[] };
};

const runsText = (r?: { runs?: { text: string }[] }) => (r?.runs ?? []).map((x) => x.text).join('');

export const createCoverFlow = () => {
  const SIDE_ANGLE = 62;
  const SIDE_GAP = 70;
  const STEP = 34;
  const WINDOW = 14;

  const root = document.createElement('div');
  root.className = 'jao-coverflow';
  const title = document.createElement('div');
  title.className = 'jao-coverflow-title';
  const name = document.createElement('div');
  const artist = document.createElement('div');
  artist.className = 'jao-coverflow-artist';
  title.append(name, artist);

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
    name.textContent = entries[center]?.title ?? '';
    artist.textContent = entries[center]?.artist ?? '';
  };

  const play = (item: Element) => {
    const target = item.querySelector('ytmusic-play-button-renderer') ?? item.querySelector('.left-items');
    for (const type of ['mousedown', 'mouseup', 'click']) {
      target?.dispatchEvent(new MouseEvent(type, { bubbles: true, composed: true, view: window }));
    }
    document.body.classList.remove('unobtrusive-player--did-play');
  };

  const rebuild = () => {
    const items = queueItems();
    const keep = new Map(entries.map((e) => [e.item, e] as const));
    const next = items.map((item) => {
      const data = (item as Element & { data?: QueueData }).data;
      const thumbs = data?.thumbnail?.thumbnails ?? [];
      const src = hiRes(thumbs[thumbs.length - 1]?.url ?? item.querySelector<HTMLImageElement>('.left-items img')?.src);
      const songName = runsText(data?.title) || (item.querySelector('.song-title')?.textContent ?? '');
      const songArtist = runsText(data?.shortBylineText) || (item.querySelector('.byline-wrapper')?.textContent ?? '');
      let entry = keep.get(item);
      if (!entry) {
        const el = document.createElement('div');
        el.className = 'jao-coverflow-item';
        const im = document.createElement('img');
        el.append(im);
        const created: Entry = { el, img: im, item, title: '', artist: '' };
        entry = created;
        el.addEventListener('click', () => {
          center = entries.indexOf(created);
          layout();
          play(created.item);
        });
      }
      if (src && !src.startsWith('data:') && entry.img.src !== src) entry.img.src = src;
      entry.title = songName.trim();
      entry.artist = songArtist.trim();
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
