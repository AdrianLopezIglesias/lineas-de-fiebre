// One tooltip for the whole page: it shows the data-tip of whatever the pointer or the focus is on.
const tip = document.createElement('div');
tip.id = 'tip';
tip.setAttribute('role', 'tooltip');
tip.hidden = true;

function show(e) {
  const el = e.target.closest?.('[data-tip]');
  tip.hidden = !el;
  if (!el) return;
  (el.closest('dialog') ?? document.body).append(tip);
  tip.textContent = el.dataset.tip;
  const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
  const top = r.top - h - 8 < 4 ? r.bottom + 8 : r.top - h - 8;
  tip.style.left = `${Math.max(4, Math.min(innerWidth - w - 4, r.left + r.width / 2 - w / 2))}px`;
  tip.style.top = `${top}px`;
}
document.addEventListener('pointerover', show);
document.addEventListener('focusin', show);
document.addEventListener('pointerdown', () => { tip.hidden = true; });
