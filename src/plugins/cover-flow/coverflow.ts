type Runs = { runs?: { text: string }[] };
type Thumbs = { thumbnails?: { url: string }[] };

type QueueData = {
  title?: Runs;
  shortBylineText?: Runs;
  longBylineText?: Runs;
  thumbnail?: Thumbs;
};

type ListData = {
  thumbnail?: { musicThumbnailRenderer?: { thumbnail?: Thumbs } };
  flexColumns?: { musicResponsiveListItemFlexColumnRenderer?: { text?: Runs } }[];
  playlistItemData?: { videoId?: string };
  overlay?: { musicItemThumbnailOverlayRenderer?: { content?: { musicPlayButtonRenderer?: { playNavigationEndpoint?: unknown } } } };
};

type Song = { item: Element; src: string; title: string; artist: string; current: boolean };

type Entry = { el: HTMLDivElement; img: HTMLImageElement; item: Element; title: string; artist: string; src: string; d?: number };

type Mode = 'queue' | 'related';

const runsText = (r?: Runs) => (r?.runs ?? []).map((x) => x.text).join('');

const lastThumb = (t?: Thumbs) => t?.thumbnails?.[t.thumbnails.length - 1]?.url ?? '';

const hiRes = (src: string) => src.replace(/=w\d+-h\d+/, '=w544-h544');

const PAGE = 'ytmusic-player-page';

const PLAYLIST = 'ytmusic-browse-response ytmusic-playlist-shelf-renderer';

const tabs = () => [...document.querySelectorAll<HTMLElement>(`${PAGE} tp-yt-paper-tab.tab-header`)];

const queueSongs = (): Song[] =>
  [...document.querySelectorAll(`${PAGE} ytmusic-player-queue ytmusic-player-queue-item`)]
    .filter((item) => !item.closest('#counterpart-renderer'))
    .map((item) => {
      const data = (item as Element & { data?: QueueData }).data;
      return {
        item,
        src: hiRes(lastThumb(data?.thumbnail) || (item.querySelector<HTMLImageElement>('.left-items img')?.src ?? '')),
        title: runsText(data?.title) || (item.querySelector('.song-title')?.textContent ?? ''),
        artist: runsText(data?.shortBylineText) || (item.querySelector('.byline-wrapper')?.textContent ?? ''),
        current: item.hasAttribute('selected'),
      };
    });

const currentVideoId = () =>
  (document.querySelector('#movie_player') as (Element & { getVideoData?: () => { video_id?: string } }) | null)?.getVideoData?.().video_id;

const listSongs = (selector: string): Song[] => {
  const playing = currentVideoId();
  return [...document.querySelectorAll(selector)].map((item) => {
    const data = (item as Element & { data?: ListData }).data;
    const cols = data?.flexColumns ?? [];
    return {
      item,
      src: hiRes(lastThumb(data?.thumbnail?.musicThumbnailRenderer?.thumbnail)),
      title: runsText(cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text),
      artist: runsText(cols[1]?.musicResponsiveListItemFlexColumnRenderer?.text).split(' • ')[0],
      current: item.getAttribute('play-button-state') === 'playing' || (!!playing && data?.playlistItemData?.videoId === playing),
    };
  });
};

const cloneLine = (line: Element) => {
  const node = line.cloneNode(true) as HTMLElement;
  const texts = line.querySelectorAll('yt-formatted-string');
  node.querySelectorAll('yt-formatted-string').forEach((el, i) => {
    const span = document.createElement('span');
    span.textContent = texts[i]?.textContent ?? '';
    el.replaceWith(span);
  });
  return node;
};

const play = (item: Element) => {
  const endpoint = (item as Element & { data?: ListData }).data?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint;
  if (endpoint) {
    item.dispatchEvent(new CustomEvent('yt-navigate', { bubbles: true, composed: true, detail: { endpoint } }));
    return;
  }
  const target = item.querySelector('ytmusic-play-button-renderer') ?? item.querySelector('.left-items');
  for (const type of ['mousedown', 'mouseup', 'click']) {
    target?.dispatchEvent(new MouseEvent(type, { bubbles: true, composed: true, view: window }));
  }
};

const createFlow = (root: HTMLElement, onPlay: (item: Element) => void, size = 1, onNearEnd?: () => void) => {
  const SIDE_ANGLE = 62;
  const SIDE_GAP = 70 * size;
  const STEP = 34 * size;
  const WINDOW = 10;
  const NEAR = 4;

  const title = document.createElement('div');
  title.className = 'jao-coverflow-title';
  const name = document.createElement('div');
  const artist = document.createElement('div');
  artist.className = 'jao-coverflow-artist';
  title.append(name, artist);
  root.append(title);

  let entries: Entry[] = [];
  let center = 0;
  let playing: Element | null = null;

  const layout = () => {
    entries.forEach((entry, i) => {
      const d = Math.max(-WINDOW - 1, Math.min(WINDOW + 1, i - center));
      if (entry.d === d) return;
      entry.d = d;
      const visible = Math.abs(d) <= WINDOW;
      entry.el.style.display = visible ? '' : 'none';
      if (!visible) return;
      entry.el.classList.toggle('near', Math.abs(d) <= NEAR);
      if (entry.src && entry.img.getAttribute('src') !== entry.src) entry.img.src = entry.src;
      const s = Math.sign(d);
      entry.el.style.transform = d === 0
        ? 'translateX(0) translateZ(40px) rotateY(0deg) scale(1.05)'
        : `translateX(${s * SIDE_GAP + d * STEP}px) translateZ(0) rotateY(${-s * SIDE_ANGLE}deg) scale(0.9)`;
      entry.el.style.zIndex = String(100 - Math.abs(d));
      entry.el.style.filter = d === 0 ? 'none' : `brightness(${Math.max(0.35, 0.85 - Math.abs(d) * 0.06)})`;
    });
    if (onNearEnd && center >= entries.length - 6) onNearEnd();
    name.textContent = entries[center]?.title ?? '';
    artist.textContent = entries[center]?.artist ?? '';
  };

  const rebuild = (songs: Song[]) => {
    const keep = new Map(entries.map((e) => [e.item, e] as const));
    const next = songs.map((song) => {
      let entry = keep.get(song.item);
      if (!entry) {
        const el = document.createElement('div');
        el.className = 'jao-coverflow-item';
        const img = document.createElement('img');
        el.append(img);
        const created: Entry = { el, img, item: song.item, title: '', artist: '', src: '' };
        entry = created;
        el.addEventListener('click', () => {
          center = entries.indexOf(created);
          layout();
          onPlay(created.item);
        });
      }
      if (song.src && !song.src.startsWith('data:') && entry.src !== song.src) {
        entry.src = song.src;
        entry.d = undefined;
      }
      entry.title = song.title.trim();
      entry.artist = song.artist.trim();
      return entry;
    });
    entries.forEach((e) => { if (!next.includes(e)) e.el.remove(); });
    const prev = entries[center];
    entries = next;
    entries.forEach((e) => { if (!e.el.isConnected) root.insertBefore(e.el, title); });
    const cur = songs.findIndex((s) => s.current);
    if (cur >= 0 && songs[cur].item !== playing) {
      playing = songs[cur].item;
      center = cur;
    } else {
      const kept = prev ? entries.indexOf(prev) : -1;
      center = kept >= 0 ? kept : Math.min(center, Math.max(0, entries.length - 1));
    }
    layout();
  };

  const onWheel = (ev: WheelEvent) => {
    ev.preventDefault();
    const dir = Math.sign(ev.deltaY || ev.deltaX);
    if (!dir) return;
    center = Math.min(entries.length - 1, Math.max(0, center + dir));
    layout();
  };
  root.addEventListener('wheel', onWheel, { passive: false });

  const reset = () => {
    center = 0;
    playing = null;
  };

  const destroy = () => {
    root.removeEventListener('wheel', onWheel);
    root.remove();
    root.replaceChildren();
    entries = [];
  };

  return { rebuild, reset, destroy };
};

export const createCoverFlow = () => {
  const root = document.createElement('div');
  root.className = 'jao-coverflow';
  const flow = createFlow(root, (item) => {
    play(item);
    document.body.classList.remove('unobtrusive-player--did-play');
  });

  const switcher = document.createElement('div');
  switcher.className = 'jao-coverflow-switch';
  const buttons = (['queue', 'related'] as Mode[]).map((m) => {
    const b = document.createElement('button');
    b.textContent = m === 'queue' ? 'A seguir' : 'Relacionados';
    b.addEventListener('click', () => setMode(m));
    switcher.append(b);
    return b;
  });

  const info = document.createElement('div');
  info.className = 'jao-nowplaying';
  const npTitle = document.createElement('div');
  npTitle.className = 'jao-np-title';
  const npArtist = document.createElement('div');
  npArtist.className = 'jao-np-artist';
  const npAlbum = document.createElement('div');
  npAlbum.className = 'jao-np-album';
  const npLyrics = document.createElement('div');
  npLyrics.className = 'jao-np-lyrics';
  info.append(npTitle, npArtist, npAlbum, npLyrics);
  let infoTimer: ReturnType<typeof setInterval> | undefined;
  let lyricsKey = '';

  const renderInfo = () => {
    if (document.hidden || !document.querySelector('ytmusic-app-layout[player-page-open]')) return;
    const current = document.querySelector(`${PAGE} ytmusic-player-queue ytmusic-player-queue-item[selected]`) as (Element & { data?: QueueData }) | null;
    const parts = runsText(current?.data?.longBylineText).split(' • ');
    const t = runsText(current?.data?.title) || (document.querySelector('ytmusic-player-bar .title')?.textContent ?? '');
    if (npTitle.textContent !== t) npTitle.textContent = t;
    if (npArtist.textContent !== (parts[0] ?? '')) npArtist.textContent = parts[0] ?? '';
    const album = parts.slice(1).join(' · ');
    if (npAlbum.textContent !== album) npAlbum.textContent = album;
    const lines = [...document.querySelectorAll(`${PAGE} #synced-lyrics-container .synced-line`)];
    const idx = lines.findIndex((l) => l.classList.contains('current'));
    const shown = idx < 0 ? [] : lines.slice(Math.max(0, idx - 1), idx + 4);
    const key = shown.map((l) => l.className + l.textContent).join('|');
    if (key === lyricsKey) return;
    lyricsKey = key;
    const old = new Map([...npLyrics.children].map((c) => [(c as HTMLElement).dataset.k, c as HTMLElement] as const));
    const tops = new Map([...old].map(([k, c]) => [k, c.offsetTop] as const));
    const seen = new Map<string, number>();
    const next = shown.map((l) => {
      const text = l.textContent ?? '';
      const n = (seen.get(text) ?? 0) + 1;
      seen.set(text, n);
      const k = `${n}:${text}`;
      const node = old.get(k) ?? cloneLine(l);
      node.dataset.k = k;
      node.className = l.className;
      return node;
    });
    npLyrics.replaceChildren(...next);
    for (const node of next) {
      const top = tops.get(node.dataset.k);
      const dy = top === undefined ? 24 : top - node.offsetTop;
      if (!dy) continue;
      node.animate(
        [{ transform: `translateY(${dy}px)`, opacity: top === undefined ? 0 : 1 }, { transform: 'none', opacity: 1 }],
        { duration: 450, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
      );
    }
  };

  let mode: Mode = 'queue';
  let observer: MutationObserver | null = null;
  let rebuildTimer: ReturnType<typeof setTimeout> | undefined;
  let video: HTMLVideoElement | null = null;

  const rebuild = () => {
    flow.rebuild(mode === 'queue' ? queueSongs() : listSongs(`${PAGE} #tab-renderer ytmusic-responsive-list-item-renderer`));
    buttons.forEach((b, i) => b.classList.toggle('active', (i === 0) === (mode === 'queue')));
  };

  const scheduleRebuild = () => {
    clearTimeout(rebuildTimer);
    rebuildTimer = setTimeout(rebuild, 300);
  };

  function setMode(m: Mode) {
    if (m === mode) return;
    mode = m;
    flow.reset();
    tabs()[m === 'queue' ? 1 : 3]?.click();
    info.classList.toggle('no-lyrics', m === 'related');
    rebuild();
  }

  const mount = () => {
    const panel = document.querySelector(`${PAGE} #main-panel`);
    const tabRenderer = document.querySelector(`${PAGE} #tab-renderer`);
    if (!panel || !tabRenderer) return false;
    document.body.classList.add('jao-coverflow-on');
    tabs()[1]?.click();
    root.append(switcher);
    panel.append(info, root);
    infoTimer = setInterval(renderInfo, 250);
    observer = new MutationObserver(scheduleRebuild);
    observer.observe(tabRenderer, { childList: true, subtree: true, attributes: true, attributeFilter: ['selected', 'play-button-state'] });
    video = document.querySelector('video');
    video?.addEventListener('loadeddata', scheduleRebuild);
    rebuild();
    return true;
  };

  const unmount = () => {
    observer?.disconnect();
    clearTimeout(rebuildTimer);
    clearInterval(infoTimer);
    info.remove();
    video?.removeEventListener('loadeddata', scheduleRebuild);
    document.body.classList.remove('jao-coverflow-on');
    flow.destroy();
  };

  return { mount, unmount, rebuild };
};

export const createPlaylistFlow = () => {
  const root = document.createElement('div');
  root.className = 'jao-coverflow jao-playlist-flow';
  const flow = createFlow(root, play, 160 / 110, () => document.body.classList.add('jao-playlist-more'));
  let shelf: Element | null = null;
  let count = 0;
  let observer: MutationObserver | null = null;
  let rebuildTimer: ReturnType<typeof setTimeout> | undefined;

  const rebuild = () => {
    const songs = listSongs(`${PLAYLIST} #contents > ytmusic-responsive-list-item-renderer`);
    if (songs.length > count) document.body.classList.remove('jao-playlist-more');
    count = songs.length;
    flow.rebuild(songs);
  };

  const scheduleRebuild = () => {
    clearTimeout(rebuildTimer);
    rebuildTimer = setTimeout(rebuild, 300);
  };

  const sync = () => {
    const found = document.querySelector(PLAYLIST);
    if (found === shelf) return;
    observer?.disconnect();
    shelf = found;
    document.body.classList.toggle('jao-playlist-flow-on', !!shelf);
    if (!shelf) {
      root.remove();
      return;
    }
    flow.reset();
    count = 0;
    shelf.prepend(root);
    observer = new MutationObserver(scheduleRebuild);
    observer.observe(shelf, { childList: true, subtree: true, attributes: true, attributeFilter: ['play-button-state'] });
    rebuild();
  };

  const timer = setInterval(sync, 1000);
  sync();
  const video = document.querySelector('video');
  video?.addEventListener('loadeddata', scheduleRebuild);

  const unmount = () => {
    clearInterval(timer);
    video?.removeEventListener('loadeddata', scheduleRebuild);
    observer?.disconnect();
    clearTimeout(rebuildTimer);
    document.body.classList.remove('jao-playlist-flow-on', 'jao-playlist-more');
    flow.destroy();
  };

  return { unmount };
};
