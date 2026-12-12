// Responses here are parsed, ordered JSON snapshots. Compare the entire payload:
// deliveries, attachment copies and draft state can change without a new message.
export function unchangedSnapshot<T>(previous: T, next: T): boolean {
  return previous === next || JSON.stringify(previous) === JSON.stringify(next);
}

// Browsers throttle background timers. Refresh on return instead of waiting
// for the next tick. Callers retain their own in-flight and generation guards.
export function watchInbox(interval: number, refresh: () => void) {
  const tick = () => {
    if (document.visibilityState !== 'hidden') refresh();
  };
  const timer = window.setInterval(tick, interval);
  document.addEventListener('visibilitychange', tick);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', tick);
  };
}
