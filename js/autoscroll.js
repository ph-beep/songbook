// Αυτόματη κύλιση ενός στοιχείου με σταθερή ταχύτητα (px/s).
// Αν ο χρήστης σύρει με το δάχτυλο, η σελίδα κυλάει χειροκίνητα και η αυτόματη κύλιση
// συνεχίζει από το νέο σημείο, όταν σταματήσει η κίνηση.

const QUIET_MS = 200; // αναμονή μετά από χειροκίνητη κύλιση (και την ορμή της)

export function createAutoScroll(el, { onEnd } = {}) {
  let running = false;
  let speed = 0;
  let pos = 0;
  let lastSet = -1;
  let lastT = 0;
  let touching = false;
  let quietUntil = 0;
  let raf = 0;

  const maxScroll = () => Math.max(0, el.scrollHeight - el.clientHeight);

  el.addEventListener('touchstart', () => { touching = true; }, { passive: true });
  const release = () => {
    touching = false;
    quietUntil = performance.now() + QUIET_MS;
  };
  el.addEventListener('touchend', release, { passive: true });
  el.addEventListener('touchcancel', release, { passive: true });
  el.addEventListener('scroll', () => {
    if (!running || Math.abs(el.scrollTop - lastSet) <= 1.5) return;
    pos = el.scrollTop; // κύλιση που δεν έκανε η εφαρμογή: από τον χρήστη
    quietUntil = performance.now() + QUIET_MS;
  }, { passive: true });

  function frame(t) {
    if (!running) return;
    const dt = Math.min(0.1, Math.max(0, (t - lastT) / 1000));
    lastT = t;
    if (touching || t < quietUntil) {
      pos = el.scrollTop;
    } else {
      const max = maxScroll();
      pos = Math.min(max, pos + speed * dt);
      el.scrollTop = pos;
      lastSet = el.scrollTop;
      if (pos >= max - 0.5) {
        stop();
        onEnd?.();
        return;
      }
    }
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (running) return;
    running = true;
    pos = el.scrollTop;
    lastSet = pos;
    lastT = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  return {
    start,
    stop,
    setSpeed(pxPerSec) { speed = Math.max(0, pxPerSec || 0); },
    /** Μετά από αλλαγή της θέσης από την εφαρμογή (π.χ. όταν κρύβονται οι μπάρες). */
    sync() { pos = el.scrollTop; lastSet = pos; },
    get running() { return running; },
  };
}
