// Keep this list fixed. Only aggregate route counts are needed, never event payloads.
export const actions = Object.freeze([
  'search', 'issue-check', 'checklist-copy', 'sign-in', 'issue-save', 'tracker-add'
]);

export function enabled(host, preferences) {
  return ['patchpick.himanshu748.com', 'patchpick.vercel.app'].includes(host)
    && preferences.doNotTrack !== '1' && !preferences.globalPrivacyControl;
}

export function pageOnly(event) {
  if (event.type !== 'pageview') return null;
  const url = new URL(event.url, location.origin);
  return {...event, url: url.origin + url.pathname};
}

export function countAction(action) {
  if (!actions.includes(action) || typeof window === 'undefined' ||
      !enabled(window.location.hostname, navigator)) return;
  // Separate static resources, never synthetic page views or paid custom events.
  // A failed request must not block the UI or trigger a retry.
  void fetch('/usage/' + action + '.txt', {
    credentials:'omit', referrerPolicy:'no-referrer', mode:'same-origin',
    cache:'no-store', keepalive:true
  }).catch(() => {});
}
