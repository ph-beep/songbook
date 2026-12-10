// Η οθόνη δεν σβήνει όσο η εφαρμογή είναι μπροστά (Screen Wake Lock, χωρίς popup).
// Ο Chrome αφήνει το κλείδωμα όταν η εφαρμογή πάει στο παρασκήνιο· ξαναζητείται όταν επιστρέψει.

let sentinel = null;
let wanted = false;
let status = 'off'; // 'on' | 'off' | 'unsupported' | 'failed'
let listener = () => {};

const set = (s) => {
  status = s;
  listener(status);
};

async function acquire() {
  if (!wanted || sentinel || document.visibilityState !== 'visible') return;
  if (!('wakeLock' in navigator)) {
    set('unsupported');
    return;
  }
  try {
    sentinel = await navigator.wakeLock.request('screen');
    sentinel.addEventListener('release', () => {
      sentinel = null;
      if (document.visibilityState === 'visible') set('off');
    });
    set('on');
  } catch {
    sentinel = null;
    set('failed'); // π.χ. εξοικονόμηση μπαταρίας
  }
}

/** Ξεκινά το κλείδωμα. onChange(status) σε κάθε αλλαγή. */
export function keepScreenOn(onChange) {
  if (onChange) listener = onChange;
  wanted = true;
  document.addEventListener('visibilitychange', acquire);
  // Αν απέτυχε (π.χ. ζητήθηκε πριν φανεί η σελίδα), ξαναδοκιμάζει στο επόμενο άγγιγμα.
  document.addEventListener('pointerdown', () => { if (!sentinel) acquire(); }, { passive: true });
  return acquire();
}

export const screenLockStatus = () => status;
