/* ===================================================================
   Adeyanju Adeola — portfolio
   The build: twelve agents assemble the page live.
   Original implementation. No libraries.
   =================================================================== */
(() => {
'use strict';

const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp  = (a, b, p) => a + (b - a) * p;
const easeIO = p => (p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);

const html = document.documentElement;
const body = document.body;

const AGENT_COUNT = 12;
const MAX_ACTIVE  = 6;
const COLORS = ['#ff5c35', '#ffd166', '#4c8dff', '#00d4a0', '#ff5c7a', '#8f6bff', '#3ddc97', '#ff9f43'];

const host   = $('#agents');
const intro  = $('#intro');
const hud    = $('#hud');
const hudStatus = $('#hudStatus');
const hudAgents = $('#hudAgents');
const hudLayers = $('#hudLayers');
const hudSpeed  = $('#hudSpeed');
const hudBar    = $('#hudBar');

/* ───────── state ───────── */
const S = {
  running:false, finished:false, started:false, speed:1,
  layers:[], layerIndex:0, agents:[], pending:[], built:0, total:0, time:0
};

/* ───────── agents ───────── */
function makeAgent(i){
  const d = document.createElement('div');
  d.className = 'agent';
  d.innerHTML =
    `<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
       <path d="M5 2.4l0 14.4 4.2-3.7 2.9 6.5 3.1-1.4-2.9-6.4 5.7-.2z"
             fill="${COLORS[i % COLORS.length]}" stroke="#0a0b0e" stroke-width="1.3" stroke-linejoin="round"/>
     </svg>
     <span class="agent-label">agent-${String(i + 1).padStart(2, '0')}</span>`;
  d.style.opacity = '0';
  host.appendChild(d);
  return {
    el:d, label:d.querySelector('.agent-label'),
    x:-200, y:-200, sx:-200, sy:-200, tx:0, ty:0,
    p:0, dur:1, state:'idle', task:null, workT:0, shown:0
  };
}

/* ───────── text splitting for typed headlines ───────── */
function prepareChars(el){
  if(el.dataset.chars === 'ready') return el._chars || [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while(walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach(node => {
    const frag = document.createDocumentFragment();
    for(const ch of node.textContent){
      const s = document.createElement('span');
      s.className = 'ch' + (ch === ' ' ? ' space' : '');
      s.textContent = ch;
      frag.appendChild(s);
    }
    node.parentNode.replaceChild(frag, node);
  });
  el.dataset.chars = 'ready';
  el._chars = Array.from(el.querySelectorAll('.ch'));
  return el._chars;
}

/* ───────── layer collection ───────── */
function collectLayers(){
  const map = new Map();
  $$('[data-build]').forEach(el => {
    const l = parseInt(el.dataset.layer || '1', 10);
    if(!map.has(l)) map.set(l, []);
    map.get(l).push(el);
  });
  return Array.from(map.keys()).sort((a, b) => a - b)
    .map(l => ({ id:l, els:map.get(l), done:false }));
}

function fxClassFor(el){
  const c = el.classList;
  if(c.contains('tile') || c.contains('ship') || c.contains('stack-col') || c.contains('stat')) return 'fx-drop';
  if(c.contains('section-head') || c.contains('eyebrow') || c.contains('hero-title') || c.contains('hero-sub') || c.contains('status-card')) return 'fx-up';
  return 'fx-fade';
}

/* ───────── build control ───────── */
function beginBuild(){
  if(S.started) return;
  S.started = true;
  intro.classList.add('hide');
  body.classList.add('building');
  html.classList.add('building');
  S.layers = collectLayers();
  S.total = S.layers.reduce((n, l) => n + l.els.length, 0);
  S.layerIndex = 0;
  S.pending = S.layers.length ? S.layers[0].els.slice() : [];
  for(let i = 0; i < AGENT_COUNT; i++) S.agents.push(makeAgent(i));
  S.running = true;
  S.time = 0;
  hudStatus.textContent = 'BUILDING';
  requestAnimationFrame(loop);
}

function resetBuild(){
  S.running = false; S.finished = false; S.built = 0;
  S.layerIndex = 0; S.pending = []; S.time = 0;
  html.classList.remove('building');
  body.classList.remove('finished');
  body.classList.add('building');
  $$('[data-build]').forEach(el => {
    el.classList.remove('built', 'fx-up', 'fx-drop', 'fx-fade');
    if(el._chars) el._chars.forEach(c => c.classList.remove('on'));
  });
  S.agents.forEach(a => {
    a.state = 'idle'; a.task = null; a.shown = 0;
    a.el.style.opacity = '0';
  });
  S.layers = collectLayers();
  S.total = S.layers.reduce((n, l) => n + l.els.length, 0);
  S.pending = S.layers.length ? S.layers[0].els.slice() : [];
  window.scrollTo(0, 0);
  hudStatus.textContent = 'BUILDING';
  S.running = true;
  requestAnimationFrame(loop);
}

function skipBuild(){
  S.running = false; S.finished = true;
  html.classList.remove('building');
  body.classList.remove('building');
  body.classList.add('finished');
  intro.classList.add('hide');
  $$('[data-build]').forEach(el => {
    el.classList.add('built');
    if(el._chars) el._chars.forEach(c => c.classList.add('on'));
  });
  S.agents.forEach(a => { a.el.style.opacity = '0'; });
  hudStatus.textContent = 'READY';
  hudBar.style.width = '100%';
  hudAgents.textContent = '0/' + AGENT_COUNT;
  hudLayers.textContent = S.layers.length + '/' + S.layers.length;
  countUpAll();
}

/* ───────── task dispatch ───────── */
function dispatch(){
  const idle = S.agents.filter(a => a.state === 'idle');
  let i = 0;
  while(S.pending.length && i < idle.length && idle[i]){
    const agent = idle[i];
    const el = S.pending.shift();
    agent.task = el;
    agent.state = 'fly';
    agent.p = 0;
    agent.workT = 0;
    agent.shown = 0;
    agent.el.style.opacity = '1';

    const r = el.getBoundingClientRect();
    const fromLeft = r.left < window.innerWidth / 2;
    agent.sx = fromLeft ? -40 : window.innerWidth + 40;
    agent.sy = 40 + Math.random() * (window.innerHeight * .55);
    agent.tx = r.left + 6;
    agent.ty = r.top + 10;
    const dist = Math.hypot(agent.tx - agent.sx, agent.ty - agent.sy);
    agent.dur = clamp(dist / 2400, .35, 1.05);
    agent.el.style.zIndex = String(10 + i);
    i++;
  }
}

/* ───────── per-frame update ───────── */
function update(dt){
  S.time += dt;

  /* advance layers */
  if(S.pending.length === 0){
    const layer = S.layers[S.layerIndex];
    if(layer && layer.els.every(el => el.classList.contains('built'))){
      S.layerIndex++;
      const next = S.layers[S.layerIndex];
      if(next){ S.pending = next.els.slice(); }
      else { finishBuild(); return; }
    }
  }
  dispatch();

  let active = 0;
  for(const a of S.agents){
    if(a.state === 'idle') continue;
    active++;

    if(a.state === 'fly'){
      a.p = Math.min(1, a.p + dt / a.dur);
      const e = easeIO(a.p);
      a.x = lerp(a.sx, a.tx, e);
      a.y = lerp(a.sy, a.ty, e);
      if(a.p >= 1){ a.state = 'work'; a.workT = 0; }
    }

    else if(a.state === 'work'){
      const el = a.task;
      a.workT += dt;
      if(el.dataset.type === 'chars'){
        const chars = prepareChars(el);
        const want = Math.min(chars.length, Math.floor(a.workT / .05));
        for(let i = a.shown; i < want; i++) chars[i].classList.add('on');
        a.shown = want;
        a.label.classList.add('typing');
        a.label.innerHTML = 'typing<span class="agent-caret"></span>';
        if(want >= chars.length && chars.length){
          finishTask(a);
        }
      } else {
        if(a.workT > .26){ finishTask(a); }
      }
    }

    a.el.style.transform = `translate3d(${Math.round(a.x)}px,${Math.round(a.y)}px,0)`;
  }

  /* hud */
  hudAgents.textContent = active + '/' + AGENT_COUNT;
  hudLayers.textContent = S.layerIndex + '/' + S.layers.length;
  hudSpeed.textContent  = S.speed === 1 ? '1×' : '0.45×';
  hudBar.style.width = (S.total ? (S.built / S.total * 100) : 0) + '%';
}

function finishTask(a){
  const el = a.task;
  el.classList.add('built');
  el.classList.add(fxClassFor(el));
  setTimeout(() => el.classList.remove('fx-up', 'fx-drop', 'fx-fade'), 700);
  if(el._chars) el._chars.forEach(c => c.classList.add('on'));
  S.built++;
  a.state = 'idle';
  a.task = null;
  a.label.classList.remove('typing');
  a.label.textContent = 'agent-' + String(S.agents.indexOf(a) + 1).padStart(2, '0');
  a.el.style.opacity = '0';
}

function finishBuild(){
  S.running = false;
  S.finished = true;
  html.classList.remove('building');
  body.classList.remove('building');
  body.classList.add('finished');
  hudStatus.textContent = 'READY';
  hudLayers.textContent = S.layers.length + '/' + S.layers.length;
  hudBar.style.width = '100%';
  countUpAll();
}

/* ───────── loop ───────── */
let last = 0;
function loop(ts){
  if(!S.running) return;
  const dt = Math.min(.05, (ts - last) / 1000 || .016);
  last = ts;
  update(dt * S.speed);
  if(S.running) requestAnimationFrame(loop);
}

/* ───────── counters ───────── */
function animateCount(el){
  const to = parseInt(el.dataset.to || '0', 10);
  const dur = 1100;
  const t0 = performance.now();
  const tick = now => {
    const p = clamp((now - t0) / dur, 0, 1);
    const e = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(to * e);
    if(p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function countUpAll(){
  $$('.count').forEach(el => { if(el.dataset.counted !== '1'){ el.dataset.counted = '1'; animateCount(el); } });
}

/* ───────── post-build niceties ───────── */
function initInteractions(){
  const nav = $('#nav');
  const onScroll = () => nav.classList.toggle('stuck', window.scrollY > 12);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive:true });

  /* tile spotlight */
  $$('.tile').forEach(tile => {
    tile.addEventListener('mousemove', e => {
      const r = tile.getBoundingClientRect();
      tile.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
      tile.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
    });
  });

  /* magnetic buttons */
  if(window.matchMedia('(pointer:fine)').matches){
    $$('.btn').forEach(b => {
      b.addEventListener('mousemove', e => {
        const r = b.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) / 8;
        const dy = (e.clientY - (r.top + r.height / 2)) / 8;
        b.style.transform = `translate(${clamp(dx, -7, 7)}px, ${clamp(dy, -5, 5)}px)`;
      });
      b.addEventListener('mouseleave', () => { b.style.transform = ''; });
    });
  }

  /* count up when the stats scroll into view */
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if(e.isIntersecting){
        animateCount(e.target);
        io.unobserve(e.target);
      }
    });
  }, { threshold:.4 });
  $$('.count').forEach(c => io.observe(c));
}

/* ───────── keys + buttons ───────── */
$('#introBtn').addEventListener('click', beginBuild);
intro.addEventListener('click', e => { if(e.target === intro) beginBuild(); });

document.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if(k === ' ' || e.code === 'Space'){
    e.preventDefault();
    if(!S.started) beginBuild();
    else if(S.running) skipBuild();
    return;
  }
  if(k === 'r'){
    if(!S.started){ beginBuild(); return; }
    if(S.finished || S.running){ resetBuild(); }
    return;
  }
  if(k === 'a'){
    S.speed = S.speed === 1 ? .45 : 1;
    hudSpeed.textContent = S.speed === 1 ? '1×' : '0.45×';
    if(!S.started) beginBuild();
    return;
  }
  if(k === 'escape' && S.running) skipBuild();
});

/* ───────── boot ───────── */
initInteractions();

if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){
  intro.classList.add('hide');
  $$('[data-build]').forEach(el => el.classList.add('built'));
  body.classList.add('finished');
  hudStatus.textContent = 'READY';
  countUpAll();
} else {
  hudStatus.textContent = 'STANDBY';
}

})();
