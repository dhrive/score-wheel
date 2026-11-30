{
const COLORS = ['#ff6b6b','#4dabf7','#ffe066','#51cf66','#b197fc','#ffa94d','#66d9e8',
                '#f783ac','#c0eb75','#748ffc','#38d9a9','#e9ecef','#a0522d'];
const KEY = 'scorewheel.v1', MAX = 12;
const $ = s => document.querySelector(s);
const main = $('#main'), stage = $('#stage'), hub = $('#hub'), idleDial = $('#idleDial'),
      wheel = $('#wheel'), wheelTicks = $('#wheelTicks'), hint = $('#hint'), wDone = $('#wDone');

let state = load(), sel = null, base = 0, size = 320, drag = null, dialAngle = 0, closeT = null, openPalette = null;

function uid(){ return Math.random().toString(36).slice(2, 9); }
function defaults(){
  return { perTurn: 12, closeMs: 2500, players: [0,1,2,3].map(i => ({ id: uid(), name: 'Player ' + (i+1), score: 0, color: COLORS[i] })) };
}
function load(){
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.players) && s.players.length) return Object.assign({ perTurn: 12, closeMs: 2500 }, s);
  } catch (e) {}
  return defaults();
}
function save(){ try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
const byId = id => state.players.find(p => p.id === id);
const label = p => (p.name || '').trim() || '?';
const signed = n => n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '+0';
function nextColor(){
  const used = new Set(state.players.map(p => p.color));
  return COLORS.find(c => !used.has(c)) || COLORS[state.players.length % COLORS.length];
}

/* ---------- drawing ---------- */
function build(){
  stage.querySelectorAll('.chip').forEach(el => el.remove());
  state.players.forEach(p => {
    const el = document.createElement('div');
    el.className = 'chip';
    el.dataset.id = p.id;
    el.innerHTML = '<span class="name"></span><span class="score"></span>';
    stage.insertBefore(el, wheel);           // wheel stays on top of the chips
  });
  if (sel && !byId(sel)) sel = null;
  buildTicks(); layout(); refresh();
}
function buildTicks(){
  const n = Math.min(state.perTurn, 36);
  const ring = (r1, r2) => {
    let s = '';
    for (let i = 0; i < n; i++){
      const a = i / n * 2 * Math.PI - Math.PI / 2, c = Math.cos(a), si = Math.sin(a);
      s += `<line x1="${(c*r1).toFixed(2)}" y1="${(si*r1).toFixed(2)}" x2="${(c*r2).toFixed(2)}" y2="${(si*r2).toFixed(2)}"/>`;
    }
    return s;
  };
  idleDial.querySelector('.ticks').innerHTML = ring(41, 47);
  wheelTicks.innerHTML = ring(43, 47.5);
}
function layout(){
  size = Math.max(240, Math.min(main.clientWidth - 32, main.clientHeight - 24, 620));
  stage.style.width = stage.style.height = size + 'px';
  stage.style.setProperty('--size', size + 'px');
  const n = state.players.length, R = size * .38;
  const chip = Math.min(size * .24, n > 1 ? (2 * Math.PI * R / n) * .84 : size * .24);
  stage.querySelectorAll('.chip').forEach((el, i) => {
    const a = i / n * 2 * Math.PI - Math.PI / 2;
    el.style.width = el.style.height = chip + 'px';
    el.style.left = (size/2 + R * Math.cos(a) - chip/2) + 'px';
    el.style.top  = (size/2 + R * Math.sin(a) - chip/2) + 'px';
    el.style.setProperty('--chip', chip + 'px');
  });
  const h = size * .4;
  Object.assign(hub.style, { width: h+'px', height: h+'px', left: (size-h)/2+'px', top: (size-h)/2+'px' });
  const d = size * .52;
  Object.assign(idleDial.style, { width: d+'px', height: d+'px', left: (size-d)/2+'px', top: (size-d)/2+'px' });
}
function refresh(){
  const scores = state.players.map(p => p.score), max = Math.max(...scores), min = Math.min(...scores);
  stage.querySelectorAll('.chip').forEach(el => {
    const p = byId(el.dataset.id); if (!p) return;
    el.style.setProperty('--c', p.color);
    el.querySelector('.name').textContent = label(p);
    el.querySelector('.score').textContent = p.score;
    el.classList.toggle('lead', state.players.length > 1 && max > min && p.score === max);
  });
  const p = sel && byId(sel);
  stage.classList.toggle('open', !!p);
  wheel.setAttribute('aria-hidden', p ? 'false' : 'true');
  if (p){
    const add = p.score - base, addEl = $('#wAdd');
    stage.style.setProperty('--c', p.color);
    $('#wName').textContent = label(p);
    $('#wCur').textContent = base;
    addEl.textContent = signed(add);
    addEl.className = 'val' + (add < 0 ? ' neg' : add === 0 ? ' zero' : '');
    $('#wNew').textContent = p.score;
    hint.textContent = 'Clockwise ↻ adds, anticlockwise ↺ takes away. ' +
      (state.closeMs < 0 ? 'Tap Done to save.' : state.closeMs === 0 ? 'Let go to save.' : 'Let go and it saves by itself, or tap Done.');
  } else {
    hint.textContent = 'Press a name and wind round the circle: clockwise ↻ to add, anticlockwise ↺ to take away.';
  }
}

/* ---------- opening and closing the wheel ---------- */
function openWheel(id){
  sel = id; base = byId(id).score; dialAngle = 0;
  wheelTicks.setAttribute('transform', 'rotate(0)');
  stopCountdown(); refresh();
}
function closeWheel(keep){
  stopCountdown();
  const p = sel && byId(sel);
  if (p && !keep){ p.score = base; save(); }
  sel = null; refresh();
}
function startCountdown(){
  stopCountdown();
  const ms = state.closeMs;
  if (ms < 0) return;                        // "Never": wait for Done
  if (ms === 0){ closeWheel(true); return; } // "Straight away"
  stage.style.setProperty('--close', ms + 'ms');
  void wDone.offsetWidth;                    // restart the bar animation
  wDone.classList.add('counting');
  closeT = setTimeout(() => closeWheel(true), ms);
}
function stopCountdown(){ clearTimeout(closeT); closeT = null; wDone.classList.remove('counting'); }
$('#wDone').onclick = () => closeWheel(true);
$('#wCancel').onclick = () => closeWheel(false);

/* ---------- press a name and wind ---------- */
function polar(e){
  const r = stage.getBoundingClientRect();
  const x = e.clientX - r.left - r.width/2, y = e.clientY - r.top - r.height/2;
  return { a: Math.atan2(y, x) * 180 / Math.PI, d: Math.hypot(x, y) };
}
stage.addEventListener('pointerdown', e => {
  if (drag || e.target.closest('button')) return;
  const chip = !sel && e.target.closest('.chip');
  if (!sel && !chip) return;                 // idle centre: nothing to do
  if (chip) openWheel(chip.dataset.id);
  stopCountdown();
  try { stage.setPointerCapture(e.pointerId); } catch (_) {}
  const { a, d } = polar(e);
  drag = { pid: e.pointerId, last: d > 20 ? a : null, acc: 0, applied: 0 };
});
stage.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.pid || !sel) return;
  const { a, d } = polar(e);
  if (d < 20) return;                        // too close to the centre: the angle jumps about
  if (drag.last === null){ drag.last = a; return; }
  let da = a - drag.last;
  if (da > 180) da -= 360; else if (da < -180) da += 360;
  drag.last = a;
  drag.acc += da;
  dialAngle += da;
  wheelTicks.setAttribute('transform', `rotate(${dialAngle.toFixed(1)})`);
  const steps = Math.trunc(drag.acc / (360 / state.perTurn));
  if (steps !== drag.applied){
    byId(sel).score += steps - drag.applied;
    drag.applied = steps;
    save(); refresh();
    if (navigator.vibrate) navigator.vibrate(6);
  }
});
function endDrag(e){
  if (!drag || e.pointerId !== drag.pid) return;
  drag = null;
  const p = sel && byId(sel);
  if (p && p.score !== base) startCountdown(); // changed something: save shortly unless they touch again
}
stage.addEventListener('pointerup', endDrag);
stage.addEventListener('pointercancel', endDrag);
main.addEventListener('pointerdown', e => { if (e.target === main && sel) closeWheel(true); });

/* ---------- players sheet ---------- */
const dlg = $('#players'), list = $('#list');
$('#openPlayers').onclick = () => { if (sel) closeWheel(true); openPalette = null; renderList(); dlg.showModal(); };
$('#done').onclick = () => dlg.close();
dlg.addEventListener('close', () => { openPalette = null; build(); });

function renderList(){
  list.innerHTML = '';
  state.players.forEach(p => {
    const row = document.createElement('div'); row.className = 'row';

    const sw = document.createElement('button');
    sw.className = 'sw' + (openPalette === p.id ? ' open' : '');
    sw.style.background = p.color;
    sw.setAttribute('aria-label', 'Choose colour for ' + label(p));
    sw.onclick = () => { openPalette = openPalette === p.id ? null : p.id; renderList(); };

    const nm = document.createElement('input');
    nm.className = 'nm'; nm.value = p.name; nm.maxLength = 14; nm.placeholder = 'Name';
    nm.oninput = () => { p.name = nm.value; save(); refresh(); };

    const sc = document.createElement('input');
    sc.className = 'num'; sc.type = 'number'; sc.value = p.score; sc.setAttribute('aria-label', 'Score');
    sc.oninput = () => { const v = parseInt(sc.value, 10); if (!isNaN(v)){ p.score = v; save(); refresh(); } };

    const x = document.createElement('button');
    x.className = 'x'; x.textContent = '✕'; x.disabled = state.players.length <= 1;
    x.setAttribute('aria-label', 'Remove ' + label(p));
    x.onclick = () => {
      state.players = state.players.filter(q => q !== p);
      if (openPalette === p.id) openPalette = null;
      save(); build(); renderList();
    };

    row.append(sw, nm, sc, x);
    list.append(row);
    if (openPalette === p.id) list.append(paletteFor(p));
  });
  $('#addPlayer').disabled = state.players.length >= MAX;
  $('#perTurn').value = String(state.perTurn);
  $('#closeMs').value = String(state.closeMs);
}

function paletteFor(p){
  const box = document.createElement('div'); box.className = 'palette';
  const taken = new Set(state.players.filter(q => q !== p).map(q => q.color.toLowerCase()));
  const setColor = c => { p.color = c; save(); refresh(); renderList(); };
  COLORS.forEach(c => {
    const b = document.createElement('button');
    b.style.background = c;
    b.className = (c === p.color.toLowerCase() ? 'cur ' : '') + (taken.has(c) ? 'taken' : '');
    b.setAttribute('aria-label', c + (taken.has(c) ? ' (used by another player)' : ''));
    b.onclick = () => setColor(c);
    box.append(b);
  });
  const custom = document.createElement('label');
  custom.className = 'custom'; custom.title = 'Custom colour';
  const inp = document.createElement('input');
  inp.type = 'color'; inp.value = p.color; inp.setAttribute('aria-label', 'Custom colour');
  inp.oninput = () => {
    p.color = inp.value.toLowerCase(); save(); refresh();
    const open = list.querySelector('.sw.open'); if (open) open.style.background = p.color;
  };
  inp.onchange = () => renderList();
  custom.append(inp); box.append(custom);
  const note = document.createElement('div'); note.className = 'note';
  note.textContent = 'Dotted colours are used by someone else. The rainbow lets you pick any colour.';
  box.append(note);
  return box;
}

$('#addPlayer').onclick = () => {
  if (state.players.length >= MAX) return;
  state.players.push({ id: uid(), name: 'Player ' + (state.players.length + 1), score: 0, color: nextColor() });
  save(); build(); renderList();
  const inputs = list.querySelectorAll('input.nm'), last = inputs[inputs.length - 1];
  if (last){ last.focus(); last.select(); }
};
$('#perTurn').onchange = e => { state.perTurn = +e.target.value; save(); buildTicks(); };
$('#closeMs').onchange = e => { state.closeMs = +e.target.value; save(); };

let resetArmed = null;
$('#resetScores').onclick = e => {
  const b = e.currentTarget;
  if (!resetArmed){                          // first tap asks for a second tap
    b.textContent = 'Tap again to reset';
    resetArmed = setTimeout(() => { resetArmed = null; b.textContent = 'Reset scores'; }, 3000);
    return;
  }
  clearTimeout(resetArmed); resetArmed = null; b.textContent = 'Reset scores';
  state.players.forEach(p => p.score = 0); save(); refresh(); renderList();
};

addEventListener('resize', layout);
build();

if ('serviceWorker' in navigator && location.protocol === 'https:'){
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
}
