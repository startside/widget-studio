// Whether what a frame asks follows a click or a key in it (SWA 6.7, host.md's "Only after a click in the widget"):
// opening a page, playing a sound, showing its settings. A widget file may be anyone's, so these are honoured only
// when the person just acted in that frame. Copied from smallside's public/host/activation.js (December 11, 2026).
//
// The browser says whether there was a recent click or key (navigator.userActivation, which an activation in a
// frame also gives its page), not where: so the frame must have the focus (a click in a frame gives it the focus),
// and the activation must not plainly be the page's own (a click or key on this page in the last seconds, the pointer
// not over that frame). Tab into a frame then Enter there is the frame's.

/** How long the page's own click or key is taken to be the activation. */
const OWN = 5000;

let input = { at: -Infinity, key: '' };
for (const type of ['pointerdown', 'keydown']) {
  globalThis.addEventListener?.(type, (event) => (input = { at: performance.now(), key: event.key ?? '' }), true);
}

/** Whether `frame`'s request may act now. */
export function mayAct(frame) {
  if (!frame || document.activeElement !== frame || navigator.userActivation?.isActive === false) {
    return false;
  }
  return frame.matches(':hover') || input.key === 'Tab' || performance.now() - input.at > OWN;
}
