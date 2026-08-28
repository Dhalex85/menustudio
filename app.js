/* ============================================================
   MenuStudio — js/app.js  v2
   Utilidades compartidas entre todas las páginas
   ============================================================ */

/* ── Toast ───────────────────────────────────────────────── */
let _toastTimer = null;
function showToast(msg, type = '', duration = 3200) {
  let toast = document.getElementById('toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.className = 'toast' + (type ? ' ' + type : '');
  // forzar reflow para reiniciar animación
  void toast.offsetWidth;
  toast.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => toast.classList.remove('show'), duration);
}

/* ── Clipboard ───────────────────────────────────────────── */
function copyToClipboard(text, feedback = 'Copiado al portapapeles') {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(feedback, 'success'));
  } else {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(feedback, 'success');
  }
}

/* ── Slugify ─────────────────────────────────────────────── */
function slugify(str) {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')   // quita acentos
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .substring(0, 60);
}

/* ── Formato de precio ───────────────────────────────────── */
function fmtPrice(n, symbol = '$') {
  const num = parseFloat(n) || 0;
  return symbol + num.toLocaleString('es-MX', { minimumFractionDigits: num % 1 === 0 ? 0 : 2 });
}

/* ── Validación básica ───────────────────────────────────── */
function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}
function validateSlug(slug) {
  return /^[a-z0-9-]{3,60}$/.test(slug);
}

/* ── Botón en estado loading ─────────────────────────────── */
function btnLoading(btn, on = true) {
  if (!btn) return;
  if (on) {
    btn._text = btn.innerHTML;
    btn.disabled = true;
    btn.classList.add('loading');
  } else {
    btn.disabled = false;
    btn.classList.remove('loading');
    if (btn._text) btn.innerHTML = btn._text;
  }
}

/* ── Mostrar / ocultar alerta inline ─────────────────────── */
function showAlert(el, msg, type = 'error') {
  if (!el) return;
  el.className = 'alert ' + type;
  el.innerHTML = `<span class="alert-icon">${type === 'error' ? '⚠️' : type === 'success' ? '✅' : 'ℹ️'}</span><span>${msg}</span>`;
  el.style.display = 'flex';
}
function hideAlert(el) {
  if (!el) return;
  el.style.display = 'none';
}

/* ── Scroll reveal ───────────────────────────────────────── */
function initReveal() {
  if (!('IntersectionObserver' in window)) {
    document.querySelectorAll('.reveal').forEach(el => el.classList.add('in'));
    return;
  }
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); obs.unobserve(e.target); } });
  }, { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach(el => obs.observe(el));
}

/* ── Guardar / leer estado local ─────────────────────────── */
function lsSet(key, val) {
  try { localStorage.setItem('ms_' + key, JSON.stringify(val)); } catch (_) {}
}
function lsGet(key, fallback = null) {
  try { const v = localStorage.getItem('ms_' + key); return v !== null ? JSON.parse(v) : fallback; }
  catch (_) { return fallback; }
}
function lsDel(key) {
  try { localStorage.removeItem('ms_' + key); } catch (_) {}
}

/* ── Debounce ────────────────────────────────────────────── */
function debounce(fn, ms = 300) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

/* ── Relativo de fecha ───────────────────────────────────── */
function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1)  return 'Ahora mismo';
  if (m < 60) return `Hace ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `Hace ${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7)  return `Hace ${d}d`;
  const w = Math.floor(d / 7);
  if (w < 5)  return `Hace ${w} sem`;
  const mo = Math.floor(d / 30);
  return `Hace ${mo} mes${mo > 1 ? 'es' : ''}`;
}

/* ── Guard de sesión ─────────────────────────────────────── */
/**
 * Llámalo en páginas que requieren auth.
 * Redirige a auth.html si no hay usuario.
 * Devuelve el user si hay sesión activa.
 */
async function requireAuth(redirectTo = 'auth.html') {
  if (typeof supabase === 'undefined' || !supabase) return null;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    window.location.href = redirectTo;
    return null;
  }
  return user;
}

/**
 * Redirige a dashboard si ya hay sesión (para páginas de auth).
 */
async function redirectIfLoggedIn(to = 'dashboard.html') {
  if (typeof supabase === 'undefined' || !supabase) return;
  const { data: { user } } = await supabase.auth.getUser();
  if (user) window.location.href = to;
}

/* ── Tabs helper ─────────────────────────────────────────── */
function initTabs(tabSelector = '.tab', panelPrefix = 'panel-') {
  document.querySelectorAll(tabSelector).forEach(tab => {
    tab.addEventListener('click', () => {
      const id = tab.dataset.tab;
      document.querySelectorAll(tabSelector).forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
      const panel = document.getElementById(panelPrefix + id);
      if (panel) panel.classList.add('active');
    });
  });
}

/* ── Drag & drop para listas ─────────────────────────────── */
function makeSortable(listEl, onSort) {
  if (!listEl) return;
  let dragging = null;

  listEl.querySelectorAll('[draggable]').forEach(item => {
    item.addEventListener('dragstart', () => {
      dragging = item;
      setTimeout(() => item.classList.add('dragging'), 0);
    });
    item.addEventListener('dragend', () => {
      item.classList.remove('dragging');
      dragging = null;
      if (onSort) onSort([...listEl.children].map(el => el.dataset.id));
    });
  });

  listEl.addEventListener('dragover', e => {
    e.preventDefault();
    if (!dragging) return;
    const after = getDragAfterElement(listEl, e.clientY);
    if (after == null) listEl.appendChild(dragging);
    else listEl.insertBefore(dragging, after);
  });
}

function getDragAfterElement(container, y) {
  const els = [...container.querySelectorAll('[draggable]:not(.dragging)')];
  return els.reduce((closest, el) => {
    const box = el.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    if (offset < 0 && offset > (closest.offset ?? -Infinity))
      return { offset, el };
    return closest;
  }, {}).el ?? null;
}

/* ── Query param helper ──────────────────────────────────── */
function getParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}

/* ── Formatea número grande ──────────────────────────────── */
function fmtNum(n) {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000)    return (n / 1000).toFixed(1) + 'k';
  return String(n);
}

/* ── Mini sparkline (canvas) ─────────────────────────────── */
function drawSparkline(canvas, data, color = '#1C4A2E') {
  if (!canvas || !data?.length) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.offsetWidth || 120;
  const H = canvas.offsetHeight || 32;
  canvas.width  = W * devicePixelRatio;
  canvas.height = H * devicePixelRatio;
  ctx.scale(devicePixelRatio, devicePixelRatio);

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const step = W / (data.length - 1 || 1);

  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  ctx.lineJoin = 'round';
  ctx.lineCap  = 'round';

  ctx.beginPath();
  data.forEach((v, i) => {
    const x = i * step;
    const y = H - ((v - min) / range) * (H - 6) - 3;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.stroke();

  // Relleno suave
  const last = data.length - 1;
  ctx.lineTo(last * step, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fillStyle = color + '18';
  ctx.fill();
}

/* ── Init al cargar ──────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  initReveal();
});
