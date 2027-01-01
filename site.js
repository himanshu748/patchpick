const more = document.querySelector('.navMore');
const discoverLink = document.createElement('a');
discoverLink.href='discover.html';
discoverLink.textContent='Discover repositories';
more.querySelector('div')?.prepend(discoverLink);
const mobile = matchMedia('(max-width:790px)');
function syncNavigation() {
  more.open=mobile.matches;
  setMenu(false);
}
const toggle = document.querySelector('.toggle');
function setMenu(open) {
  toggle.setAttribute('aria-expanded', String(open));
  document.querySelector('nav').classList.toggle('expanded', open);
}
syncNavigation();
mobile.addEventListener('change',syncNavigation);
toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (mobile.matches && toggle.getAttribute('aria-expanded')==='true') {
    setMenu(false);
    toggle.focus();
  } else if (!mobile.matches && more.open) {
    more.open=false;
    more.querySelector('summary').focus();
  }
});
document.addEventListener('click', event => {
  if (!event.target.closest('nav')) setMenu(false);
  if (!mobile.matches && !more.contains(event.target)) more.open=false;
});
if (document.body.classList.contains('home')) {
  const key = new URLSearchParams(location.search).get('issue');
  if (key) location.replace('radar.html?issue=' + encodeURIComponent(key));
}

// Share only normalized public references in URLs. Discard copied query strings.
const form = document.querySelector('.checker:not(.finder)');
if (form) {
  const ref = form.elements.ref;
  ref.addEventListener('input', () => ref.setCustomValidity(''));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const {parseIssue} = await import('./core.mjs');
    try {
      const [repo, number] = parseIssue(ref.value);
      location.assign('check.html?ref=' + encodeURIComponent(repo+'#'+number));
    } catch (error) {
      ref.setCustomValidity(error.message);
      ref.reportValidity();
    }
  });
}

// Pair changes with brief visual feedback. Touch feedback is always optional.
const reduced = matchMedia('(prefers-reduced-motion:reduce)');
const touchKey = 'patchpick-touch';
let preference = null;
try { preference=localStorage.getItem(touchKey) } catch {}
const enabled = () => preference ? preference==='on' : !reduced.matches;
function tap(ms) {
  if (!enabled() || document.hidden || !navigator.vibrate) return;
  try { navigator.vibrate(ms) } catch { /* visual feedback remains available */ }
}
if (navigator.vibrate && matchMedia('(any-pointer:coarse)').matches) {
  const control=document.createElement('button');
  control.className='touchToggle';
  control.setAttribute('aria-label','Haptic feedback');
  function paint(){
    control.textContent=enabled()?'Haptics on':'Haptics off';
    control.setAttribute('aria-pressed',String(enabled()));
  }
  control.addEventListener('click',()=>{
    preference=enabled()?'off':'on';
    try { localStorage.setItem(touchKey,preference) } catch {}
    paint();
    tap(12);
  });
  paint();
  reduced.addEventListener('change',paint);
  document.querySelector('.end>div')?.append(control);
  document.addEventListener('click',e=>{
    const button=e.target.closest('[data-mode],[data-select],[data-issue],#options button,[data-view],[data-signal]');
    if(button && button.getAttribute('aria-pressed')!=='true')tap(7);
  },true);
}
document.addEventListener('focusin',e=>{
  if (!mobile.matches && !more.contains(e.target)) more.open=false;
  if (!e.target.closest('nav')) setMenu(false);
});
const toast=document.createElement('div');
toast.className='noticeToast';
toast.setAttribute('role','status');
document.body.append(toast);
let hide;
document.addEventListener('patchpick:feedback',({detail})=>{
  if(!detail)return;
  if(matchMedia('(any-pointer:coarse)').matches)tap(13);
  clearTimeout(hide);
  toast.textContent=detail;
  toast.classList.add('show');
  hide=setTimeout(()=>{toast.classList.remove('show');toast.textContent=''},2300);
});
