import { t } from '@/i18n';
import { createPlugin } from '@/utils';

import { createCoverFlow, createPlaylistFlow } from './coverflow';
import style from './style.css?inline';

export default createPlugin({
  name: () => t('plugins.cover-flow.name'),
  description: () => t('plugins.cover-flow.description'),
  restartNeeded: false,
  config: {
    enabled: false,
  },
  stylesheets: [style],
  renderer: {
    flow: null as ReturnType<typeof createCoverFlow> | null,
    playlist: null as ReturnType<typeof createPlaylistFlow> | null,
    timer: null as ReturnType<typeof setInterval> | null,

    start() {
      this.playlist = createPlaylistFlow();
      this.flow = createCoverFlow();
      this.timer = setInterval(() => {
        if (this.flow?.mount() && this.timer) {
          clearInterval(this.timer);
          this.timer = null;
        }
      }, 1000);
    },
    stop() {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      this.flow?.unmount();
      this.flow = null;
      this.playlist?.unmount();
      this.playlist = null;
    },
  },
});
