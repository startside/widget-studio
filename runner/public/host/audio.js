// The page's player (SWA 7.12, widget.playAudio): one stream for the whole page, played here rather than in a frame,
// so that reloading or moving a widget doesn't cut it. No interface of its own: the widget that plays is the control,
// told each change as `audioState`. A widget playing stops the one before. Copied from smallside's public/host/audio.js
// (December 11, 2026).

/** The page's <audio>, made as a widget first plays (none before: nothing to make it in Node's tests). */
let audio = null;
/** The widget playing: `{ tell(state) }`, from frame.js. */
let owner = null;
let state = { url: null, playing: false, loading: false, error: null };

function update(change) {
  state = { ...state, ...change };
  owner?.tell(state);
}

function element() {
  if (!audio) {
    audio = new Audio();
    audio.preload = 'none';
    audio.addEventListener('waiting', () => update({ loading: true }));
    audio.addEventListener('playing', () => update({ playing: true, loading: false, error: null }));
    audio.addEventListener('pause', () => update({ playing: false, loading: false }));
    audio.addEventListener('error', () => audio.getAttribute('src') && update({ playing: false, loading: false, error: 'failed' }));
  }
  return audio;
}

/**
 * Stops the sound; the source dropped, so a live stream plays from its live point next time. Said here: load() drops
 * the `pause` event pause() queued.
 */
function stop() {
  const a = element();
  a.pause();
  a.removeAttribute('src');
  a.load();
  update({ playing: false, loading: false });
}

/** `spec`: PlayAudioOptions as the frame sends it ({ url, relay, live }): https only. */
export function playAudio(who, spec) {
  let url;
  try {
    url = new URL(String(spec?.url));
  } catch {
    url = null;
  }
  if (url?.protocol !== 'https:') {
    return who.tell({ ...state, url: null, playing: false, loading: false, error: 'failed' });
  }
  if (owner && owner !== who) {
    stop();
    owner.tell({ url: null, playing: false, loading: false, error: null });
  }
  owner = who;
  // A relayed stream is one its site wants without a Referer: none is sent, no relay needed in a page of its own.
  const a = element();
  a.referrerPolicy = spec.relay ? 'no-referrer' : '';
  a.src = url.href;
  update({ url: url.href, playing: false, loading: true, error: null });
  a.play().catch((e) => update({ playing: false, loading: false, error: e?.name === 'NotAllowedError' ? 'blocked' : 'failed' }));
}

export function pauseAudio(who) {
  if (owner === who) {
    stop();
  }
}

/** What a widget's frame is told when it (re)loads: the stream's state if it plays it, else nothing playing. */
export const audioStateFor = (who) => (owner === who ? state : { url: null, playing: false, loading: false, error: null });

/** A widget removed: its sound with it. */
export function released(who) {
  if (owner === who) {
    stop();
    owner = null;
  }
}
