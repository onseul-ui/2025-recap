// ---------- 상태 ----------
const STORE_KEY = 'between-years-v2';

function defaultState() {
  const on = {};
  for (const s of RECAP.sections) on[s.id] = !s.defaultOff;
  const share = {};
  for (const s of RECAP.share) share[s.id] = s.on;
  return {
    name: '',
    pos: null,
    resume: {},
    done: {},
    recap: { on, a: {}, awardPick: [], share, include: {} },
    vision: { areas: [], a: {}, letter: '', include: { letter: false } }
  };
}

function loadState() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    if (s && s.recap && s.vision) return s;
  } catch (e) { /* 저장소를 못 쓰는 환경 */ }
  return defaultState();
}

let state = loadState();
// 사진은 용량 때문에 저장하지 않고 메모리에만 둔다.
const photos = { award: null };

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* 무시 */ }
}

// ---------- DOM 헬퍼 ----------
const $ = (sel) => document.querySelector(sel);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.appendChild(typeof kid === 'string' || typeof kid === 'number' ? document.createTextNode(String(kid)) : kid);
  }
  return el;
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

function autoGrow(el) {
  const fit = () => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };
  el.addEventListener('input', fit);
  requestAnimationFrame(fit);
  return el;
}

const hasText = (v) => (Array.isArray(v) ? v.length > 0 : !!(v && String(v).trim()));
const optLabel = (o) => (typeof o === 'string' ? o : o.label);
const optEmoji = (o) => (typeof o === 'string' ? '' : o.emoji || '');

// ---------- 입력 위젯 ----------
function textInput(store, id, placeholder) {
  return h('input', {
    class: 'input', type: 'text', value: store[id] || '', placeholder: placeholder || '',
    oninput: (e) => { store[id] = e.target.value; save(); }
  });
}

function textArea(store, id, placeholder, rows = 3) {
  return autoGrow(h('textarea', {
    class: 'input', rows: String(rows), placeholder: placeholder || '',
    oninput: (e) => { store[id] = e.target.value; save(); }
  }, store[id] || ''));
}

// 여러 개 고르기. groups가 있으면 묶음 제목과 함께 보여준다.
function chips(q, store) {
  const groups = q.groups || [{ options: q.options }];
  const all = groups.flatMap((g) => g.options);
  const exclusive = q.exclusive || [];
  const box = h('div', { class: 'chips-wrap' });
  const val = () => store[q.id] || [];
  const set = (v) => { store[q.id] = v; save(); draw(); };
  const draw = () => {
    box.textContent = '';
    const custom = val().filter((v) => !all.includes(v));
    groups.forEach((g, gi) => {
      if (g.label) box.append(h('p', { class: 'chip-group-label' }, g.label));
      const row = h('div', { class: 'chips' });
      const opts = gi === groups.length - 1 ? [...g.options, ...custom] : g.options;
      for (const o of opts) {
        const on = val().includes(o);
        row.append(h('button', {
          type: 'button', class: 'chip' + (on ? ' on' : ''),
          onclick: () => {
            if (on) return set(val().filter((x) => x !== o));
            if (exclusive.includes(o)) return set([o]);
            const base = val().filter((x) => !exclusive.includes(x));
            if (base.length >= q.max) return toast(COPY.toast.max(q.max));
            set([...base, o]);
          }
        }, o));
      }
      box.append(row);
    });
    if (q.custom) {
      const inp = h('input', { class: 'chip-input', type: 'text', placeholder: '직접 입력', maxlength: '20' });
      const add = () => {
        const t = inp.value.trim();
        if (!t) return;
        if (val().includes(t)) { inp.value = ''; return; }
        const base = val().filter((x) => !exclusive.includes(x));
        if (base.length >= q.max) return toast(COPY.toast.max(q.max));
        set([...base, t]);
      };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } });
      box.append(h('div', { class: 'chip-add' }, inp, h('button', { type: 'button', class: 'chip-add-btn', onclick: add }, '추가')));
    }
  };
  draw();
  return box;
}

// 카드 중 하나 고르기. q.custom이 있으면 마지막에 직접 작성 칸이 붙는다.
function cardSelect(q, store) {
  const box = h('div');
  const labels = q.options.map(optLabel);
  let customOpen = hasText(store[q.id]) && !labels.includes(store[q.id]);
  const draw = () => {
    box.textContent = '';
    const grid = h('div', { class: 'opt-grid' + (q.options.some(optEmoji) ? ' with-emoji' : '') });
    for (const o of q.options) {
      const label = optLabel(o);
      const on = store[q.id] === label;
      grid.append(h('button', {
        type: 'button', class: 'opt-card' + (on ? ' on' : ''),
        onclick: () => { store[q.id] = on ? undefined : label; customOpen = false; save(); draw(); }
      }, optEmoji(o) ? h('span', { class: 'opt-emoji' }, optEmoji(o)) : null, h('span', { class: 'opt-label' }, label)));
    }
    if (q.custom) {
      grid.append(h('button', {
        type: 'button', class: 'opt-card' + (customOpen ? ' on' : ''),
        onclick: () => {
          customOpen = !customOpen;
          if (!customOpen || labels.includes(store[q.id])) store[q.id] = undefined;
          save();
          draw();
          if (customOpen) box.querySelector('input').focus();
        }
      }, h('span', { class: 'opt-label' }, q.custom)));
    }
    box.append(grid);
    if (customOpen) box.append(h('input', {
      class: 'input', type: 'text', maxlength: '40', value: labels.includes(store[q.id]) ? '' : store[q.id] || '',
      oninput: (e) => { store[q.id] = e.target.value; save(); }
    }));
  };
  draw();
  return box;
}

function stepSelect(q, store) {
  const box = h('div', { class: 'step-list' });
  const draw = () => {
    box.textContent = '';
    for (const o of q.options) {
      const on = store[q.id] === o;
      box.append(h('button', {
        type: 'button', class: 'step-opt' + (on ? ' on' : ''),
        onclick: () => { store[q.id] = on ? undefined : o; save(); draw(); }
      }, o));
    }
  };
  draw();
  return box;
}

function scale(q, store) {
  const box = h('div', { class: 'scale' });
  const draw = () => {
    box.textContent = '';
    const row = h('div', { class: 'scale-row' });
    for (let i = 1; i <= 5; i++) {
      row.append(h('button', {
        type: 'button', class: 'scale-dot' + (store[q.id] === i ? ' on' : ''), 'aria-label': `${i}`,
        onclick: () => { store[q.id] = store[q.id] === i ? undefined : i; save(); draw(); }
      }, String(i)));
    }
    box.append(row, h('div', { class: 'scale-labels' },
      h('span', null, q.labels[0]), q.mid ? h('span', { class: 'mid' }, q.mid) : null, h('span', null, q.labels[1])));
  };
  draw();
  return box;
}

function field(q, store) {
  const wrap = h('div', { class: 'q' }, h('p', { class: 'q-text' }, q.text, q.required ? h('span', { class: 'req' }, ' *') : null));
  if (q.hint) wrap.append(h('p', { class: 'hint q-hint' }, q.hint));
  if (q.type === 'card') wrap.append(cardSelect(q, store));
  else if (q.type === 'steps') wrap.append(stepSelect(q, store));
  else if (q.type === 'chips') wrap.append(chips(q, store));
  else if (q.type === 'scale') wrap.append(scale(q, store));
  return wrap;
}

function noteField(store, id, placeholder) {
  return h('div', { class: 'q note-field' },
    h('p', { class: 'q-text' }, COPY.noteLabel),
    textArea(store, id, placeholder, 2));
}

function toggleSwitch(on, onChange, label) {
  return h('button', {
    type: 'button', role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-label': label,
    class: 'switch' + (on ? ' on' : ''), onclick: () => onChange(!on)
  }, h('span', { class: 'knob' }));
}

// ---------- 사진 처리 (HEIC 포함, 메모리 절약을 위해 축소) ----------
let heicLoader = null;
function loadHeicLib() {
  if (window.heic2any) return Promise.resolve();
  if (!heicLoader) {
    heicLoader = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js';
      s.onload = resolve;
      s.onerror = () => { heicLoader = null; reject(new Error('heic2any load failed')); };
      document.head.appendChild(s);
    });
  }
  return heicLoader;
}

function blobToImage(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode failed')); };
    img.src = url;
  });
}

async function shrink(blob, max) {
  const img = await blobToImage(blob);
  const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * s);
  c.height = Math.round(img.naturalHeight * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const url = c.toDataURL('image/jpeg', 0.86);
  c.width = c.height = 0;
  return url;
}

async function processImage(file, max = 1400) {
  try {
    return await shrink(file, max);
  } catch (e) {
    const heic = /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
    if (!heic) throw e;
    await loadHeicLib();
    const out = await window.heic2any({ blob: file, toType: 'image/jpeg', quality: 0.9 });
    return shrink(Array.isArray(out) ? out[0] : out, max);
  }
}

function loadImg(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function photoPicker({ current, onPick }) {
  const input = h('input', { type: 'file', accept: 'image/*', class: 'hidden' });
  const photo = h('div', { class: 'polaroid-photo' });
  const box = h('div', { class: 'polaroid-frame' }, photo, h('div', { class: 'polaroid-label' }));
  const draw = (src, busy) => {
    photo.textContent = '';
    photo.style.backgroundImage = src && !busy ? `url(${src})` : '';
    photo.classList.toggle('has-image', !!src && !busy);
    photo.append(h('span', { class: busy ? 'busy' : null }, busy ? COPY.photoBusy : '+'));
  };
  input.addEventListener('change', async () => {
    const f = input.files && input.files[0];
    input.value = '';
    if (!f) return;
    draw(null, true);
    try {
      const url = await processImage(f);
      onPick(url);
      draw(url);
    } catch (e) {
      draw(current());
      toast(COPY.toast.photoFail);
    }
  });
  box.addEventListener('click', () => input.click());
  draw(current());
  return h('div', null, input, box);
}

// ---------- 흐름 ----------
const activeSections = () => RECAP.sections.filter((s) => state.recap.on[s.id]);
const areaById = (id) => VISION.areas.find((a) => a.id === id);

function steps(flow) {
  if (flow === 'recap') return ['r-intro', ...activeSections().map((s) => 'r-sec:' + s.id), 'r-awards', 'r-letgo', 'r-result'];
  return ['v-priority', ...state.vision.areas.map((id) => 'v-area:' + id), 'v-my', 'v-board', 'v-letter', 'v-result'];
}

let flow = null;
let stepIdx = 0;

function go(f, i) {
  flow = f;
  stepIdx = f ? Math.min(i || 0, steps(f).length - 1) : 0;
  state.pos = f ? { flow: f, step: stepIdx } : null;
  if (f) state.resume[f] = stepIdx;
  save();
  render();
  window.scrollTo(0, 0);
}

function next(validate) {
  if (validate && !validate()) return;
  go(flow, stepIdx + 1);
}

function render() {
  const app = $('#app');
  app.textContent = '';
  if (!flow) { app.append(renderHome()); return; }
  const list = steps(flow);
  const id = list[stepIdx];
  app.append(h('div', { class: 'page' },
    h('div', { class: 'page-header' },
      h('button', { type: 'button', class: 'back-btn', onclick: () => (stepIdx > 0 ? go(flow, stepIdx - 1) : go(null)) }, stepIdx > 0 ? '← 이전' : '← 처음으로'),
      h('span', { class: 'page-number' }, `${stepIdx + 1} / ${list.length}`)),
    renderStep(id)));
}

function nextButton(label, onClick) {
  return h('button', { type: 'button', class: 'next-btn', onclick: onClick }, label);
}

function head(kicker, title, desc) {
  return h('div', null,
    kicker ? h('p', { class: 'kicker' }, kicker) : null,
    h('h2', { class: 'page-title' }, title),
    desc ? h('p', { class: 'page-desc' }, desc) : null);
}

function renderStep(id) {
  const [kind, arg] = id.split(':');
  switch (kind) {
    case 'r-intro': return stepRecapIntro();
    case 'r-sec': return stepRecapSection(RECAP.sections.find((s) => s.id === arg));
    case 'r-awards': return stepAwards();
    case 'r-letgo': return stepLetGo();
    case 'r-result': return stepRecapResult();
    case 'v-priority': return stepPriority();
    case 'v-area': return stepArea(areaById(arg));
    case 'v-my': return stepMy();
    case 'v-board': return stepBoard();
    case 'v-letter': return stepLetter();
    case 'v-result': return stepVisionResult();
  }
  return h('div');
}

// ---------- 홈 ----------
function renderHome() {
  const c = COPY.home;
  const enter = (f) => {
    if (!state.name.trim()) { toast(COPY.toast.name); $('#name').focus(); return; }
    go(f, state.resume[f] || 0);
  };
  return h('div', { class: 'landing-content' },
    h('p', { class: 'kicker' }, c.kicker),
    h('p', { class: 'title' }, c.title),
    h('p', { class: 'subtitle' }, c.subtitle),
    h('div', { class: 'name-input-container' },
      h('input', { id: 'name', class: 'name-input', type: 'text', placeholder: c.namePlaceholder, maxlength: '12', value: state.name, oninput: (e) => { state.name = e.target.value; save(); } })),
    h('div', { class: 'menu' }, c.menus.map((m, i) => {
      const status = state.done[m.flow] ? c.done : state.resume[m.flow] ? c.resume : null;
      return h('button', { type: 'button', class: 'menu-card' + (i === 0 ? ' dark' : ''), onclick: () => enter(m.flow) },
        h('span', { class: 'menu-kicker' }, m.kicker, status ? h('span', { class: 'menu-status' }, ` · ${status}`) : null),
        h('span', { class: 'menu-title' }, m.title),
        h('span', { class: 'menu-desc' }, m.desc));
    })),
    h('p', { class: 'home-note' }, c.note),
    h('button', {
      type: 'button', class: 'link',
      onclick: () => {
        if (!confirm(c.resetConfirm)) return;
        state = defaultState();
        photos.award = null;
        save();
        render();
      }
    }, c.reset));
}

// ---------- 회고 단계 ----------
function stepRecapIntro() {
  const it = RECAP.intro;
  const list = h('div', { class: 'toc' });
  for (const s of RECAP.sections) {
    const on = state.recap.on[s.id];
    list.append(h('div', { class: 'toc-row' + (on ? '' : ' off') },
      h('span', { class: 'toc-no' }, s.no),
      h('span', { class: 'toc-title' }, s.title, ' ', s.emoji),
      toggleSwitch(on, (v) => { state.recap.on[s.id] = v; save(); render(); }, s.title)));
  }
  for (const s of [RECAP.awards, RECAP.letgo]) {
    list.append(h('div', { class: 'toc-row' }, h('span', { class: 'toc-no' }, s.no), h('span', { class: 'toc-title' }, s.title, ' ', s.emoji)));
  }
  return h('section', null,
    head(it.kicker, it.title, it.subtitle),
    h('p', { class: 'lead' }, it.note),
    list,
    nextButton(it.start, () => next()));
}

function stepRecapSection(sec) {
  const store = state.recap.a;
  const body = h('section', null, head(`${sec.no} · ${sec.en}`, `${sec.title} ${sec.emoji}`, sec.desc));
  for (const q of sec.questions) body.append(field(q, store));
  body.append(noteField(store, sec.id + '_note', sec.note));
  body.append(nextButton('다음', () => next(() => {
    for (const q of sec.questions) {
      if (q.required && !hasText(store[q.id])) { toast(COPY.toast.required); return false; }
    }
    return true;
  })));
  return body;
}

function stepAwards() {
  const aw = RECAP.awards;
  const store = state.recap.a;
  const body = h('section', null, head(`${aw.no} · ${aw.en}`, `${aw.title} ${aw.emoji}`, aw.desc), h('p', { class: 'lead' }, aw.hint));
  const grid = h('div', { class: 'opt-grid with-emoji' });
  const answers = h('div', { class: 'award-answers' });
  const draw = () => {
    grid.textContent = '';
    answers.textContent = '';
    const pick = state.recap.awardPick;
    for (const it of aw.items) {
      const on = pick.includes(it.id);
      grid.append(h('button', {
        type: 'button', class: 'opt-card' + (on ? ' on' : ''),
        onclick: () => {
          if (on) state.recap.awardPick = pick.filter((x) => x !== it.id);
          else if (pick.length >= aw.max) return toast(COPY.toast.max(aw.max));
          else state.recap.awardPick = [...pick, it.id];
          save();
          draw();
        }
      }, h('span', { class: 'opt-emoji' }, it.emoji), h('span', { class: 'opt-label' }, it.text)));
    }
    for (const id of state.recap.awardPick) {
      const it = aw.items.find((x) => x.id === id);
      answers.append(h('div', { class: 'q' },
        h('p', { class: 'q-text' }, `${it.emoji} ${it.text}`),
        it.type === 'photo'
          ? h('div', { class: 'award-photo' }, photoPicker({ current: () => photos.award, onPick: (u) => { photos.award = u; } }), h('p', { class: 'hint' }, COPY.photoNote))
          : textInput(store, id, aw.placeholder)));
    }
  };
  draw();
  body.append(grid, answers, nextButton('다음', () => next()));
  return body;
}

function stepLetGo() {
  const lg = RECAP.letgo;
  return h('section', null,
    head(`${lg.no} · ${lg.en}`, `${lg.title} ${lg.emoji}`, lg.desc),
    field(lg.letgo, state.recap.a),
    field(lg.keep, state.recap.a),
    nextButton(lg.button, () => next()));
}

// ---------- 비전보드 단계 ----------
function stepPriority() {
  const p = VISION.priority;
  const grid = h('div', { class: 'areas' });
  const draw = () => {
    grid.textContent = '';
    for (const a of VISION.areas) {
      const idx = state.vision.areas.indexOf(a.id);
      grid.append(h('button', {
        type: 'button', class: 'area' + (idx >= 0 ? ' on' : ''),
        onclick: () => {
          if (idx >= 0) state.vision.areas.splice(idx, 1);
          else if (state.vision.areas.length >= p.max) return toast(COPY.toast.max(p.max));
          else state.vision.areas.push(a.id);
          save();
          draw();
        }
      },
        h('span', { class: 'area-rank' }, idx >= 0 ? String(idx + 1) : '○'),
        h('span', { class: 'area-emoji' }, a.emoji),
        h('span', { class: 'area-title' }, a.title)));
    }
  };
  draw();
  return h('section', null,
    head(p.kicker, p.title, p.hint),
    grid,
    nextButton('다음', () => next(() => {
      if (!state.vision.areas.length) { toast(COPY.toast.priority); return false; }
      return true;
    })));
}

function stepArea(area) {
  const rank = state.vision.areas.indexOf(area.id) + 1;
  const body = h('section', null, head(`STEP 2 · ${rank}순위`, `${area.title} ${area.emoji}`, null));
  area.q.forEach((q, i) => body.append(field({ id: `${area.id}_q${i}`, type: 'chips', max: VISION.areaMax, text: q.text, options: q.options }, state.vision.a)));
  body.append(nextButton('다음', () => next()));
  return body;
}

function stepMy() {
  const m = VISION.my;
  const body = h('section', null, head(m.kicker, m.title, m.subtitle));
  for (const q of m.questions) body.append(field(q, state.vision.a));
  body.append(nextButton('다음', () => next()));
  return body;
}

function stepBoard() {
  const b = VISION.board;
  return h('section', null,
    head(b.kicker, b.title, b.subtitle),
    field(b.question, state.vision.a),
    h('p', { class: 'hint' }, b.hint),
    nextButton('다음', () => next()));
}

function stepLetter() {
  const l = VISION.letter;
  const ta = autoGrow(h('textarea', {
    class: 'input letter', rows: '10', placeholder: l.placeholder,
    oninput: (e) => { state.vision.letter = e.target.value; save(); }
  }, state.vision.letter));
  const helpers = h('div', { class: 'chips' }, l.helpers.map((s) => h('button', {
    type: 'button', class: 'chip',
    onclick: () => {
      const cur = state.vision.letter;
      state.vision.letter = cur + (cur && !cur.endsWith('\n') ? '\n' : '') + s + ' ';
      ta.value = state.vision.letter;
      ta.dispatchEvent(new Event('input'));
      ta.focus();
    }
  }, s)));
  return h('section', null,
    head(l.kicker, l.title, l.subtitle),
    h('div', { class: 'q' }, h('p', { class: 'chip-group-label' }, l.helperTitle), helpers),
    h('div', { class: 'q' }, ta),
    h('p', { class: 'hint' }, l.note),
    nextButton(l.done, () => next()),
    h('button', { type: 'button', class: 'ghost-btn', onclick: () => next() }, l.skip));
}

// ---------- 카드 그리기 (2025 버전 스타일: 흰 배경, 얇은 글씨, 폴라로이드) ----------
const C = { bg: '#ffffff', ink: '#1a1a1a', sub: '#666666', mute: '#999999', line: '#e0e0e0', soft: '#fafafa', empty: '#f5f5f5' };
const FONT = (w, s) => `${w} ${s}px Pretendard, -apple-system, "Apple SD Gothic Neo", sans-serif`;
const W = 1080;
const H = 1920;

async function ensureFonts(str) {
  if (!document.fonts) return;
  const sample = str + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789·“”#';
  try {
    await Promise.race([Promise.all([300, 400].map((w) => document.fonts.load(FONT(w, 40), sample))), sleep(5000)]);
  } catch (e) { /* 폰트가 없어도 기본 글꼴로 그린다 */ }
}

function newCanvas(w, hgt) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = hgt;
  const ctx = c.getContext('2d');
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, w, hgt);
  return [c, ctx];
}

function wrap(ctx, str, maxW) {
  const lines = [];
  for (const para of String(str || '').split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const cand = line ? line + ' ' + word : word;
      if (ctx.measureText(cand).width <= maxW) { line = cand; continue; }
      if (line) lines.push(line);
      if (ctx.measureText(word).width <= maxW) { line = word; continue; }
      line = '';
      for (const ch of word) {
        if (line && ctx.measureText(line + ch).width > maxW) { lines.push(line); line = ch; } else line += ch;
      }
    }
    lines.push(line);
  }
  return lines;
}

function clamp(ctx, lines, max, maxW) {
  if (lines.length <= max) return lines;
  const out = lines.slice(0, max);
  let last = out[max - 1];
  while (last && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
  out[max - 1] = last + '…';
  return out;
}

function measureLines(ctx, str, font, maxW, maxLines) {
  ctx.font = font;
  return clamp(ctx, wrap(ctx, str, maxW), maxLines, maxW);
}

// 여러 줄 텍스트를 그리고 마지막 줄의 기준선 y를 돌려준다.
function text(ctx, str, x, y, { font, color = C.ink, maxW, lh, maxLines = 99, align = 'left' }) {
  const lines = measureLines(ctx, str, font, maxW, maxLines);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  ctx.textAlign = 'left';
  return y + (lines.length - 1) * lh;
}

function spaced(ctx, str, x, y, sp, align = 'left') {
  const chars = [...str];
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + sp * (chars.length - 1);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  ctx.textAlign = 'left';
  chars.forEach((ch, i) => { ctx.fillText(ch, cx, y); cx += widths[i] + sp; });
  return total;
}

function label(ctx, str, x, y, align = 'center') {
  ctx.fillStyle = C.mute;
  ctx.font = FONT(400, 22);
  spaced(ctx, str, x, y, 5, align);
}

function rule(ctx, cx, y, w) {
  ctx.fillStyle = C.line;
  ctx.fillRect(cx - w / 2, y, w, 2);
}

// 상단 제목 영역. 구분선 아래 y를 돌려준다.
function header(ctx, w, { kicker, title, sub, page }) {
  label(ctx, kicker, w / 2, 140);
  if (page) {
    ctx.fillStyle = C.mute;
    ctx.font = FONT(300, 22);
    spaced(ctx, page, w - 80, 70, 3, 'right');
  }
  let size = 72;
  ctx.font = FONT(300, size);
  while (size > 40 && ctx.measureText(title).width > w - 160) { size -= 4; ctx.font = FONT(300, size); }
  ctx.fillStyle = C.ink;
  ctx.textAlign = 'center';
  ctx.fillText(title, w / 2, 240);
  ctx.textAlign = 'left';
  let y = 240;
  if (sub) y = text(ctx, sub, w / 2, 304, { font: FONT(300, 32), color: C.sub, maxW: w - 160, lh: 44, maxLines: 1, align: 'center' });
  rule(ctx, w / 2, y + 56, 120);
  return y + 58;
}

function footer(ctx, w, hgt, str) {
  ctx.fillStyle = C.mute;
  ctx.font = FONT(300, 22);
  spaced(ctx, str, w / 2, hgt - 80, 3, 'center');
}

function softShadow(ctx, on) {
  ctx.shadowColor = on ? 'rgba(0,0,0,0.10)' : 'transparent';
  ctx.shadowBlur = on ? 16 : 0;
  ctx.shadowOffsetY = on ? 4 : 0;
}

function hashtags(ctx, words, cx, y, maxW, size = 40) {
  if (!words.length) return y;
  return text(ctx, words.map((k) => '#' + k).join('   '), cx, y, { font: FONT(400, size), maxW, lh: size * 1.5, maxLines: 2, align: 'center' });
}

function drawCover(ctx, img, x, y, w, hgt) {
  const ir = img.width / img.height;
  const br = w / hgt;
  let sx = 0, sy = 0, sw = img.width, sh = img.height;
  if (ir > br) { sw = img.height * br; sx = (img.width - sw) / 2; } else { sh = img.width / br; sy = (img.height - sh) / 2; }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, hgt);
}

function polaroid(ctx, img, x, y, w, hgt, caption) {
  const side = Math.max(10, Math.round(w * 0.04));
  const bottom = Math.max(side * 3, caption ? 64 : 0);
  softShadow(ctx, true);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, w, hgt);
  softShadow(ctx, false);
  ctx.fillStyle = C.empty;
  ctx.fillRect(x + side, y + side, w - side * 2, hgt - side - bottom);
  if (img) drawCover(ctx, img, x + side, y + side, w - side * 2, hgt - side - bottom);
  if (caption) {
    ctx.fillStyle = C.sub;
    ctx.font = FONT(300, Math.min(26, bottom * 0.4));
    ctx.textAlign = 'center';
    ctx.fillText(caption, x + w / 2, y + hgt - bottom / 2 + 9, w - side * 2);
    ctx.textAlign = 'left';
  }
}

function dots(ctx, v, x, y, r = 13, gap = 50) {
  for (let d = 0; d < 5; d++) {
    ctx.beginPath();
    ctx.arc(x + d * gap, y, r, 0, Math.PI * 2);
    if (d < v) { ctx.fillStyle = C.ink; ctx.fill(); } else { ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.stroke(); }
  }
}

// ----- 회고 카드 -----
const recapQuestion = (id) => RECAP.sections.flatMap((s) => s.questions).find((q) => q.id === id);
const sectionOn = (id) => !!state.recap.on[id];
const recapFooter = (ctx) => footer(ctx, W, H, `${state.name} · 2026 연말 회고`);

function cardYear(page) {
  const a = state.recap.a;
  const [c, ctx] = newCanvas(W, H);
  let y = header(ctx, W, { kicker: 'MY 2026 · YEAR IN REVIEW', page, title: a.r01_1, sub: null });
  const opt = recapQuestion('r01_1').options.find((o) => o.label === a.r01_1);
  if (opt && opt.emoji) {
    ctx.font = FONT(400, 150);
    ctx.textAlign = 'center';
    ctx.fillText(opt.emoji, W / 2, y + 240);
    ctx.textAlign = 'left';
    y += 260;
  }
  if (hasText(a.r01_2)) {
    y += 130;
    label(ctx, 'MY YEAR IN KEYWORDS', W / 2, y);
    y = hashtags(ctx, a.r01_2, W / 2, y + 90, 880, 48);
  }
  const changes = (a.r01_4 || []).slice(0, 3);
  if (changes.length) {
    y += 160;
    label(ctx, '올해 나에게 찾아온 변화', W / 2, y);
    y += 40;
    for (const ch of changes) {
      y += 80;
      text(ctx, ch, W / 2, y, { font: FONT(300, 40), maxW: 860, lh: 50, maxLines: 1, align: 'center' });
    }
  }
  recapFooter(ctx);
  return c;
}

function cardFeelings(page) {
  const list = (state.recap.a.r01_3 || []).slice(0, 5);
  const [c, ctx] = newCanvas(W, H);
  header(ctx, W, { kicker: 'THE FEELINGS OF 2026', page, title: '나의 감정들', sub: '올해 내가 자주 느꼈던 감정' });
  const rows = list.length <= 2 ? [list] : list.length === 3 ? [list.slice(0, 2), list.slice(2)] : list.length === 4 ? [list.slice(0, 2), list.slice(2)] : [list.slice(0, 2), list.slice(2, 3), list.slice(3)];
  const r = 160;
  const gap = 50;
  const total = rows.length * r * 2 + (rows.length - 1) * gap;
  const top = 450 + (H - 200 - 450 - total) / 2;
  rows.forEach((row, ri) => {
    const cy = top + r + ri * (r * 2 + gap);
    row.forEach((word, i) => {
      const cx = W / 2 + (i - (row.length - 1) / 2) * (r * 2 + gap);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = C.soft;
      ctx.fill();
      ctx.strokeStyle = C.line;
      ctx.lineWidth = 2;
      ctx.stroke();
      text(ctx, word, cx, cy + 15, { font: FONT(400, 44), maxW: r * 1.7, lh: 52, maxLines: 1, align: 'center' });
    });
  });
  recapFooter(ctx);
  return c;
}

function cardValues(page) {
  const list = (state.recap.a.r02_2 || []).slice(0, 3);
  const [c, ctx] = newCanvas(W, H);
  let y = header(ctx, W, { kicker: 'WHAT MATTERS TO ME', page, title: '나의 가치관', sub: null });
  y += 260;
  list.forEach((v, i) => {
    ctx.fillStyle = C.mute;
    ctx.font = FONT(300, 30);
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1).padStart(2, '0'), W / 2, y);
    ctx.fillStyle = C.ink;
    ctx.font = FONT(300, 84);
    ctx.fillText(v, W / 2, y + 120, 900);
    ctx.textAlign = 'left';
    y += 200;
    if (i < list.length - 1) rule(ctx, W / 2, y, 60);
    y += 140;
  });
  recapFooter(ctx);
  return c;
}

async function cardAwards(page) {
  const a = state.recap.a;
  const [c, ctx] = newCanvas(W, H);
  let y = header(ctx, W, { kicker: 'THE 2026 AWARDS', page, title: '올해의 어워즈 🏆', sub: RECAP.awards.desc });
  const items = state.recap.awardPick.map((id) => RECAP.awards.items.find((i) => i.id === id)).filter(Boolean);
  const photoItem = items.find((i) => i.type === 'photo');
  const withPhoto = photoItem && photos.award;
  const limit = withPhoto ? H - 760 : H - 200;
  y += 110;
  for (const it of items) {
    if (it.type === 'photo' || !hasText(a[it.id])) continue;
    if (y > limit - 100) break;
    ctx.fillStyle = C.mute;
    ctx.font = FONT(300, 26);
    ctx.textAlign = 'center';
    ctx.fillText(`${it.emoji} ${it.text}`, W / 2, y);
    y = text(ctx, a[it.id], W / 2, y + 62, { font: FONT(400, 42), maxW: 880, lh: 58, maxLines: 2, align: 'center' });
    y += 50;
    rule(ctx, W / 2, y, 60);
    y += 70;
  }
  if (withPhoto) {
    const img = await loadImg(photos.award);
    const ph = Math.min(640, H - 170 - Math.max(y, limit));
    const pw = ph * 0.84;
    polaroid(ctx, img, (W - pw) / 2, H - 170 - ph, pw, ph, `${photoItem.emoji} ${photoItem.text}`);
  }
  recapFooter(ctx);
  return c;
}

function cardLetGo(page) {
  const a = state.recap.a;
  const lg = (a.r10_1 || []).slice(0, 4);
  const kp = (a.r10_2 || []).slice(0, 4);
  const [c, ctx] = newCanvas(W, H);
  let y = header(ctx, W, { kicker: 'LET GO & KEEP', page, title: '두고 갈 것들, 가져갈 것들', sub: null });
  const block = (name, list, strike) => {
    if (!list.length) return;
    y += 140;
    label(ctx, name, W / 2, y);
    y += 30;
    for (const it of list) {
      y += 96;
      const line = measureLines(ctx, it, FONT(300, 48), 860, 1)[0];
      ctx.fillStyle = C.ink;
      ctx.textAlign = 'center';
      ctx.fillText(line, W / 2, y);
      if (strike) {
        const w = ctx.measureText(line).width;
        ctx.fillRect(W / 2 - w / 2 - 12, y - 17, w + 24, 3);
      }
      ctx.textAlign = 'left';
    }
  };
  block('LET GO', lg, true);
  block('KEEP', kp, false);
  ctx.fillStyle = C.sub;
  ctx.font = FONT(300, 34);
  ctx.textAlign = 'center';
  ctx.fillText('안녕, 2026. 고마웠어.', W / 2, H - 220);
  ctx.textAlign = 'left';
  recapFooter(ctx);
  return c;
}

function checkinRows() {
  const a = state.recap.a;
  const rows = [];
  for (const s of activeSections()) {
    for (const q of s.questions) {
      if ((q.type === 'scale' && typeof a[q.id] === 'number') || (q.type === 'steps' && hasText(a[q.id]))) rows.push({ q, v: a[q.id] });
    }
  }
  return rows;
}

function cardCheckin(page) {
  const rows = checkinRows().slice(0, 7);
  const [c, ctx] = newCanvas(W, H);
  let y = header(ctx, W, { kicker: 'MY 2026 CHECK-IN', page, title: '지금의 나', sub: null });
  y += 80;
  const step = Math.min(210, (H - 220 - y) / Math.max(rows.length, 1));
  for (const { q, v } of rows) {
    y += step * 0.4;
    text(ctx, q.text, W / 2, y, { font: FONT(300, 28), color: C.mute, maxW: 900, lh: 36, maxLines: 1, align: 'center' });
    if (typeof v === 'number') dots(ctx, v, W / 2 - 100, y + 62, 14, 50);
    else text(ctx, v, W / 2, y + 74, { font: FONT(400, 40), maxW: 900, lh: 50, maxLines: 1, align: 'center' });
    y += step * 0.6;
  }
  recapFooter(ctx);
  return c;
}

async function buildRecapCards() {
  await ensureFonts(JSON.stringify([state, RECAP]));
  const a = state.recap.a;
  const sh = state.recap.share;
  const list = [];
  if (sh.year && hasText(a.r01_1)) list.push(['올해의 테마와 키워드', cardYear]);
  if (sh.feelings && hasText(a.r01_3)) list.push(['올해의 감정', cardFeelings]);
  if (sh.values && sectionOn('s02') && hasText(a.r02_2)) list.push(['올해 중요해진 가치', cardValues]);
  const awardsReady = state.recap.awardPick.some((id) => (id === 'a07' ? photos.award : hasText(a[id])));
  if (sh.awards && awardsReady) list.push(['올해의 어워즈', cardAwards]);
  if (sh.letgo && (hasText(a.r10_1) || hasText(a.r10_2))) list.push(['LET GO & KEEP', cardLetGo]);
  if (sh.checkin && checkinRows().length) list.push(['나의 회고 척도', cardCheckin]);
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const canvas = await list[i][1](`${i + 1} / ${list.length}`);
    out.push({ title: list[i][0], canvas, name: `2026-회고-${i + 1}.jpg` });
  }
  return out;
}

// ----- 비전보드 카드 -----
const va = () => state.vision.a;
const boardTitle = () => (hasText(va().v4_1) ? va().v4_1 : 'MY 2027');
const areaPicks = (id) => [...(va()[`${id}_q0`] || []), ...(va()[`${id}_q1`] || [])];

// 사진 대신 이모지로 영역을 보여주는 폴라로이드 칸
function areaTile(ctx, area, rank, x, y, w, hgt) {
  softShadow(ctx, true);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, w, hgt);
  softShadow(ctx, false);
  const pad = Math.round(Math.min(w, hgt) * 0.05);
  ctx.fillStyle = C.soft;
  ctx.fillRect(x + pad, y + pad, w - pad * 2, hgt - pad * 2);
  ctx.fillStyle = C.mute;
  ctx.font = FONT(300, 22);
  ctx.fillText(String(rank).padStart(2, '0'), x + pad + 22, y + pad + 40);
  const es = Math.min(w, hgt) * 0.26;
  const picks = areaPicks(area.id).slice(0, 3);
  const titleGap = es * 0.25 + 50;
  const blockH = es + titleGap + (picks.length ? 70 : 0);
  let cy = y + hgt / 2 - blockH / 2 + es * 0.85;
  ctx.font = FONT(400, es);
  ctx.textAlign = 'center';
  ctx.fillText(area.emoji, x + w / 2, cy);
  cy += titleGap;
  ctx.fillStyle = C.ink;
  ctx.font = FONT(400, Math.min(40, w * 0.09));
  ctx.fillText(area.title, x + w / 2, cy, w - pad * 2 - 20);
  ctx.textAlign = 'left';
  if (picks.length) {
    text(ctx, picks.join(' · '), x + w / 2, cy + 60, { font: FONT(300, Math.min(28, w * 0.065)), color: C.sub, maxW: w - pad * 2 - 30, lh: 36, maxLines: 2, align: 'center' });
  }
}

function drawAreaTiles(ctx, x, y, w, hgt) {
  const ids = state.vision.areas;
  const g = 26;
  if (!ids.length) return;
  if (ids.length === 1) { areaTile(ctx, areaById(ids[0]), 1, x, y, w, hgt); return; }
  const topH = hgt * 0.55 - g / 2;
  areaTile(ctx, areaById(ids[0]), 1, x, y, w, topH);
  const rest = ids.slice(1);
  const cw = (w - g * (rest.length - 1)) / rest.length;
  rest.forEach((id, i) => areaTile(ctx, areaById(id), i + 2, x + i * (cw + g), y + topH + g, cw, hgt - topH - g));
}

function mottoLine(ctx, cx, y, maxW, size) {
  if (!hasText(va().v3_5)) return y;
  return text(ctx, `“${va().v3_5}”`, cx, y, { font: FONT(300, size), maxW, lh: size * 1.4, maxLines: 2, align: 'center' });
}

function cardBoardStory() {
  const [c, ctx] = newCanvas(W, H);
  const y = header(ctx, W, { kicker: '2027 VISION BOARD', title: boardTitle(), sub: null });
  drawAreaTiles(ctx, 80, y + 70, 920, 1430 - y - 70);
  let ky = 1550;
  if (hasText(va().v3_2)) ky = hashtags(ctx, va().v3_2, W / 2, ky, 900, 38) + 100;
  mottoLine(ctx, W / 2, ky, 900, 44);
  footer(ctx, W, H, 'HELLO, 2027.');
  return c;
}

function cardBoardLock() {
  const LW = 1170;
  const LH = 2532;
  const [c, ctx] = newCanvas(LW, LH);
  // 위쪽은 잠금화면 시계 자리로 비워둔다.
  label(ctx, `2027 VISION BOARD · ${boardTitle()}`, LW / 2, 1010);
  drawAreaTiles(ctx, 90, 1060, LW - 180, 930);
  let y = 2100;
  if (hasText(va().v3_2)) y = hashtags(ctx, va().v3_2, LW / 2, y, LW - 200, 38) + 100;
  mottoLine(ctx, LW / 2, y, LW - 220, 42);
  return c;
}

function cardMy() {
  const a = va();
  const [c, ctx] = newCanvas(W, H);
  let y = header(ctx, W, { kicker: 'MY NEXT CHAPTER', title: 'MY 2027', sub: null });
  const block = (name, draw) => { y += 120; label(ctx, name, W / 2, y); y = draw(y + 80); };
  if (hasText(a.v3_1)) block('THEME', (yy) => text(ctx, a.v3_1, W / 2, yy + 20, { font: FONT(300, 80), maxW: 880, lh: 90, maxLines: 1, align: 'center' }));
  if (state.vision.areas.length) block('MY PRIORITIES', (yy) => {
    state.vision.areas.forEach((id, i) => {
      const ar = areaById(id);
      text(ctx, `${i + 1}. ${ar.emoji} ${ar.title}`, W / 2, yy + i * 64, { font: FONT(300, 40), maxW: 860, lh: 50, maxLines: 1, align: 'center' });
    });
    return yy + (state.vision.areas.length - 1) * 64;
  });
  if (hasText(a.v3_3)) block('FEELINGS I WANT', (yy) => text(ctx, a.v3_3.join(' · '), W / 2, yy, { font: FONT(300, 40), maxW: 880, lh: 54, maxLines: 2, align: 'center' }));
  if (typeof a.v3_4 === 'number') block('MY PACE', (yy) => {
    const q = VISION.my.questions.find((x) => x.id === 'v3_4');
    dots(ctx, a.v3_4, W / 2 - 100, yy - 12, 14, 50);
    ctx.fillStyle = C.mute;
    ctx.font = FONT(300, 24);
    ctx.textAlign = 'right';
    ctx.fillText(q.labels[0], W / 2 - 150, yy - 2);
    ctx.textAlign = 'left';
    ctx.fillText(q.labels[1], W / 2 + 150, yy - 2);
    return yy;
  });
  if (hasText(a.v3_5)) {
    const by = Math.max(y + 110, H - 400);
    const bh = H - 160 - by;
    ctx.fillStyle = C.ink;
    ctx.fillRect(80, by, 920, bh);
    const lines = measureLines(ctx, a.v3_5, FONT(300, 46), 820, 2);
    text(ctx, a.v3_5, W / 2, by + bh / 2 - ((lines.length - 1) * 62) / 2 + 16, { font: FONT(300, 46), color: '#ffffff', maxW: 820, lh: 62, maxLines: 2, align: 'center' });
  }
  footer(ctx, W, H, `${state.name} · 2027 비전보드`);
  return c;
}

async function buildVisionCards() {
  await ensureFonts(JSON.stringify([state, VISION]));
  return [
    { title: '비전보드 · 스토리', canvas: cardBoardStory(), name: '2027-비전보드-스토리.jpg' },
    { title: '비전보드 · 잠금화면', canvas: cardBoardLock(), name: '2027-비전보드-잠금화면.jpg' },
    { title: 'MY 2027', canvas: cardMy(), name: '2027-MY.jpg' }
  ];
}

// ---------- 프롬프트 ----------
const NO_ANSWER = '응답하지 않음';
const letterTitle = () => VISION.letter.title.replace(/\s*✉️/, '');

function fmtAnswer(q, v) {
  if (q.type === 'scale') {
    if (typeof v !== 'number') return NO_ANSWER;
    const mid = q.mid ? `, 3 ${q.mid}` : '';
    return `${v}/5 (1 ${q.labels[0]}${mid}, 5 ${q.labels[1]})`;
  }
  if (!hasText(v)) return NO_ANSWER;
  return Array.isArray(v) ? v.join(', ') : String(v);
}

function recapData(include) {
  const a = state.recap.a;
  const out = [];
  for (const s of RECAP.sections) {
    out.push(`[${s.no} ${s.title}]`);
    if (!sectionOn(s.id) || include[s.id] === false) { out.push(NO_ANSWER, ''); continue; }
    for (const q of s.questions) out.push(`- ${q.text}: ${fmtAnswer(q, a[q.id])}`);
    out.push('');
  }
  const aw = RECAP.awards;
  out.push(`[${aw.no} ${aw.title}]`);
  const awards = state.recap.awardPick.map((id) => aw.items.find((i) => i.id === id)).filter(Boolean);
  if (include.awards === false || !awards.length) out.push(NO_ANSWER);
  else {
    for (const it of awards) {
      const v = it.type === 'photo' ? (photos.award ? '사진으로 기록함' : NO_ANSWER) : hasText(a[it.id]) ? `"${a[it.id].trim()}"` : NO_ANSWER;
      out.push(`- ${it.text}: ${v}`);
    }
  }
  out.push('');
  const lg = RECAP.letgo;
  out.push(`[${lg.no} ${lg.title}]`);
  if (include.letgo === false) out.push(NO_ANSWER);
  else for (const q of [lg.letgo, lg.keep]) out.push(`- ${q.text}: ${fmtAnswer(q, a[q.id])}`);
  return out.join('\n').trim();
}

function recapNotes(include) {
  const a = state.recap.a;
  return activeSections()
    .filter((s) => include[s.id] !== false && hasText(a[s.id + '_note']))
    .map((s) => `- ${s.no} ${s.title} (${s.note}): "${a[s.id + '_note'].trim()}"`);
}

function visionData(include) {
  const a = va();
  const out = ['[우선순위]'];
  if (include.areas === false || !state.vision.areas.length) out.push(NO_ANSWER);
  else {
    state.vision.areas.forEach((id, i) => out.push(`${i + 1}. ${areaById(id).title}`));
    for (const id of state.vision.areas) {
      const ar = areaById(id);
      out.push('', `[${ar.title}]`);
      ar.q.forEach((q, i) => out.push(`- ${q.text}: ${fmtAnswer({ type: 'chips' }, a[`${id}_q${i}`])}`));
    }
  }
  out.push('', '[MY 2027]');
  if (include.my === false) out.push(NO_ANSWER);
  else {
    for (const q of VISION.my.questions) out.push(`- ${q.text}: ${fmtAnswer(q, a[q.id])}`);
    out.push(`- ${VISION.board.question.text}: ${fmtAnswer(VISION.board.question, a.v4_1)}`);
  }
  return out.join('\n');
}

function visionNotes(include) {
  if (include.letter !== true || !hasText(state.vision.letter)) return [];
  return [`- ${letterTitle()}: "${state.vision.letter.trim()}"`];
}

const ANALYSIS = {
  1: ['나의 2026년 요약', ['올해를 대표하는 제목', '올해를 표현하는 한 문장', '핵심 키워드 5개와 선정 근거', '올해의 전체적인 정서와 삶의 흐름']],
  2: ['올해의 나에게 일어난 변화', ['내가 경험한 주요 변화', '성장하거나 새롭게 발견한 부분', '반복적으로 나타난 감정과 욕구', '올해 중요해진 가치관', '아직 해결되지 않은 과제나 고민']],
  3: ['현재 나의 삶에 대한 분석', ['일과 커리어', '경제적 안정과 자유', '인간관계와 사랑', '건강과 정서', '일상과 즐거움', '정체성과 가치관'], '응답하지 않은 영역은 분석 대상에서 제외해주세요.'],
  4: ['2027년의 내가 원하는 삶', ['나의 미래 우선순위 분석', '선택한 목표들의 공통된 욕구', '내가 원하는 일상과 라이프스타일', '내가 중요하게 생각하는 감정', '내가 되고 싶은 사람의 구체적인 모습']],
  5: ['2026년과 2027년의 연결', ['올해의 경험이 내년의 목표에 어떤 영향을 주었는지', '계속 유지하고 싶은 가치와 경험', '내려놓고 싶은 습관과 사고방식', '과거의 경험을 미래의 방향으로 연결하는 방법', '선택 결과 사이에 충돌하는 욕구가 있다면 가능한 해석과 균형점']],
  6: ['나를 위한 2027년 라이프 전략', ['가장 우선해야 할 핵심 목표 3개', '목표별 현실적인 첫 행동', '시작할 것, 유지할 것, 줄일 것', '분기별 권장 방향', '나를 지치게 하지 않으면서 목표를 추구하는 방법']],
  7: ['2027년 12월의 나', [], '내가 선택한 가치와 목표를 바탕으로, 2027년 12월의 이상적인 나의 하루를 짧은 미래 시나리오로 작성해주세요. 이는 예측이 아니라 내가 원하는 삶을 구체화한 상상임을 전제로 합니다.'],
  8: ['나에게 보내는 메시지', ['2026년의 나에게 건네는 문장', '2027년의 나를 위한 맞춤 슬로건', '내년에도 기억했으면 하는 가치']]
};

const PRINCIPLES = [
  '내가 제공한 선택 및 작성 내용을 근거로 분석해주세요.',
  '선택하지 않은 응답을 부정적인 답변으로 간주하지 마세요.',
  '응답하지 않은 영역을 임의로 추정하지 마세요.',
  '단순 선택 결과만으로 성격, 심리 상태, 건강 상태를 확정하거나 진단하지 마세요.',
  '관찰된 사실과 가능한 해석을 구분해주세요.',
  '상충되는 선택은 오류로 취급하지 말고 다양한 욕구가 공존하는 가능성으로 해석해주세요.',
  '단순한 칭찬이나 추상적인 위로보다 구체적이고 근거 있는 분석을 제공해주세요.',
  '나를 다른 사람과 비교하거나 평가하지 말고, 나 자신의 기준에 집중해주세요.',
  '목표를 이루지 못할 가능성도 고려하되 지나친 자기계발이나 성과 중심의 조언은 지양해주세요.'
];

const REPORTS = {
  recap: { name: '2026 연말 회고 리포트', desc: '올해의 변화, 감정, 성장, 가치관 분석', title: '2026 연말 회고 분석', parts: ['recap'], analysis: [1, 2, 3, 8] },
  vision: { name: '2027 미래 설계 리포트', desc: '원하는 삶, 핵심 목표, 실행 방향 분석', title: '2027 미래 설계 분석', parts: ['vision'], analysis: [4, 6, 7, 8] },
  both: { name: '2026–2027 통합 리포트', desc: '과거의 경험과 미래의 욕구를 연결한 종합 분석', title: '2026 연말 회고 & 2027 미래 설계 분석', parts: ['recap', 'vision'], analysis: [1, 2, 3, 4, 5, 6, 7, 8] }
};

function today() {
  const d = new Date();
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

function buildReport(kind) {
  const r = REPORTS[kind];
  const hasRecap = r.parts.includes('recap');
  const hasVision = r.parts.includes('vision');
  const out = [
    `# ${r.title}`, '',
    '## 역할',
    '당신은 개인의 경험, 감정, 가치관, 욕구 및 삶의 방향을 분석하는 자기 탐색 코치입니다.',
    '아래 데이터는 내가 연말 회고 및 비전보드 서비스를 이용하면서 직접 선택하거나 작성한 응답입니다.',
    '단순한 응답 요약이 아니라, 선택 사이의 공통점과 차이, 가치관의 변화, 현재의 욕구, 미래에 대한 기대를 종합적으로 분석하여 개인 맞춤형 리포트를 작성해주세요.', '',
    '## 기본 정보',
    `- 이름 또는 닉네임: ${state.name}`,
    `- 작성일: ${today()}`
  ];
  if (hasRecap) out.push('- 회고 대상 연도: 2026');
  if (hasVision) out.push('- 미래 설계 대상 연도: 2027');
  let part = 1;
  if (hasRecap) out.push('', `## PART ${part++}. 2026 연말 회고 데이터`, recapData(state.recap.include));
  if (hasVision) out.push('', `## PART ${part++}. 2027 비전보드 데이터`, visionData(state.vision.include));
  const notes = [...(hasRecap ? recapNotes(state.recap.include) : []), ...(hasVision ? visionNotes(state.vision.include) : [])];
  out.push('', `## PART ${part}. 직접 남긴 이야기`, notes.length ? notes.join('\n') : '없음');
  out.push('', '## 분석 요청');
  r.analysis.forEach((n, i) => {
    const [title, items, extra] = ANALYSIS[n];
    out.push(`${i + 1}. ${title}`);
    for (const it of items) out.push(`   - ${it}`);
    if (extra) out.push(`   ${extra}`);
  });
  out.push('', '## 분석 원칙', ...PRINCIPLES.map((p) => `- ${p}`));
  out.push('', '## 출력 형식', '한국어로 작성하고, 명확한 소제목과 표, 핵심 키워드를 활용하여 읽기 좋은 개인 맞춤형 리포트로 구성해주세요. 필요한 경우 선택 결과를 비교할 수 있는 표를 추가해주세요.');
  return out.join('\n');
}

function buildImagePrompt() {
  const a = va();
  const pace = VISION.my.questions.find((x) => x.id === 'v3_4');
  const out = [
    '# 2027 비전보드 이미지 만들기', '',
    '아래 내용을 바탕으로 나의 2027년 비전보드 이미지를 1장 만들어 주세요.', '',
    '## 이미지 형식',
    '- 세로 9:16 비율 (휴대폰 배경화면으로 쓸 수 있게)',
    '- 흰 배경 위에 폴라로이드 사진 여러 장을 붙인 콜라주',
    '- 밝은 자연광, 차분하고 따뜻한 분위기',
    '- 실제 인물의 얼굴은 넣지 말고, 사람이 필요하면 뒷모습이나 손, 실루엣으로 표현',
    '- 글자는 넣지 않거나, 넣는다면 "2027"만 작게', '',
    '## 장면 구성 (중요한 순서, 1순위 장면을 가장 크게)'
  ];
  if (state.vision.areas.length) {
    state.vision.areas.forEach((id, i) => {
      const picks = areaPicks(id);
      out.push(`${i + 1}. ${areaById(id).title}${picks.length ? `: ${picks.join(', ')}` : ''}`);
    });
  } else out.push(NO_ANSWER);
  out.push('', '## 전체 분위기');
  if (hasText(a.v4_1)) out.push(`- 비전보드 제목: ${a.v4_1}`);
  if (hasText(a.v3_1)) out.push(`- 내년의 테마: ${a.v3_1}`);
  if (hasText(a.v3_2)) out.push(`- 키워드: ${a.v3_2.join(', ')}`);
  if (hasText(a.v3_3)) out.push(`- 느끼고 싶은 감정: ${a.v3_3.join(', ')}`);
  if (typeof a.v3_4 === 'number') out.push(`- 삶의 속도: ${fmtAnswer(pace, a.v3_4)}`);
  if (hasText(a.v3_5)) out.push(`- 나에게 건네는 문장: "${a.v3_5}"`);
  return out.join('\n');
}

// ---------- 저장 / 공유 ----------
function canvasBlob(c) {
  return new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', 0.93));
}

async function saveFiles(files) {
  const list = files.map((f) => new File([f.blob], f.name, { type: f.blob.type }));
  if (navigator.canShare && navigator.canShare({ files: list })) {
    try { await navigator.share({ files: list }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  for (const f of files) {
    const url = URL.createObjectURL(f.blob);
    const link = h('a', { href: url, download: f.name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    await sleep(400);
  }
}

const saveText = (str, name) => saveFiles([{ blob: new Blob([str], { type: 'text/plain;charset=utf-8' }), name }]);

async function copyText(str, fallbackEl) {
  try {
    await navigator.clipboard.writeText(str);
    toast(COPY.toast.copied);
    return;
  } catch (e) { /* 아래 방식으로 다시 시도 */ }
  fallbackEl.closest('details').open = true;
  fallbackEl.select();
  if (document.execCommand && document.execCommand('copy')) toast(COPY.toast.copied);
  else toast(COPY.toast.copyFail);
}

function recordText() {
  const out = [`${COPY.home.title} · ${state.name}`, `작성일: ${today()}`, ''];
  if (state.done.recap) {
    out.push(`# ${RECAP.intro.title}`, recapData({}), '');
    const notes = recapNotes({});
    if (notes.length) out.push('[직접 남긴 이야기]', ...notes, '');
  }
  if (state.done.vision) {
    out.push('# 2027 비전보드', visionData({}), '');
    if (hasText(state.vision.letter)) out.push(`[${letterTitle()}]`, '개봉 예정: 2027년 12월', state.vision.letter.trim(), '');
  }
  return out.join('\n');
}

// ---------- 결과 화면 ----------
function loadingOverlay(lines) {
  return h('div', { class: 'loading-page active' },
    h('div', { class: 'loading-content' },
      h('p', { class: 'loading-text' }, lines[0]),
      h('p', { class: 'loading-subtext' }, lines[1]),
      h('div', { class: 'polaroid-stack' }, [1, 2, 3, 4, 5].map((n) => h('div', { class: `polaroid-card card-${n}` })))));
}

let cardToken = 0;
// 카드는 한 장씩 만들고, 만들자마자 캔버스 메모리를 비운다.
function cardSection(build, overlay) {
  const R = COPY.result;
  const slider = h('div', { class: 'result-slider' });
  const saveAll = h('button', { type: 'button', class: 'download-all-btn', disabled: true }, R.saveAll);
  const scrollBy = (d) => slider.scrollBy({ left: d * slider.clientWidth * 0.85, behavior: 'smooth' });
  let cards = [];
  saveAll.addEventListener('click', () => cards.length && saveFiles(cards));
  const refresh = async () => {
    const token = ++cardToken;
    const started = Date.now();
    saveAll.disabled = true;
    const made = [];
    try {
      for (const card of await build()) {
        card.blob = await canvasBlob(card.canvas);
        card.canvas.width = card.canvas.height = 0;
        made.push(card);
      }
    } catch (e) {
      if (overlay) { overlay.remove(); overlay = null; }
      toast(COPY.toast.cardFail);
      return;
    }
    if (overlay) { await sleep(Math.max(0, 1200 - (Date.now() - started))); overlay.remove(); overlay = null; }
    if (token !== cardToken) return;
    cards = made;
    slider.textContent = '';
    for (const card of cards) {
      slider.append(h('div', { class: 'result-item' },
        h('h3', null, card.title),
        h('img', { src: URL.createObjectURL(card.blob), alt: card.title }),
        h('button', { type: 'button', class: 'download-btn', onclick: () => saveFiles([card]) }, R.saveOne)));
    }
    saveAll.disabled = !cards.length;
  };
  const el = h('div', { class: 'result-block' },
    h('h3', { class: 'block-title' }, R.imageTitle),
    h('p', { class: 'block-desc' }, R.imageDesc),
    h('div', { class: 'slider-container-wrapper' },
      h('button', { type: 'button', class: 'slider-btn slide-prev', 'aria-label': '이전 카드', onclick: () => scrollBy(-1) }, '←'),
      slider,
      h('button', { type: 'button', class: 'slider-btn slide-next', 'aria-label': '다음 카드', onclick: () => scrollBy(1) }, '→')),
    saveAll);
  refresh();
  return { el, refresh };
}

function switchRow(text, isOn, onChange) {
  const row = h('div', { class: 'toc-row' }, h('span', { class: 'toc-title' }, text));
  const draw = () => {
    const old = row.querySelector('.switch');
    if (old) old.remove();
    row.append(toggleSwitch(isOn(), (v) => { onChange(v); draw(); }, text));
  };
  draw();
  return row;
}

function promptBlock({ title, desc, kinds, build, fileName, copyLabel, extra }) {
  const R = COPY.result;
  let kind = kinds[0];
  const preview = h('textarea', { class: 'prompt-preview', readonly: true, rows: '12' });
  const update = () => { preview.value = build(kind); };
  const picker = kinds.length > 1 ? h('div', { class: 'step-list' }) : null;
  const drawPicker = () => {
    if (!picker) return;
    picker.textContent = '';
    for (const k of kinds) {
      picker.append(h('button', {
        type: 'button', class: 'step-opt report-opt' + (k === kind ? ' on' : ''),
        onclick: () => { kind = k; drawPicker(); update(); }
      }, h('span', { class: 'report-name' }, REPORTS[k].name), h('span', { class: 'report-desc' }, REPORTS[k].desc)));
    }
  };
  drawPicker();
  update();
  return h('div', { class: 'result-block' },
    h('h3', { class: 'block-title' }, title),
    h('p', { class: 'block-desc' }, desc),
    picker,
    extra ? extra(update) : null,
    h('details', { class: 'prompt-details' }, h('summary', null, R.aiPreview), preview),
    h('div', { class: 'result-actions' },
      h('button', { type: 'button', class: 'download-all-btn', onclick: () => copyText(preview.value, preview) }, copyLabel || R.copy),
      h('button', { type: 'button', class: 'reset-btn', onclick: () => saveText(preview.value, fileName(kind)) }, R.saveTxt)));
}

function reportBlock(kinds) {
  const R = COPY.result;
  const inc = (store, id, defaultOff) => () => (defaultOff ? store[id] === true : store[id] !== false);
  const items = [];
  if (kinds.some((k) => REPORTS[k].parts.includes('recap'))) {
    const st = state.recap.include;
    for (const s of activeSections()) items.push({ label: `${s.no} ${s.title}`, store: st, id: s.id });
    items.push({ label: `${RECAP.awards.no} ${RECAP.awards.title}`, store: st, id: 'awards' });
    items.push({ label: `${RECAP.letgo.no} ${RECAP.letgo.title}`, store: st, id: 'letgo' });
  }
  if (kinds.some((k) => REPORTS[k].parts.includes('vision'))) {
    const st = state.vision.include;
    items.push({ label: '우선순위와 영역별 선택', store: st, id: 'areas' });
    items.push({ label: VISION.my.title, store: st, id: 'my' });
    items.push({ label: letterTitle(), store: st, id: 'letter', defaultOff: true });
  }
  const block = promptBlock({
    title: R.aiTitle,
    desc: R.aiDesc,
    kinds,
    build: buildReport,
    fileName: (k) => `${REPORTS[k].name}-프롬프트.txt`,
    extra: (update) => h('div', null,
      h('p', { class: 'chip-group-label' }, R.aiInclude),
      h('div', { class: 'toc include-list' }, items.map((it) => switchRow(it.label, inc(it.store, it.id, it.defaultOff), (v) => { it.store[it.id] = v; save(); update(); }))))
  });
  block.append(h('p', { class: 'hint' }, R.aiHow), h('p', { class: 'hint' }, R.aiPrivacy));
  return block;
}

function recordButton() {
  return h('button', { type: 'button', class: 'reset-btn wide', onclick: () => saveText(recordText(), `내-기록-${state.name || '나'}.txt`) }, COPY.result.record);
}

function stepRecapResult() {
  state.done.recap = true;
  save();
  const R = COPY.result;
  const overlay = loadingOverlay(R.recap.loading);
  const cards = cardSection(buildRecapCards, overlay);
  const count = h('p', { class: 'hint' });
  let timer;
  const updateCount = () => { count.textContent = R.shareCount(RECAP.share.filter((s) => state.recap.share[s.id]).length); };
  const shareList = h('div', { class: 'toc include-list' }, RECAP.share.map((it) => switchRow(it.label, () => state.recap.share[it.id], (v) => {
    state.recap.share[it.id] = v;
    save();
    updateCount();
    clearTimeout(timer);
    timer = setTimeout(cards.refresh, 300);
  })));
  updateCount();
  const kinds = state.done.vision ? ['recap', 'both'] : ['recap'];
  const b = COPY.bridge;
  return h('section', { class: 'result-page' },
    h('h2', { class: 'page-title center' }, R.recap.title),
    h('p', { class: 'result-desc' }, R.recap.subtitle),
    h('div', { class: 'result-block' }, h('h3', { class: 'block-title' }, R.shareTitle), h('p', { class: 'block-desc' }, R.shareDesc), shareList, count),
    cards.el,
    reportBlock(kinds),
    recordButton(),
    h('div', { class: 'bridge' },
      h('p', { class: 'kicker' }, b.kicker),
      h('h3', { class: 'block-title' }, b.title),
      h('p', { class: 'block-desc' }, b.body),
      h('button', { type: 'button', class: 'next-btn', onclick: () => go('vision', state.resume.vision || 0) }, b.button)),
    overlay);
}

function stepVisionResult() {
  state.done.vision = true;
  save();
  const R = COPY.result;
  const overlay = loadingOverlay(R.vision.loading);
  const cards = cardSection(buildVisionCards, overlay);
  const kinds = state.done.recap ? ['vision', 'both'] : ['vision'];
  return h('section', { class: 'result-page' },
    h('h2', { class: 'page-title center' }, R.vision.title),
    h('p', { class: 'result-desc' }, R.vision.subtitle),
    cards.el,
    promptBlock({
      title: R.imagePromptTitle,
      desc: R.imagePromptDesc,
      kinds: ['image'],
      build: buildImagePrompt,
      fileName: () => '2027-비전보드-이미지-프롬프트.txt',
      copyLabel: R.imagePromptCopy
    }),
    reportBlock(kinds),
    recordButton(),
    h('button', { type: 'button', class: 'ghost-btn', onclick: () => go(null) }, R.home),
    overlay);
}

// ---------- 시작 ----------
if (state.pos && state.name) {
  flow = state.pos.flow;
  stepIdx = Math.min(state.pos.step, steps(flow).length - 1);
}
render();
