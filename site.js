const toggle = document.querySelector('.toggle');
function setMenu(open) {
  toggle.setAttribute('aria-expanded', String(open));
  document.querySelector('nav').classList.toggle('expanded', open);
}
toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') setMenu(false);
});
document.addEventListener('click', event => {
  if (!event.target.closest('nav')) setMenu(false);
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
