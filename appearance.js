/* Runs before paint. Preferences and portfolio records use separate storage keys. */
(() => {
  const key = 'mp-appearance-v5';
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  let choice = 'light';
  try { choice = localStorage.getItem(key) || choice; } catch {}
  const normalize = value => ['light', 'dark', 'auto'].includes(value) ? value : 'light';
  function paint() {
    const dark = choice === 'dark' || choice === 'auto' && media.matches;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]').content = dark ? '#101520' : '#F5F6F8';
  }
  choice = normalize(choice);
  paint();
  media.addEventListener('change', paint);
  document.addEventListener('DOMContentLoaded', () => {
    const select = document.getElementById('theme-choice');
    select.value = choice;
    select.onchange = () => {
      choice = normalize(select.value);
      paint();
      try { localStorage.setItem(key, choice); } catch { notifyUser('Thème appliqué pour cette session.'); }
    };
  });
})();
function icon(name) {
  return '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
}
let toastTimer;
function notifyUser(message) {
  const toast = document.getElementById('notification');
  if (!toast) return;
  toast.hidden = false;
  toast.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4000);
}

function feedbackOnTap() {
  if(typeof navigator.vibrate!=='function'||!navigator.userActivation?.isActive||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  try { navigator.vibrate(8); } catch { /* Optional hardware feedback. */ }
}
