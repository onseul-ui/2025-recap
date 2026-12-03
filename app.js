// ---------- 상태 ----------
const STORE_KEY = 'recap2026-v1';

function defaultState() {
  return {
    name: '',
    pos: null,
    resume: {},
    recap: { on: {}, a: {}, picks: {}, awardPick: [], letgo: [] },
    vision: { areas: [], a: {}, picks: {}, title: '', letter: '', photoAreas: [] }
  };
}

function loadState() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    if (s && s.recap && s.vision) return Object.assign(defaultState(), s);
  } catch (e) { /* 저장소를 못 쓰는 환경 */ }
  return defaultState();
}

let state = loadState();
// 사진은 용량 때문에 저장하지 않고 메모리에만 둔다.
const photos = { award: null, vision: [] };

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

// ---------- 입력 위젯 ----------
function textInput(store, id, placeholder) {
  return h('input', {
    class: 'input', type: 'text', value: store[id] || '', placeholder: placeholder || '',
    oninput: (e) => { store[id] = e.target.value; save(); }
  });
}

function textArea(store, id, placeholder) {
  return autoGrow(h('textarea', {
    class: 'input', rows: '3', placeholder: placeholder || '답을 적어주세요',
    oninput: (e) => { store[id] = e.target.value; save(); }
  }, store[id] || ''));
}

function chips({ options, max, custom, value, onChange }) {
  const box = h('div', { class: 'chips' });
  let val = [...(value || [])];
  const draw = () => {
    box.textContent = '';
    const all = [...options, ...val.filter((v) => !options.includes(v))];
    for (const o of all) {
      const on = val.includes(o);
      box.append(h('button', {
        type: 'button', class: 'chip' + (on ? ' on' : ''),
        onclick: () => {
          if (on) val = val.filter((x) => x !== o);
          else if (max === 1) val = [o];
          else if (val.length >= max) return toast(`최대 ${max}개까지 고를 수 있어요`);
          else val.push(o);
          onChange(val);
          draw();
        }
      }, o));
    }
    if (custom) {
      const inp = h('input', { class: 'chip-input', type: 'text', placeholder: '직접 입력', maxlength: '14' });
      const add = () => {
        const t = inp.value.trim();
        if (!t) return;
        if (!val.includes(t)) {
          if (val.length >= max) return toast(`최대 ${max}개까지 고를 수 있어요`);
          val.push(t);
          onChange(val);
        }
        draw();
      };
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); }
      });
      box.append(h('div', { class: 'chip-add' }, inp, h('button', { type: 'button', class: 'chip-add-btn', onclick: add }, '추가')));
    }
  };
  draw();
  return box;
}

function scale(store, id, labels) {
  const box = h('div', { class: 'scale' });
  const draw = () => {
    box.textContent = '';
    const row = h('div', { class: 'scale-row' });
    for (let i = 1; i <= 5; i++) {
      row.append(h('button', {
        type: 'button', class: 'scale-dot' + (store[id] === i ? ' on' : ''), 'aria-label': `${i}점`,
        onclick: () => { store[id] = store[id] === i ? undefined : i; save(); draw(); }
      }, String(i)));
    }
    box.append(row, h('div', { class: 'scale-labels' }, h('span', null, labels[0]), h('span', null, labels[1])));
  };
  draw();
  return box;
}

function field(q, store) {
  const wrap = h('div', { class: 'q' }, h('p', { class: 'q-text' }, q.text, q.required ? h('span', { class: 'req' }, ' *') : null));
  if (q.type === 'text') wrap.append(textInput(store, q.id, q.placeholder));
  else if (q.type === 'textarea') wrap.append(textArea(store, q.id, q.placeholder));
  else if (q.type === 'chips') wrap.append(chips({ options: q.options, max: q.max, custom: q.custom, value: store[q.id], onChange: (v) => { store[q.id] = v; save(); } }));
  else if (q.type === 'choice') wrap.append(chips({ options: q.options, max: 1, value: store[q.id] ? [store[q.id]] : [], onChange: (v) => { store[q.id] = v[0]; save(); } }));
  else if (q.type === 'scale') wrap.append(scale(store, q.id, q.labels));
  return wrap;
}

// 끌리는 질문을 골라 답하는 목록
function pickGroup({ groupId, items, max, store, picks, head, renderAnswer }) {
  const box = h('div', { class: 'pick' });
  let justAdded = null;
  const sel = () => picks[groupId] || (picks[groupId] = []);
  const draw = () => {
    box.textContent = '';
    box.append(h('div', { class: 'pick-head' },
      h('span', null, head || '끌리는 질문을 골라 답해보세요'),
      h('span', { class: 'pick-count' }, `${sel().length} / ${max}`)));
    for (const it of items) {
      const on = sel().includes(it.id);
      const card = h('div', { class: 'pick-card' + (on ? ' on' : '') });
      card.append(h('button', {
        type: 'button', class: 'pick-q',
        onclick: () => {
          if (on) picks[groupId] = sel().filter((x) => x !== it.id);
          else if (sel().length >= max) return toast(`최대 ${max}개까지 고를 수 있어요`);
          else { sel().push(it.id); justAdded = it.id; }
          save();
          draw();
        }
      }, h('span', { class: 'pick-mark' }, on ? '✓' : '+'), h('span', null, it.text)));
      let focusable = null;
      if (on) {
        const ans = renderAnswer ? renderAnswer(it) : textArea(store, it.id);
        card.append(ans);
        if (justAdded === it.id) focusable = ans.matches('input,textarea') ? ans : ans.querySelector('input[type=text],textarea');
      }
      box.append(card);
      // 화면에 붙인 뒤, 탭 이벤트 안에서 바로 focus해야 iOS에서 키보드가 올라온다.
      if (focusable) focusable.focus();
    }
    justAdded = null;
  };
  draw();
  return box;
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

// ---------- 흐름 ----------
function activeSections() {
  return RECAP.sections.filter((s) => !s.private || state.recap.on[s.id]);
}

function steps(flow) {
  if (flow === 'recap') {
    return ['r-intro', ...activeSections().map((s) => 'r-sec:' + s.id), 'r-awards', 'r-letgo', 'r-result'];
  }
  return ['v-areas', ...state.vision.areas.map((id) => 'v-area:' + id), 'v-my', 'v-interview', 'v-photos', 'v-letter', 'v-result'];
}

let flow = null;
let stepIdx = 0;

// 새로고침으로 사진이 사라졌으면 사진 단계로 되돌린다.
function safeStep(f, i) {
  if (f !== 'vision' || photos.vision.length) return i;
  const at = steps('vision').indexOf('v-photos');
  return Math.min(i, at);
}

function go(f, i) {
  flow = f;
  stepIdx = f ? safeStep(f, i || 0) : 0;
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
  if (stepIdx >= list.length) stepIdx = list.length - 1;
  const id = list[stepIdx];
  app.append(h('div', { class: 'page' },
    h('div', { class: 'page-header' },
      h('button', { type: 'button', class: 'back-btn', onclick: () => (stepIdx > 0 ? go(flow, stepIdx - 1) : go(null)) }, stepIdx > 0 ? '← 이전' : '← 처음으로'),
      h('span', { class: 'page-number' }, `${stepIdx + 1} / ${list.length}`)),
    renderStep(id)));
}

function navButton(label, onClick, secondary) {
  return h('button', { type: 'button', class: secondary ? 'ghost-btn' : 'next-btn', onclick: onClick }, label);
}

function sectionHead(no, title, emoji, desc) {
  return h('div', null,
    h('p', { class: 'kicker' }, no),
    h('h2', { class: 'page-title' }, title, emoji ? ' ' + emoji : ''),
    h('p', { class: 'page-desc' }, desc || ''));
}

function renderStep(id) {
  const [kind, arg] = id.split(':');
  switch (kind) {
    case 'r-intro': return stepRecapIntro();
    case 'r-sec': return stepRecapSection(RECAP.sections.find((s) => s.id === arg));
    case 'r-awards': return stepAwards();
    case 'r-letgo': return stepLetGo();
    case 'r-result': return stepRecapResult();
    case 'v-areas': return stepAreas();
    case 'v-area': return stepArea(VISION.areas.find((a) => a.id === arg));
    case 'v-my': return stepMy();
    case 'v-interview': return stepInterview();
    case 'v-photos': return stepPhotos();
    case 'v-letter': return stepLetter();
    case 'v-result': return stepVisionResult();
  }
  return h('div');
}

// ---------- 홈 ----------
function renderHome() {
  const enter = (f) => {
    if (!state.name.trim()) { toast('이름을 먼저 적어주세요'); $('#name').focus(); return; }
    go(f, state.resume[f] || 0);
  };
  return h('div', { class: 'landing-content' },
    h('p', { class: 'kicker' }, '2026 YEAR IN REVIEW'),
    h('p', { class: 'title' }, '나의 스물아홉을 향하여'),
    h('p', { class: 'subtitle' }, RECAP.tagline),
    h('div', { class: 'name-input-container' },
      h('input', { id: 'name', class: 'name-input', type: 'text', placeholder: '이름', maxlength: '12', value: state.name, oninput: (e) => { state.name = e.target.value; save(); } }),
      h('p', { class: 'name-suffix' }, '님')),
    h('div', { class: 'menu' },
      h('button', { type: 'button', class: 'start-btn', onclick: () => enter('recap') }, '2026 연말 회고'),
      h('button', { type: 'button', class: 'start-btn light', onclick: () => enter('vision') }, '2027 비전보드')),
    h('p', { class: 'home-note' }, '답변은 이 기기의 브라우저에만 저장돼요.', h('br'), '공유 카드에는 가벼운 답만 들어가요.'),
    h('button', {
      type: 'button', class: 'link',
      onclick: () => {
        if (!confirm('모든 답변을 지우고 처음부터 시작할까요?')) return;
        state = defaultState();
        photos.award = null;
        photos.vision = [];
        save();
        render();
      }
    }, '처음부터 다시하기'));
}

// ---------- 회고 단계 ----------
function stepRecapIntro() {
  const list = h('div', { class: 'toc' });
  for (const s of RECAP.sections) {
    const row = h('div', { class: 'toc-row' + (s.private && !state.recap.on[s.id] ? ' off' : '') },
      h('span', { class: 'toc-no' }, s.no),
      h('span', { class: 'toc-title' }, s.title, ' ', s.emoji));
    if (s.private) {
      row.append(h('button', {
        type: 'button', class: 'toggle' + (state.recap.on[s.id] ? ' on' : ''),
        onclick: () => { state.recap.on[s.id] = !state.recap.on[s.id]; save(); render(); }
      }, state.recap.on[s.id] ? '포함' : '건너뜀'));
    }
    list.append(row);
  }
  list.append(
    h('div', { class: 'toc-row' }, h('span', { class: 'toc-no' }, '09'), h('span', { class: 'toc-title' }, RECAP.awards.title, ' ', RECAP.awards.emoji)),
    h('div', { class: 'toc-row' }, h('span', { class: 'toc-no' }, '10'), h('span', { class: 'toc-title' }, RECAP.letgo.title, ' ', RECAP.letgo.emoji)));
  return h('section', { class: 'step' },
    sectionHead('CONTENTS', RECAP.title, '', RECAP.subtitle),
    h('p', { class: 'page-desc' }, '섹션마다 끌리는 질문을 1~2개만 골라 답하면 돼요. 사적인 섹션은 원하는 경우에만 켜세요.'),
    list,
    navButton('시작하기', () => next()));
}

function stepRecapSection(sec) {
  const store = state.recap.a;
  const body = h('section', { class: 'step' }, sectionHead(sec.no, sec.title, sec.emoji, sec.desc));
  for (const q of sec.base) body.append(field(q, store));
  if (sec.pick.length) {
    body.append(pickGroup({ groupId: sec.id, items: sec.pick, max: RECAP.pickMax, store, picks: state.recap.picks }));
  }
  const validate = () => {
    for (const q of sec.base) {
      if (!q.required) continue;
      const v = store[q.id];
      if (!v || (Array.isArray(v) ? !v.length : !String(v).trim())) { toast('* 표시된 질문에 답해주세요'); return false; }
    }
    return true;
  };
  body.append(navButton('다음', () => next(validate)));
  return body;
}

function photoPicker({ current, onPick, label }) {
  const input = h('input', { type: 'file', accept: 'image/*', class: 'hidden' });
  const photo = h('div', { class: 'polaroid-photo' });
  const box = h('div', { class: 'polaroid-frame' }, photo, h('div', { class: 'polaroid-label' }));
  const draw = (src, busy) => {
    photo.textContent = '';
    photo.style.backgroundImage = src && !busy ? `url(${src})` : '';
    photo.classList.toggle('has-image', !!src && !busy);
    photo.append(h('span', { class: busy ? 'busy' : null }, busy ? '사진 정리 중…' : label || '+'));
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
      toast('이 사진은 열 수 없어요. 다른 사진을 골라주세요');
    }
  });
  box.addEventListener('click', () => input.click());
  draw(current());
  return h('div', null, input, box);
}

function stepAwards() {
  const aw = RECAP.awards;
  const store = state.recap.a;
  const body = h('section', { class: 'step' }, sectionHead('09', aw.title, aw.emoji, aw.desc));
  body.append(pickGroup({
    groupId: 'awards', items: aw.items, max: aw.max, store, picks: { get awards() { return state.recap.awardPick; }, set awards(v) { state.recap.awardPick = v; } },
    head: '어워즈 부문을 골라보세요',
    renderAnswer: (it) => it.type === 'photo'
      ? h('div', { class: 'pick-photo' },
          photoPicker({ current: () => photos.award, onPick: (u) => { photos.award = u; } }),
          h('p', { class: 'hint' }, '사진은 저장되지 않아서, 새로고침하면 다시 골라야 해요.'))
      : textInput(store, it.id, '한 줄로 적어주세요')
  }));
  body.append(navButton('다음', () => next()));
  return body;
}

function stepLetGo() {
  const lg = RECAP.letgo;
  return h('section', { class: 'step' },
    sectionHead('10', lg.title, lg.emoji, '내년에 가져가지 않을 감정, 습관, 생각 정리하기'),
    h('div', { class: 'q' },
      h('p', { class: 'q-text' }, lg.text, h('span', { class: 'hint-inline' }, ` 최대 ${lg.max}개`)),
      chips({ options: lg.options, max: lg.max, custom: true, value: state.recap.letgo, onChange: (v) => { state.recap.letgo = v; save(); } })),
    navButton('회고 카드 만들기', () => next()));
}

// ---------- 비전보드 단계 ----------
function stepAreas() {
  const grid = h('div', { class: 'areas' });
  const draw = () => {
    grid.textContent = '';
    for (const a of VISION.areas) {
      const idx = state.vision.areas.indexOf(a.id);
      grid.append(h('button', {
        type: 'button', class: 'area' + (idx >= 0 ? ' on' : ''),
        onclick: () => {
          if (idx >= 0) state.vision.areas.splice(idx, 1);
          else if (state.vision.areas.length >= VISION.areaMax) return toast(`최대 ${VISION.areaMax}개까지 고를 수 있어요`);
          else state.vision.areas.push(a.id);
          save();
          draw();
        }
      },
        idx >= 0 ? h('span', { class: 'area-rank' }, String(idx + 1)) : null,
        h('span', { class: 'area-emoji' }, a.emoji),
        h('span', { class: 'area-title' }, a.title)));
    }
  };
  draw();
  return h('section', { class: 'step' },
    sectionHead('STEP 1', '내가 원하는 삶 상상하기', '✨', VISION.tagline),
    h('p', { class: 'page-desc' }, `2027년에 가장 중요한 영역을 중요한 순서대로 ${VISION.areaMin}~${VISION.areaMax}개 골라보세요. 고른 순서가 비전보드에서 차지하는 비중이 돼요.`),
    grid,
    navButton('다음', () => next(() => {
      if (state.vision.areas.length < VISION.areaMin) { toast('영역을 하나 이상 골라주세요'); return false; }
      return true;
    })));
}

function stepArea(area) {
  const rank = state.vision.areas.indexOf(area.id) + 1;
  return h('section', { class: 'step' },
    sectionHead(`STEP 1 · ${rank}순위`, area.title, area.emoji, null),
    pickGroup({
      groupId: area.id, items: area.q.map((text, i) => ({ id: `${area.id}-${i}`, text })),
      max: VISION.areaPickMax, store: state.vision.a, picks: state.vision.picks
    }),
    navButton('다음', () => next()));
}

function stepMy() {
  const store = state.vision.a;
  const body = h('section', { class: 'step' },
    sectionHead('STEP 2', 'MY 2027', '🗝️', '나의 미래를 구성하는 아홉 가지 요소'),
    field(Object.assign({ type: 'chips' }, VISION.keywords), store));
  for (const m of VISION.my) {
    body.append(h('div', { class: 'q' },
      h('p', { class: 'q-text' }, h('span', { class: 'q-label' }, m.label), ' ', m.text),
      textInput(store, m.id, '')));
  }
  body.append(navButton('다음', () => next()));
  return body;
}

function stepInterview() {
  const iv = VISION.interview;
  return h('section', { class: 'step' },
    sectionHead('STEP 3', '2027년 12월의 나 인터뷰', '🎙️', iv.desc),
    h('p', { class: 'page-desc' }, '현실적인 가능성은 잠시 제쳐두세요. 이 답변은 카드에 들어가지 않고 나만 보는 기록으로 저장돼요.'),
    pickGroup({ groupId: 'interview', items: iv.q, max: iv.max, store: state.vision.a, picks: state.vision.picks, head: `${iv.max}개를 골라 답해보세요` }),
    navButton('다음', () => next()));
}

function stepPhotos() {
  const input = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'hidden' });
  const grid = h('div', { class: 'photo-grid' });
  const status = h('p', { class: 'hint' });
  const areaOpts = state.vision.areas.map((id) => VISION.areas.find((a) => a.id === id));

  const draw = () => {
    grid.textContent = '';
    photos.vision.forEach((p, i) => {
      const sel = h('select', {
        class: 'photo-area',
        onchange: (e) => { p.area = e.target.value || null; }
      }, h('option', { value: '' }, '영역 없음'), areaOpts.map((a) => h('option', { value: a.id, selected: p.area === a.id }, `${a.emoji} ${a.title}`)));
      grid.append(h('div', { class: 'photo-tile' },
        h('img', { src: p.url, alt: '' }),
        h('button', { type: 'button', class: 'photo-del', 'aria-label': '사진 빼기', onclick: () => { photos.vision.splice(i, 1); draw(); } }, '×'),
        sel));
    });
    if (photos.vision.length < VISION.photoMax) {
      grid.append(h('button', { type: 'button', class: 'photo-add', onclick: () => input.click() }, `+ 사진 추가`, h('br'), h('small', null, `${photos.vision.length} / ${VISION.photoMax}`)));
    }
  };

  input.addEventListener('change', async () => {
    const files = Array.from(input.files || []);
    input.value = '';
    const room = VISION.photoMax - photos.vision.length;
    if (files.length > room) toast(`최대 ${VISION.photoMax}장까지라서 ${room}장만 넣을게요`);
    const todo = files.slice(0, room);
    let failed = 0;
    for (let i = 0; i < todo.length; i++) {
      status.textContent = `사진 정리 중… ${i + 1} / ${todo.length}`;
      try {
        // 한 장씩 처리해야 아이폰에서 메모리가 터지지 않는다.
        const url = await processImage(todo[i], 1200);
        photos.vision.push({ url, area: state.vision.areas[0] || null });
        draw();
      } catch (e) {
        failed++;
      }
    }
    status.textContent = failed ? `${failed}장은 열 수 없어서 뺐어요.` : '';
  });

  draw();
  return h('section', { class: 'step' },
    sectionHead('STEP 4', '비전보드 만들기', '🖼️', '살고 싶은 삶, 되고 싶은 모습, 원하는 분위기를 담은 사진을 모아보세요.'),
    h('div', { class: 'q' },
      h('p', { class: 'q-text' }, '내 비전보드의 제목은?'),
      h('input', { class: 'input', type: 'text', maxlength: '24', placeholder: '예) 느리지만 단단하게', value: state.vision.title, oninput: (e) => { state.vision.title = e.target.value; save(); } })),
    h('p', { class: 'q-text' }, `사진 ${VISION.photoMin}~${VISION.photoMax}장`),
    h('p', { class: 'hint' }, '사진마다 영역을 정하면, 1순위 영역 사진이 보드에서 가장 크게 들어가요. 사진은 저장되지 않아서 새로고침하면 다시 골라야 해요.'),
    input, grid, status,
    navButton('다음', () => next(() => {
      if (photos.vision.length < VISION.photoMin) { toast('사진을 한 장 이상 넣어주세요'); return false; }
      return true;
    })));
}

function stepLetter() {
  return h('section', { class: 'step' },
    sectionHead('TIME CAPSULE', '2027년 12월의 나에게', '✉️', '1년 뒤 연말 모임에서 열어볼 편지를 써보세요.'),
    h('div', { class: 'q' }, autoGrow(h('textarea', {
      class: 'input letter', rows: '10', placeholder: '안녕, 2027년 12월의 나에게.',
      oninput: (e) => { state.vision.letter = e.target.value; save(); }
    }, state.vision.letter))),
    h('p', { class: 'hint' }, '편지는 카드에 들어가지 않아요. 결과 화면에서 파일로 내려받아 보관하세요.'),
    navButton('비전보드 만들기', () => next()));
}

// ---------- 카드 그리기 (2025 버전 스타일: 흰 배경, 얇은 글씨, 폴라로이드) ----------
const C = { bg: '#ffffff', ink: '#1a1a1a', sub: '#666666', mute: '#999999', line: '#e0e0e0', soft: '#fafafa', empty: '#f5f5f5' };
const FONT = (w, s) => `${w} ${s}px Pretendard, -apple-system, "Apple SD Gothic Neo", sans-serif`;
const px = (font) => parseInt(font.match(/(\d+)px/)[1], 10);

async function ensureFonts(text) {
  if (!document.fonts) return;
  const sample = text + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789·“”#';
  try {
    await Promise.race([Promise.all([200, 300, 400, 600].map((w) => document.fonts.load(FONT(w, 40), sample))), sleep(5000)]);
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

function wrap(ctx, text, maxW) {
  const lines = [];
  for (const para of String(text || '').split('\n')) {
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

function rule(ctx, cx, y, w) {
  ctx.fillStyle = C.line;
  ctx.fillRect(cx - w / 2, y, w, 2);
}

// 상단 제목 영역. 구분선 아래 y를 돌려준다.
function header(ctx, w, { kicker, title, sub, page }) {
  ctx.fillStyle = C.mute;
  ctx.font = FONT(400, 22);
  spaced(ctx, kicker, w / 2, 140, 6, 'center');
  if (page) {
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
  if (sub) {
    y = text(ctx, sub, w / 2, 304, { font: FONT(300, 32), color: C.sub, maxW: w - 160, lh: 44, maxLines: 1, align: 'center' });
  }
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

// #키워드를 가운데 정렬로 나열하고 마지막 줄 기준선 y를 돌려준다.
function hashtags(ctx, words, cx, y, maxW, size = 40) {
  if (!words.length) return y;
  return text(ctx, words.map((k) => '#' + k).join('   '), cx, y, { font: FONT(400, size), color: C.ink, maxW, lh: size * 1.5, maxLines: 2, align: 'center' });
}

// 연회색 상자 안의 글. x, y는 왼쪽 위. 높이를 돌려준다.
function box(ctx, str, x, y, w, { label, size = 34, lh = 54, maxLines = 6, pad = 44, align = 'left' } = {}) {
  const lines = measureLines(ctx, str, FONT(300, size), w - pad * 2, maxLines);
  const labelH = label ? 56 : 0;
  const hgt = pad * 2 + labelH + (lines.length - 1) * lh + size * 0.9;
  ctx.fillStyle = C.soft;
  ctx.fillRect(x, y, w, hgt);
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, hgt - 2);
  const tx = align === 'center' ? x + w / 2 : x + pad;
  if (label) {
    ctx.fillStyle = C.mute;
    ctx.font = FONT(400, 22);
    spaced(ctx, label, tx, y + pad + 18, 3, align);
  }
  ctx.font = FONT(300, size);
  ctx.fillStyle = C.ink;
  ctx.textAlign = align;
  lines.forEach((l, i) => ctx.fillText(l, tx, y + pad + labelH + size * 0.9 + i * lh));
  ctx.textAlign = 'left';
  return hgt;
}

function drawCover(ctx, img, x, y, w, hgt) {
  const ir = img.width / img.height;
  const br = w / hgt;
  let sx = 0, sy = 0, sw = img.width, sh = img.height;
  if (ir > br) { sw = img.height * br; sx = (img.width - sw) / 2; } else { sh = img.width / br; sy = (img.height - sh) / 2; }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, hgt);
}

// 폴라로이드 액자. x, y, w, hgt는 액자 바깥 크기.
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

function hasText(v) {
  return Array.isArray(v) ? v.length > 0 : !!(v && String(v).trim());
}

// ----- 회고 카드 -----
const W = 1080;
const H = 1920;

// 척도·선택형 답을 모아 하단에 그린다. 위쪽 y를 돌려준다.
function meters(ctx, bottom) {
  const a = state.recap.a;
  const rows = [];
  for (const s of activeSections()) {
    for (const q of s.base) {
      if (q.type === 'scale' && typeof a[q.id] === 'number') rows.push({ q, v: a[q.id] });
      if (q.type === 'choice' && hasText(a[q.id])) rows.push({ q, v: a[q.id] });
    }
  }
  if (!rows.length) return bottom;
  const rowH = 72;
  const top = bottom - rows.length * rowH - 60;
  ctx.fillStyle = C.mute;
  ctx.font = FONT(400, 22);
  spaced(ctx, 'MY 2026 METER', W / 2, top, 6, 'center');
  rows.forEach(({ q, v }, i) => {
    const y = top + 70 + i * rowH;
    ctx.fillStyle = C.ink;
    ctx.font = FONT(300, 30);
    ctx.fillText(q.short || q.text, 120, y, 520);
    if (typeof v === 'number') {
      for (let d = 0; d < 5; d++) {
        ctx.beginPath();
        ctx.arc(760 + d * 50, y - 10, 13, 0, Math.PI * 2);
        if (d < v) { ctx.fillStyle = C.ink; ctx.fill(); } else { ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.stroke(); }
      }
    } else {
      ctx.font = FONT(400, 32);
      ctx.textAlign = 'right';
      ctx.fillText(v, 960, y);
      ctx.textAlign = 'left';
    }
  });
  return top - 40;
}

function cardSummary(page) {
  const [c, ctx] = newCanvas(W, H);
  const a = state.recap.a;
  let y = header(ctx, W, { kicker: '2026 YEAR IN REVIEW', page, title: '나의 2026', sub: `${state.name}의 한 해, 스물아홉을 향하여` });
  y += 140;
  y = text(ctx, `“${a.q1 || ''}”`, W / 2, y, { font: FONT(300, 56), maxW: 880, lh: 80, maxLines: 4, align: 'center' });
  y += 100;
  y = hashtags(ctx, a.q2 || [], W / 2, y, 880, 40);
  y += 90;
  const meterTop = meters(ctx, H - 170);
  if (hasText(a.q3)) {
    const lines = Math.max(2, Math.floor((meterTop - y - 170) / 54));
    box(ctx, a.q3, 90, y, 900, { label: '올해 가장 행복했던 순간', maxLines: lines });
  }
  footer(ctx, W, H, `${state.name} · 2026 연말 회고`);
  return c;
}

async function cardAwards(page) {
  const [c, ctx] = newCanvas(W, H);
  const a = state.recap.a;
  let y = header(ctx, W, { kicker: 'THE 2026 AWARDS', page, title: '올해의 어워즈 🏆', sub: `${state.name}가 뽑은 올해의 OO` });
  const items = state.recap.awardPick.map((id) => RECAP.awards.items.find((i) => i.id === id)).filter(Boolean);
  const photoPicked = items.some((i) => i.type === 'photo') && photos.award;
  const limit = photoPicked ? H - 760 : H - 200;
  y += 110;
  for (const it of items) {
    if (it.type === 'photo' || !hasText(a[it.id])) continue;
    if (y > limit - 100) break;
    ctx.fillStyle = C.mute;
    ctx.font = FONT(300, 26);
    ctx.textAlign = 'center';
    ctx.fillText(it.text, W / 2, y);
    y = text(ctx, a[it.id], W / 2, y + 62, { font: FONT(400, 42), maxW: 880, lh: 58, maxLines: 2, align: 'center' });
    y += 50;
    rule(ctx, W / 2, y, 60);
    y += 70;
  }
  if (photoPicked) {
    const img = await loadImg(photos.award);
    const ph = Math.min(640, H - 170 - Math.max(y, limit));
    const pw = ph * 0.84;
    polaroid(ctx, img, (W - pw) / 2, H - 170 - ph, pw, ph, '올해의 사진 한 장');
  }
  footer(ctx, W, H, `${state.name} · 2026 연말 회고`);
  return c;
}

function cardThirty(page) {
  const [c, ctx] = newCanvas(W, H);
  const a = state.recap.a;
  let y = header(ctx, W, { kicker: 'AT THE END OF OUR TWENTIES', page, title: '스물아홉, 그리고 서른', sub: '20대의 끝자락에서' });
  y += 140;
  if (hasText(a.q57)) {
    ctx.fillStyle = C.mute;
    ctx.font = FONT(300, 28);
    ctx.textAlign = 'center';
    ctx.fillText('나는 어떤 서른 살을 맞이하고 싶은가', W / 2, y);
    ctx.textAlign = 'left';
    y = text(ctx, a.q57, W / 2, y + 110, { font: FONT(300, 50), maxW: 860, lh: 76, maxLines: hasText(a.q47) ? 7 : 12, align: 'center' });
    y += 120;
  }
  if (hasText(a.q47)) {
    const lines = Math.max(2, Math.floor((H - 200 - y - 150) / 54));
    box(ctx, a.q47, 90, y, 900, { label: '나를 자주 행복하게 해준 것', maxLines: lines, align: 'center' });
  }
  footer(ctx, W, H, `${state.name} · 2026 연말 회고`);
  return c;
}

function cardLetGo(page) {
  const [c, ctx] = newCanvas(W, H);
  let y = header(ctx, W, { kicker: 'LET GO', page, title: '보내주기 🍂', sub: '2027년으로 가져가지 않을 것들' });
  const items = state.recap.letgo.slice(0, 6);
  const step = Math.min(200, (H - 560 - y) / Math.max(items.length, 1));
  y += Math.max(160, (H - 460 - y - step * (items.length - 1)) / 2);
  ctx.font = FONT(300, 64);
  for (const it of items) {
    ctx.fillStyle = C.ink;
    ctx.textAlign = 'center';
    ctx.fillText(it, W / 2, y, 860);
    const w = Math.min(ctx.measureText(it).width, 860);
    ctx.fillRect(W / 2 - w / 2 - 16, y - 22, w + 32, 3);
    y += step;
  }
  ctx.fillStyle = C.sub;
  ctx.font = FONT(300, 34);
  ctx.textAlign = 'center';
  ctx.fillText('안녕, 2026. 고마웠어.', W / 2, H - 230);
  ctx.textAlign = 'left';
  footer(ctx, W, H, `${state.name} · 2026 연말 회고`);
  return c;
}

async function buildRecapCards() {
  await ensureFonts(JSON.stringify([state, RECAP, VISION]) + '안녕, 2026. 고마웠어.');
  const a = state.recap.a;
  const builders = [['요약', cardSummary]];
  const awardsHaveContent = state.recap.awardPick.some((id) => (id === 'a06' ? photos.award : hasText(a[id])));
  if (awardsHaveContent) builders.push(['어워즈', cardAwards]);
  if (hasText(a.q57) || hasText(a.q47)) builders.push(['스물아홉, 그리고 서른', cardThirty]);
  if (state.recap.letgo.length) builders.push(['보내주기', cardLetGo]);
  const out = [];
  for (let i = 0; i < builders.length; i++) {
    const page = `${i + 1} / ${builders.length}`;
    const canvas = await builders[i][1](page);
    out.push({ title: builders[i][0], canvas, name: `2026-회고-${i + 1}.jpg` });
  }
  return out;
}

// ----- 비전보드 카드 -----
function collageSlots(n, x, y, w, hgt) {
  const g = 24;
  if (n <= 1) return [[x, y, w, hgt]];
  const heroW = w * 0.6 - g / 2;
  const heroH = n <= 3 ? hgt : hgt * 0.58 - g / 2;
  const slots = [[x, y, heroW, heroH]];
  const side = Math.min(n - 1, 2);
  const sx = x + heroW + g;
  const sw = w - heroW - g;
  const sh = (heroH - g * (side - 1)) / side;
  for (let i = 0; i < side; i++) slots.push([sx, y + i * (sh + g), sw, sh]);
  const rest = n - 1 - side;
  if (rest > 0) {
    const cols = Math.min(rest, 3);
    const rows = Math.ceil(rest / cols);
    const by = y + heroH + g;
    const bh = (hgt - heroH - g - g * (rows - 1)) / rows;
    let k = 0;
    for (let r = 0; r < rows; r++) {
      const inRow = Math.min(cols, rest - k);
      const cw = (w - g * (inRow - 1)) / inRow;
      for (let col = 0; col < inRow; col++) { slots.push([x + col * (cw + g), by + r * (bh + g), cw, bh]); k++; }
    }
  }
  return slots;
}

async function drawCollage(ctx, x, y, w, hgt) {
  const order = (p) => { const i = state.vision.areas.indexOf(p.area); return i < 0 ? 99 : i; };
  const list = photos.vision.map((p, i) => ({ ...p, i })).sort((p, q) => order(p) - order(q) || p.i - q.i);
  const imgs = await Promise.all(list.map((p) => loadImg(p.url)));
  collageSlots(list.length, x, y, w, hgt).forEach(([sx, sy, sw, sh], i) => {
    if (!imgs[i]) return;
    const area = VISION.areas.find((a) => a.id === list[i].area);
    polaroid(ctx, imgs[i], sx, sy, sw, sh, i === 0 && area ? area.title : null);
  });
}

function keywords() {
  return state.vision.a.m0 || [];
}

function sloganLine(ctx, cx, y, maxW, size) {
  const s = state.vision.a.m9;
  if (!hasText(s)) return;
  text(ctx, `“${s}”`, cx, y, { font: FONT(300, size), color: C.ink, maxW, lh: size * 1.4, maxLines: 2, align: 'center' });
}

function areaLine() {
  return state.vision.areas.map((id) => VISION.areas.find((a) => a.id === id).title).join(' · ');
}

async function cardBoardStory() {
  const [c, ctx] = newCanvas(W, H);
  const y = header(ctx, W, { kicker: 'IMAGINE THE LIFE YOU WANT TO LIVE', title: '2027 비전보드', sub: state.vision.title || `${state.name}의 비전보드` });
  const bottom = 1450;
  await drawCollage(ctx, 80, y + 70, 920, bottom - y - 70);
  let ky = bottom + 110;
  if (keywords().length) ky = hashtags(ctx, keywords(), W / 2, ky, 900, 38) + 110;
  sloganLine(ctx, W / 2, ky, 900, 44);
  footer(ctx, W, H, areaLine());
  return c;
}

async function cardBoardLock() {
  const LW = 1170;
  const LH = 2532;
  const [c, ctx] = newCanvas(LW, LH);
  // 위쪽은 잠금화면 시계 자리로 비워둔다.
  ctx.fillStyle = C.mute;
  ctx.font = FONT(400, 24);
  spaced(ctx, `2027 VISION BOARD${state.vision.title ? ' · ' + state.vision.title : ''}`, LW / 2, 1010, 5, 'center');
  await drawCollage(ctx, 90, 1060, LW - 180, 930);
  let y = 2100;
  if (keywords().length) y = hashtags(ctx, keywords(), LW / 2, y, LW - 200, 38) + 100;
  sloganLine(ctx, LW / 2, y, LW - 220, 42);
  return c;
}

function cardMy() {
  const [c, ctx] = newCanvas(W, H);
  const a = state.vision.a;
  let y = header(ctx, W, { kicker: 'NINE ELEMENTS OF MY FUTURE', title: 'MY 2027', sub: '나의 미래를 구성하는 아홉 가지 요소' });
  y += 110;
  if (keywords().length) y = hashtags(ctx, keywords(), W / 2, y, 900, 36) + 70;
  const cells = VISION.my.filter((m) => m.id !== 'm9');
  const cw = 445;
  const gap = 30;
  const ch = Math.min(230, (1580 - y) / 4 - gap);
  cells.forEach((m, i) => {
    const cx = 80 + (i % 2) * (cw + gap);
    const cy = y + Math.floor(i / 2) * (ch + gap);
    ctx.fillStyle = C.soft;
    ctx.fillRect(cx, cy, cw, ch);
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 2;
    ctx.strokeRect(cx + 1, cy + 1, cw - 2, ch - 2);
    ctx.fillStyle = C.mute;
    ctx.font = FONT(400, 20);
    spaced(ctx, m.label, cx + 32, cy + 50, 4);
    ctx.font = FONT(300, 21);
    ctx.fillText(m.text, cx + 32, cy + 84, cw - 64);
    text(ctx, hasText(a[m.id]) ? a[m.id] : '-', cx + 32, cy + 140, { font: FONT(400, 34), maxW: cw - 64, lh: 46, maxLines: Math.max(1, Math.floor((ch - 110) / 46)) });
  });
  const by = y + 4 * (ch + gap) + 10;
  const bh = H - 160 - by;
  if (bh > 120 && hasText(a.m9)) {
    ctx.fillStyle = C.ink;
    ctx.fillRect(80, by, 920, bh);
    ctx.fillStyle = C.mute;
    ctx.font = FONT(400, 20);
    spaced(ctx, 'SLOGAN', W / 2, by + 56, 6, 'center');
    const lines = measureLines(ctx, a.m9, FONT(300, 46), 820, 2);
    const ty = by + 56 + (bh - 56) / 2 - ((lines.length - 1) * 62) / 2 + 14;
    text(ctx, a.m9, W / 2, ty, { font: FONT(300, 46), color: '#ffffff', maxW: 820, lh: 62, maxLines: 2, align: 'center' });
  }
  footer(ctx, W, H, `${state.name} · 2027 비전보드`);
  return c;
}

async function buildVisionCards() {
  await ensureFonts(JSON.stringify([state, VISION]));
  return [
    { title: '비전보드 · 스토리', canvas: await cardBoardStory(), name: '2027-비전보드-스토리.jpg' },
    { title: '비전보드 · 잠금화면', canvas: await cardBoardLock(), name: '2027-비전보드-잠금화면.jpg' },
    { title: 'MY 2027', canvas: cardMy(), name: '2027-MY.jpg' }
  ];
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

function fmt(q, v) {
  if (q.type === 'scale') return `${v} / 5 (${q.labels[0]} 1 — 5 ${q.labels[1]})`;
  return Array.isArray(v) ? v.join(', ') : String(v);
}

function recapText() {
  const a = state.recap.a;
  const out = [`${RECAP.title} · ${RECAP.subtitle}`, `${state.name}`, ''];
  for (const s of activeSections()) {
    const rows = [];
    for (const q of s.base) if (hasText(a[q.id]) || typeof a[q.id] === 'number') rows.push(`Q. ${q.text}\nA. ${fmt(q, a[q.id])}`);
    for (const id of state.recap.picks[s.id] || []) {
      const q = s.pick.find((p) => p.id === id);
      if (q && hasText(a[id])) rows.push(`Q. ${q.text}\nA. ${a[id]}`);
    }
    if (rows.length) out.push(`[${s.no} ${s.title}]`, ...rows, '');
  }
  const aw = state.recap.awardPick.map((id) => RECAP.awards.items.find((i) => i.id === id)).filter((i) => i && i.type !== 'photo' && hasText(a[i.id]));
  if (aw.length) out.push(`[09 ${RECAP.awards.title}]`, ...aw.map((i) => `${i.text}: ${a[i.id]}`), '');
  if (state.recap.letgo.length) out.push(`[10 ${RECAP.letgo.title}]`, state.recap.letgo.join(', '), '');
  return out.join('\n');
}

function visionText() {
  const a = state.vision.a;
  const out = [`${VISION.title}${state.vision.title ? ' · ' + state.vision.title : ''}`, state.name, ''];
  out.push('[STEP 1 내가 원하는 삶 상상하기]');
  state.vision.areas.forEach((id, i) => {
    const area = VISION.areas.find((x) => x.id === id);
    out.push(`${i + 1}순위 ${area.title}`);
    for (const pid of state.vision.picks[id] || []) {
      const qi = Number(pid.split('-')[1]);
      if (hasText(a[pid])) out.push(`Q. ${area.q[qi]}\nA. ${a[pid]}`);
    }
  });
  out.push('', '[STEP 2 MY 2027]');
  if (hasText(a.m0)) out.push(`키워드: ${a.m0.join(', ')}`);
  for (const m of VISION.my) if (hasText(a[m.id])) out.push(`${m.text}: ${a[m.id]}`);
  const iv = (state.vision.picks.interview || []).map((id) => VISION.interview.q.find((q) => q.id === id)).filter((q) => q && hasText(a[q.id]));
  if (iv.length) out.push('', '[STEP 3 2027년 12월의 나 인터뷰]', ...iv.map((q) => `Q. ${q.text}\nA. ${a[q.id]}`));
  if (hasText(state.vision.letter)) out.push('', '[TIME CAPSULE 2027년 12월의 나에게]', state.vision.letter);
  return out.join('\n');
}

function loadingOverlay(textA, textB) {
  return h('div', { class: 'loading-page active' },
    h('div', { class: 'loading-content' },
      h('p', { class: 'loading-text' }, textA),
      h('p', { class: 'loading-subtext' }, textB),
      h('div', { class: 'polaroid-stack' }, [1, 2, 3, 4, 5].map((n) => h('div', { class: `polaroid-card card-${n}` })))));
}

function resultView({ head, build, privateText, privateName, after, loading }) {
  const body = h('section', { class: 'result-page' }, head);
  const slider = h('div', { class: 'result-slider' });
  const scrollBy = (d) => slider.scrollBy({ left: d * slider.clientWidth * 0.85, behavior: 'smooth' });
  const saveAll = h('button', { type: 'button', class: 'download-all-btn', disabled: true }, '전체 저장');
  const overlay = loadingOverlay(...loading);
  body.append(
    h('div', { class: 'slider-container-wrapper' },
      h('button', { type: 'button', class: 'slider-btn slide-prev', 'aria-label': '이전 카드', onclick: () => scrollBy(-1) }, '←'),
      slider,
      h('button', { type: 'button', class: 'slider-btn slide-next', 'aria-label': '다음 카드', onclick: () => scrollBy(1) }, '→')),
    h('div', { class: 'result-actions' },
      saveAll,
      h('button', {
        type: 'button', class: 'reset-btn',
        onclick: () => saveFiles([{ blob: new Blob([privateText()], { type: 'text/plain;charset=utf-8' }), name: privateName }])
      }, '나만 보는 기록 내려받기'),
      after),
    overlay);

  const token = {};
  resultView.token = token;
  (async () => {
    const started = Date.now();
    let cards;
    try {
      cards = await build();
      for (const card of cards) card.blob = await canvasBlob(card.canvas);
    } catch (e) {
      overlay.remove();
      slider.append(h('p', { class: 'result-desc' }, '카드를 만들지 못했어요. 다시 시도해주세요.'));
      return;
    }
    await sleep(Math.max(0, 1200 - (Date.now() - started)));
    if (resultView.token !== token) return;
    overlay.remove();
    for (const card of cards) {
      const url = URL.createObjectURL(card.blob);
      slider.append(h('div', { class: 'result-item' },
        h('h3', null, card.title),
        h('img', { src: url, alt: card.title }),
        h('button', { type: 'button', class: 'download-btn', onclick: () => saveFiles([card]) }, '저장')));
      card.canvas.width = card.canvas.height = 0;
    }
    saveAll.disabled = false;
    saveAll.addEventListener('click', () => saveFiles(cards));
  })();
  return body;
}

function stepRecapResult() {
  return resultView({
    head: h('div', null,
      h('h2', { class: 'page-title center' }, '🎉 2026 회고 완성!'),
      h('p', { class: 'result-desc' }, '저장을 누르면 공유 창이 열려요. 사진에 저장하거나 스토리로 바로 보낼 수 있어요.', h('br'), '깊은 답변은 카드에 들어가지 않으니 기록 파일로 받아 보관하세요.')),
    loading: ['2026년을 정리하는 중입니다', '스물아홉을 향해 달려가는 중입니다'],
    build: buildRecapCards,
    privateText: recapText,
    privateName: `2026-회고-${state.name || '나'}.txt`,
    after: h('button', { type: 'button', class: 'reset-btn', onclick: () => go('vision', 0) }, '2027 비전보드 만들러 가기 →')
  });
}

function stepVisionResult() {
  return resultView({
    head: h('div', null,
      h('h2', { class: 'page-title center' }, '💫 2027 비전보드 완성!'),
      h('p', { class: 'result-desc' }, '스토리용, 잠금화면용, MY 2027 카드가 준비됐어요.', h('br'), '인터뷰와 편지는 기록 파일로 받아 두었다가 내년 연말에 열어보세요.')),
    loading: ['2027년을 그리는 중입니다', '미래의 나에게 가는 중입니다'],
    build: buildVisionCards,
    privateText: visionText,
    privateName: `2027-비전보드-${state.name || '나'}.txt`,
    after: h('button', { type: 'button', class: 'reset-btn', onclick: () => go(null) }, '처음으로')
  });
}

// ---------- 시작 ----------
if (!state.resume) state.resume = {};
if (state.pos && state.name) {
  flow = state.pos.flow;
  stepIdx = safeStep(flow, state.pos.step);
}
render();
