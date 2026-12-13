{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/¶/g, '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ABBR = '창 출 레 민 신 수 삿 룻 삼상 삼하 왕상 왕하 대상 대하 스 느 에 욥 시 잠 전 아 사 렘 애 겔 단 호 욜 암 옵 욘 미 나 합 습 학 슥 말 마 막 눅 요 행 롬 고전 고후 갈 엡 빌 골 살전 살후 딤전 딤후 딛 몬 히 약 벧전 벧후 요일 요이 요삼 유 계'.split(' ');
const EN3 = 'gen exo lev num deu jos jdg rut 1sa 2sa 1ki 2ki 1ch 2ch ezr neh est job psa pro ecc sng isa jer lam ezk dan hos jol amo oba jon mic nam hab zep hag zec mal mat mrk luk jhn act rom 1co 2co gal eph php col 1th 2th 1ti 2ti tit phm heb jas 1pe 2pe 1jn 2jn 3jn jud rev'.split(' ');

// ---------- storage helpers ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem('mb.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('mb.' + k, JSON.stringify(v)); } catch {} }
};
const idb = (() => {
  let dbp;
  const open = () => dbp ||= new Promise((res, rej) => {
    try {
      const r = indexedDB.open('malsseum-bible', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('versions');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    } catch (e) { rej(e); }
  });
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction('versions', mode); const q = fn(t.objectStore('versions')); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
  return {
    put: (k, v) => tx('readwrite', s => s.put(v, k)),
    del: k => tx('readwrite', s => s.delete(k)),
    all: async () => { const db = await open(); return new Promise((res, rej) => { const out = {}; const c = db.transaction('versions').objectStore('versions').openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } else res(out); }; c.onerror = () => rej(c.error); }); }
  };
})();

const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2200); };

async function getJSON(url, onProgress) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' ' + r.status);
  let body = r.body;
  if (onProgress) {
    let n = 0;
    body = body.pipeThrough(new TransformStream({ transform(ch, c) { n += ch.length; onProgress(n); c.enqueue(ch); } }));
  }
  let txt = await new Response(body).text();
  if (txt[0] === '"') txt = await inflate(JSON.parse(txt));
  return JSON.parse(txt);
}
// data files are stored as base64(gzip(JSON)) to stay small
async function inflate(b64) {
  const bin = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0));
  return new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

// ---------- state ----------
let META, KRV, LEX = null, lexBase = null;
const bookCache = new Map(), comCache = new Map();
const userVers = {};        // id -> {name, books}
const esvCache = new Map();
const S = {
  b: 0, c: 1, sel: 0, tab: 'x',
  main: store.get('main', 'krv'),
  cmp: store.get('cmp', []),
  fs: store.get('fs', 19),
  inter: store.get('inter', false),
  hl: store.get('hl', {}),
  com: store.get('com2', 'calvin'),
  head: store.get('head', true),
  red: store.get('red', true),
  xm: store.get('xm', true),
  esvKey: store.get('esvKey', ''),
};

const versionName = id => id === 'esv' ? 'ESV' : (META.versions[id] || userVers[id]?.name || id);
const VER_DESC = { krv: '개역한글(1961)', bsb: 'BSB · 베리안 표준역(2023, 현대 영어)', kjv: 'KJV · 킹제임스(1611/1769)', asv: 'ASV · 미국표준역(1901) — ESV와는 다른 역본', esv: 'ESV · 영어표준역' };
const isEnglish = id => ['bsb', 'kjv', 'asv', 'esv'].includes(id) || /^[\x00-\x7F]*$/.test(userVers[id]?.books?.[0]?.[0]?.[0] || 'ㄱ');
const allVersions = () => [...Object.keys(META.versions), ...Object.keys(userVers), ...(S.esvKey ? ['esv'] : [])];
const refStr = (b, c, v, ve) => `${ABBR[b]} ${c}:${v}${ve ? '-' + ve : ''}`;
const longRef = (b, c, v) => `${META.books[b].ko} ${c}장${v ? ' ' + v + '절' : ''}`;

function loadBook(b) {
  if (!bookCache.has(b)) {
    const p = getJSON(`data/b${String(b + 1).padStart(2, '0')}.json`).catch(e => { bookCache.delete(b); throw e; });
    bookCache.set(b, p);
  }
  return bookCache.get(b);
}
function loadCom(b) {
  if (!comCache.has(b)) {
    const p = getJSON(`data/m${String(b + 1).padStart(2, '0')}.json`).catch(() => { comCache.delete(b); return {}; });
    comCache.set(b, p);
  }
  return comCache.get(b);
}
async function loadLex() {
  if (!LEX) {
    LEX = getJSON('data/lex.json');
    LEX = await LEX;
    lexBase = {};
    for (const k of Object.keys(LEX)) { const base = k.slice(0, 5); (lexBase[base] ||= []).push(k); }
  }
  return LEX instanceof Promise ? await LEX : LEX;
}
function lexFind(id) {
  if (!id || !LEX) return null;
  if (LEX[id]) return [id, LEX[id]];
  const base = id.slice(0, 5);
  const k = (lexBase[base] || [])[0];
  return k ? [k, LEX[k]] : null;
}

// text of a verse in any version
async function verseText(ver, b, c, v) {
  if (ver === 'krv') return KRV[b]?.[c - 1]?.[v - 1] ?? '';
  if (userVers[ver]) return userVers[ver].books[b]?.[c - 1]?.[v - 1] ?? '';
  if (ver === 'esv') { const ch = await esvChapter(b, c); return ch?.[v - 1] ?? ''; }
  const bk = await loadBook(b);
  return (bk.t[ver]?.[c - 1]?.[v - 1] ?? '').replace(/[\u0001\u0002]/g, '');
}
async function chapterTexts(ver, b, c) {
  if (ver === 'krv') return KRV[b][c - 1] || [];
  if (userVers[ver]) return userVers[ver].books[b]?.[c - 1] || [];
  if (ver === 'esv') return (await esvChapter(b, c)) || [];
  const bk = await loadBook(b);
  return bk.t[ver]?.[c - 1] || [];
}
async function esvChapter(b, c) {
  const key = b + ':' + c;
  if (esvCache.has(key)) return esvCache.get(key);
  const p = (async () => {
    const q = encodeURIComponent(`${META.books[b].en} ${c}`);
    const url = `https://api.esv.org/v3/passage/text/?q=${q}&include-passage-references=false&include-verse-numbers=true&include-first-verse-numbers=true&include-headings=false&include-footnotes=false&include-short-copyright=false&include-selahs=true&indent-paragraphs=0&indent-poetry=false`;
    try {
      const r = await fetch(url, { headers: { Authorization: 'Token ' + S.esvKey } });
      if (!r.ok) throw new Error(r.status);
      const j = await r.json();
      const txt = (j.passages || []).join(' ');
      const out = [];
      txt.replace(/\[(\d+)\]\s*([^[]*)/g, (_, n, t) => { out[+n - 1] = t.replace(/\s+/g, ' ').trim(); });
      return out;
    } catch (e) {
      toast('ESV를 불러오지 못했습니다 (외부 접속 차단 또는 키 오류)');
      esvCache.delete(key);
      return null;
    }
  })();
  esvCache.set(key, p);
  return p;
}

// ---------- header ----------
function renderVers() {
  const vs = allVersions();
  $('#vers').innerHTML = vs.map(id => `<button data-v="${esc(id)}" class="${id === S.main ? 'on' : S.cmp.includes(id) ? 'cmp' : ''}" role="tab" aria-selected="${id === S.main}">${esc(versionName(id))}</button>`).join('')
    + `<button data-add="1" title="ESV·개역개정·새번역·NASB 추가">＋ ESV·개역개정 등</button>`;
}
$('#vers').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.add) { openSheet('#settings'); renderSettings(); $('#impHead').scrollIntoView(); return; }
  S.main = b.dataset.v; S.cmp = S.cmp.filter(x => x !== S.main); store.set('main', S.main); store.set('cmp', S.cmp);
  renderVers(); renderChapter();
});

// ---------- reader ----------
let renderToken = 0, panelToken = 0;
async function renderChapter(keepScroll) {
  const tok = ++renderToken;
  const { b, c } = S;
  const bk = META.books[b];
  $('#where').textContent = `${bk.ko} ${c}장`;
  document.title = `${ABBR[b]} ${c} · 말씀 성경`;
  const main = await chapterTexts(S.main, b, c);
  const cmps = await Promise.all(S.cmp.map(id => chapterTexts(id, b, c)));
  let bd = null;
  try { bd = await loadBook(b); } catch {}
  const orig = S.inter && bd ? bd.o[c - 1] : null;
  if (tok !== renderToken) return;
  const heads = {};
  if (bd && S.head) for (const [hc, hv, ko, en] of bd.h || []) if (hc === c) (heads[hv] ||= []).push(isEnglish(S.main) ? en : ko);
  let xi = 0;
  const n = Math.max(main.length, bk.vc[c - 1] || 0);
  const isHeb = b < 39;
  let html = `<h1 class="ctitle">${esc(bk.ko)} ${c}장</h1><p class="csub">${esc(VER_DESC[S.main] || versionName(S.main))}${S.cmp.length ? ' · 대조 ' + S.cmp.map(versionName).map(esc).join(', ') : ''} · <button class="intro" data-intro>${esc(bk.ko)} 개관·배경</button></p>`;
  for (let v = 1; v <= n; v++) {
    const h = S.hl[`${b}.${c}.${v}`];
    for (const t of heads[v] || []) html += `<h2 class="sec">${esc(t)}</h2>`;
    const wj = S.red && bd ? bd.wj?.[`${c}:${v}`] : null;
    const xs = S.xm && bd?.x[`${c}:${v}`] ? `<sup class="xm" data-xm="${v}" title="관주">${XM[xi++ % XM.length]}</sup>` : '';
    html += `<span class="v${h ? ' h' + h : ''}${S.sel === v ? ' sel' : ''}" data-v="${v}" id="v${v}"><sup>${v}</sup>${verseHTML(S.main, main[v - 1] || '', wj)}${xs}`;
    S.cmp.forEach((id, i) => { const t = cmps[i][v - 1]; if (t) html += `<span class="alt"><b>${esc(versionName(id))}</b>${verseHTML(id, t, S.red && bd ? bd.wj?.[`${c}:${v}`] : null)}</span>`; });
    if (orig && orig[v - 1]) html += `<span class="il ${isHeb ? 'he' : 'gk'}">${orig[v - 1].map(w => `<span><i>${esc(w[0])}</i><small>${esc(w[2])}</small></span>`).join('')}</span>`;
    html += `</span>`;
  }
  const hasPrev = b > 0 || c > 1, hasNext = b < 65 || c < bk.ch;
  html += `<div class="nav2"><button data-go="-1" ${hasPrev ? '' : 'disabled'}>‹ 이전 장</button><button data-go="1" ${hasNext ? '' : 'disabled'}>다음 장 ›</button></div>`;
  $('#reader').innerHTML = html;
  if (!keepScroll) window.scrollTo(0, 0);
  if (S.sel) { const el = $('#v' + S.sel); if (el && !keepScroll) el.scrollIntoView({ block: 'center' }); }
  location.hash = `${EN3[b]}-${c}${S.sel ? '-' + S.sel : ''}`;
  store.set('pos', [b, c]);
  loadBook(b).catch(() => {});
}
const XM = 'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ';
// 예수님 말씀(붉은 글씨). BSB carries exact marks; other versions use the BSB word positions.
const SAY = /(대답하여 가라사대|가라사대|가라사되|이르시되|이르시기를|이르시니|말씀하시되|대답하시되|물으시되|부르시되|하시되|가로되|이르되)\s*/;
const SAID = /\s(하시니라|하시더라|하시고|하시매|하신대|하시니|하셨더라|하시며|하시면서|하시는지라|하시도다|하심이라|하셨느니라|하시거늘)(?=[\s.,;]|$)/;
function verseHTML(ver, text, wj) {
  if (ver === 'bsb' || text.includes('\u0001')) {
    return esc(text).replace(/\u0001/g, S.red ? '<span class="wj">' : '').replace(/\u0002/g, S.red ? '</span>' : '');
  }
  if (!wj) return esc(text);
  const [fs, fe, full] = wj;
  let a = 0, z = text.length;
  if (!isEnglish(ver)) {
    if (!(full && fs <= 0.02 && fe >= 0.98)) {
      const m = text.match(SAY);
      if (m && (fs > 0.02 || m.index < text.length * 0.4)) a = m.index + m[0].length;
      else if (fs > 0.1) a = Math.round(text.length * fs);
      if (fe < 0.97 || !full) { const r = text.slice(a).match(SAID); if (r) z = a + r.index; }
    }
  } else {
    const words = text.split(/(\s+)/); const nw = Math.ceil(words.length / 2);
    const ws = Math.round(fs * nw), we = Math.round(fe * nw);
    let pos = 0, k = 0;
    for (let i = 0; i < words.length; i++) { if (!/^\s+$/.test(words[i])) { if (k === ws) a = pos; if (k === we) { z = pos; break; } k++; } pos += words[i].length; }
  }
  if (a >= z) return esc(text);
  return esc(text.slice(0, a)) + '<span class="wj">' + esc(text.slice(a, z)) + '</span>' + esc(text.slice(z));
}
function go(d) {
  let { b, c } = S; c += d;
  if (c < 1) { if (b === 0) return; b--; c = META.books[b].ch; }
  if (c > META.books[b].ch) { if (b === 65) return; b++; c = 1; }
  S.b = b; S.c = c; S.sel = 0; closePanel(); renderChapter();
}
$('#prev').onclick = () => go(-1);
$('#next').onclick = () => go(1);
$('#reader').addEventListener('click', e => {
  const g = e.target.closest('[data-go]'); if (g) return go(+g.dataset.go);
  if (e.target.closest('[data-intro]')) { S.tab = 'g'; return selectVerse(S.sel || 1); }
  const xm = e.target.closest('[data-xm]'); if (xm) { S.tab = 'x'; return selectVerse(+xm.dataset.xm); }
  const v = e.target.closest('.v'); if (!v) return;
  selectVerse(+v.dataset.v);
});
document.addEventListener('keydown', e => {
  if (e.target.closest('input,select,textarea')) return;
  if (e.key === 'ArrowLeft') go(-1);
  if (e.key === 'ArrowRight') go(1);
  if (e.key === 'Escape') { document.querySelectorAll('.sheet:not([hidden])').forEach(s => s.hidden = true); closePanel(); }
});

// ---------- verse panel ----------
function selectVerse(v) {
  document.querySelectorAll('.v.sel').forEach(x => x.classList.remove('sel'));
  S.sel = v;
  const el = $('#v' + v);
  el?.classList.add('sel');
  $('#panel').hidden = false; $('#layout').classList.add('split');
  if (el) { const r = el.getBoundingClientRect(), top = 110, bottom = innerWidth < 1000 ? innerHeight * 0.28 : innerHeight;
    if (r.top < top || r.bottom > bottom) window.scrollBy({ top: r.top - top, behavior: 'smooth' }); }
  location.hash = `${EN3[S.b]}-${S.c}-${v}`;
  renderPanel();
}
function closePanel() {
  $('#panel').hidden = true; $('#layout').classList.remove('split');
  document.querySelectorAll('.v.sel').forEach(x => x.classList.remove('sel'));
  S.sel = 0;
}
$('#pclose').onclick = () => { closePanel(); location.hash = `${EN3[S.b]}-${S.c}`; };
document.querySelector('.tabs').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  S.tab = t.dataset.tab; renderPanel();
});

async function renderPanel() {
  const { b, c, sel: v } = S;
  if (!v) return;
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x.dataset.tab === S.tab));
  $('#pref').textContent = longRef(b, c, v);
  $('#pverse').textContent = await verseText(S.main, b, c, v);
  const key = `${b}.${c}.${v}`;
  $('#ptools').innerHTML = [1, 2, 3, 4].map(i => `<button class="dot${S.hl[key] == i ? ' on' : ''}" style="background:var(--hl${i})" data-hl="${i}" aria-label="형광펜 ${i}"></button>`).join('')
    + `<button class="sm" data-hl="0">지우기</button><span class="grow"></span><button class="sm" data-copy>복사</button>`;
  const body = $('#pbody');
  body.innerHTML = '<p class="empty">불러오는 중…</p>';
  const tok = ++panelToken;
  try {
    const html = await ({ x: tabX, o: tabO, m: tabM, g: tabG, c: tabC })[S.tab](b, c, v);
    if (tok === panelToken) body.innerHTML = html;
  } catch (e) {
    console.error(e);
    if (tok === panelToken) body.innerHTML = '<p class="empty">자료를 불러오지 못했습니다. 다시 시도해 주세요.</p>';
  }
  body.scrollTop = 0;
}
$('#ptools').addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t) return;
  const key = `${S.b}.${S.c}.${S.sel}`;
  if (t.dataset.hl != null) {
    if (t.dataset.hl === '0') delete S.hl[key]; else S.hl[key] = +t.dataset.hl;
    store.set('hl', S.hl);
    const el = $('#v' + S.sel); el.className = `v sel${S.hl[key] ? ' h' + S.hl[key] : ''}`;
    renderPanel();
  }
  if (t.dataset.copy != null) {
    const txt = `${await verseText(S.main, S.b, S.c, S.sel)} (${longRef(S.b, S.c, S.sel)}, ${versionName(S.main)})`;
    try { await navigator.clipboard.writeText(txt); toast('복사했습니다'); } catch { toast('복사할 수 없는 환경입니다'); }
  }
});

async function tabX(b, c, v) {
  const bk = await loadBook(b);
  const list = bk.x[`${c}:${v}`] || [];
  if (!list.length) return '<p class="empty">이 절의 관주가 없습니다.</p>';
  return list.map(([tb, tc, tv, te]) => {
    let t = KRV[tb]?.[tc - 1]?.[tv - 1] || '';
    if (te) t += ' …';
    return `<button class="xr" data-ref="${tb}.${tc}.${tv}"><b>${esc(refStr(tb, tc, tv, te))}</b>${esc(t)}</button>`;
  }).join('') + '<p class="hint">관주: OpenBible.info 교차 참조 (추천 순)</p>';
}

let curWords = [], curWord = -1;
async function tabO(b, c, v) {
  const [bk] = await Promise.all([loadBook(b), loadLex()]);
  curWords = bk.o[c - 1]?.[v - 1] || [];
  curWord = -1;
  if (!curWords.length) return '<p class="empty">이 절의 원어 자료가 없습니다.</p>';
  const isHeb = b < 39;
  return `<p class="hint">${isHeb ? '히브리어 (오른쪽→왼쪽)' : '헬라어'} · 단어를 누르면 원어사전과 문법(성·수·격 등)이 나옵니다.${isHeb ? '' : ' 점선 테두리는 공인본문(TR)에만 있는 단어입니다.'}</p>
  <div class="words ${isHeb ? 'rtl' : ''}">${curWords.map((w, i) => `<button class="w${w[5] ? ' tr' : ''}" data-w="${i}"><span class="o ${isHeb ? 'heb' : 'gk'}">${esc(w[0])}</span><span class="t">${esc(w[1])}</span><span class="g">${esc(w[2])}</span></button>`).join('')}</div>
  <div id="lexbox"></div>`;
}
const KEYS = new Set(['성', '수', '격', '인칭', '시제', '어간', '태', '법', '형태', '상태']);
function morphChips(code) {
  const m = META.morph[code];
  if (!code || !m || code === 'H' || code === 'A') return '';
  return `<div class="chips">${m.filter(([k]) => k !== '코드').map(([k, val]) => `<span class="chip${['성', '수'].includes(k) ? ' k' : ''}"><em>${esc(k)}</em>${esc(val)}</span>`).join('')}</div>`;
}
function cleanDef(html) {
  // definitions come from the lexicon file: keep only a few safe tags
  return esc(html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?(b|i)>/gi, m => m.toLowerCase().replace('<', '\u0001').replace('>', '\u0002')).replace(/<[^>]+>/g, ''))
    .replace(/\u0001/g, '<').replace(/\u0002/g, '>').replace(/\n+/g, '<br>');
}
function showWord(i) {
  curWord = i;
  document.querySelectorAll('.w').forEach(x => x.classList.toggle('on', +x.dataset.w === i));
  const w = curWords[i]; const isHeb = S.b < 39;
  const segs = w[4] || [];
  let html = `<div class="lex"><h4 class="${isHeb ? 'heb' : 'gk'}" dir="auto">${esc(w[0])}</h4><div class="meta">${esc(w[1])}</div><div class="kmean">뜻: <b>${esc(w[2])}</b>${w[6] && w[6] !== w[2] ? `<small>(${esc(w[6])})</small>` : ''}</div>`;
  for (const [sid, code] of segs) {
    const f = lexFind(sid);
    const e = f ? f[1] : null;
    const isMain = sid === w[3] || segs.length === 1;
    html += `<div class="seg"><div class="sh"><b class="${isHeb ? 'heb' : 'gk'}">${esc(e ? e[0] : '')}</b><span>${esc(e ? e[1] : '')}</span><span>${esc(sid)}</span></div>${e ? `<div class="ko">${esc(e[5] || e[3])}</div>` : ''}`;
    html += morphChips(code);
    if (e && isMain && e[4]) html += `<details class="def"><summary>영어 원문 뜻풀이 (${esc(e[3])})</summary>${cleanDef(e[4])}</details>`;
    html += '</div>';
  }
  html += `<p class="hint">원어사전: STEPBible TBESH/TBESG (CC BY) · 문법 분석: TAHOT/TAGNT</p></div>`;
  $('#lexbox').innerHTML = html;
  $('#lexbox').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
$('#pbody').addEventListener('click', e => {
  const w = e.target.closest('.w'); if (w) return showWord(+w.dataset.w);
  const r = e.target.closest('[data-ref]');
  if (r) { const [tb, tc, tv] = r.dataset.ref.split('.').map(Number); jump(tb, tc, tv); }
});

async function tabM(b, c, v) {
  const com = await loadCom(b);
  const avail = Object.keys(META.commentaries).filter(id => com[id]);
  if (!avail.length) return '<p class="empty">이 책의 주석이 없습니다.</p>';
  if (!avail.includes(S.com)) S.com = avail[0];
  let html = `<div class="com"><div class="cpick">${avail.map(id => `<button data-com="${id}" class="${id === S.com ? 'on' : ''}">${esc(META.commentaries[id].split(' (')[0])}</button>`).join('')}</div>`;
  html += `<p class="hint">${esc(META.commentaries[S.com])} · 개혁주의·장로교 전통 · 영어 원문(퍼블릭 도메인)</p>`;
  const m = com[S.com];
  if (S.com === 'gen') {
    const ch = m.c?.[c] || {};
    const notes = ch.v?.[v] || [];
    html += notes.length ? `<h5>${c}:${v} 난외주</h5>` + notes.map(t => `<p>${linkRefs(t)}</p>`).join('') : `<p class="empty">이 절에는 난외주가 없습니다.</p>`;
    if (ch.s) html += `<h5>${c}장 요약</h5><p>${esc(ch.s)}</p>`;
    if (m.i) html += `<details><summary class="hint">이 책의 논지 (Argument)</summary><p>${esc(m.i)}</p></details>`;
    return html + '</div>';
  }
  const ch = m[c] || {};
  const starts = Object.keys(ch).map(Number).sort((x, y) => x - y);
  let st = [...starts].reverse().find(n => n <= v && ch[n][1] >= v) ?? [...starts].reverse().find(n => n <= v);
  if (st == null) return html + `<p class="empty">${c}장의 이 절에 대한 주석이 없습니다.</p></div>`;
  const [body, end] = ch[st];
  html += `<h5 class="crange">${esc(ABBR[b])} ${c}:${st}${end > st ? '–' + end : ''} 해설</h5><div class="ctext">${body}</div>`;
  const others = starts.filter(n => n !== st);
  if (others.length) html += `<p class="hint">${c}장 다른 부분: ${others.map(n => `<button class="rl" data-ref="${b}.${c}.${n}">${c}:${n}${ch[n][1] > n ? '–' + ch[n][1] : ''}</button>`).join(' ')}</p>`;
  return html + '</div>';
}
let placeRe = null;
function placesIn(text) {
  if (!placeRe) {
    const P = META.ko.particles;
    placeRe = META.ko.places.map(p => new RegExp(`(?:^|[\\s“‘(])(?:${p.k.map(k => { const strict = k[0] === '!'; k = k.replace('!', ''); return k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (strict ? `(?=[${P}])` : `(?=[${P}]|[\\s,.;:!?)”’]|$)`); }).join('|')})`));
  }
  return META.ko.places.filter((p, i) => placeRe[i].test(text));
}
async function tabG(b, c, v) {
  const info = META.ko.books[b];
  const verse = KRV[b][c - 1][v - 1] || '';
  const inVerse = placesIn(verse);
  const inChap = placesIn(KRV[b][c - 1].join(' ')).filter(p => !inVerse.includes(p));
  const pl = p => `<div class="place"><b>${esc(p.n)}</b><p>${esc(p.d)}</p></div>`;
  let html = '';
  if (inVerse.length) html += `<h5>이 절의 지명</h5>${inVerse.map(pl).join('')}`;
  if (inChap.length) html += `<h5>${c}장에 나오는 지명</h5>${inChap.map(pl).join('')}`;
  html += `<h5>${esc(info.n)} 개관</h5><dl class="intro">
    <dt>저자</dt><dd>${esc(info.a)}</dd><dt>기록 연대</dt><dd>${esc(info.d)}</dd>
    <dt>배경·지역</dt><dd>${esc(info.p)}</dd><dt>핵심 메시지</dt><dd>${esc(info.s)}</dd></dl>`;
  return html + `<p class="hint">배경 해설은 개혁주의·전통적 견해를 바탕으로 이 앱에서 작성했습니다. 더 자세한 내용은 주석 탭(칼빈·매튜 헨리 등)을 보세요.</p>`;
}
const ENG = () => META.books.map(x => x.en);
let refRe;
function linkRefs(text) {
  refRe ||= new RegExp(`\\b(${ENG().map(n => n.replace(/ /g, '\\s')).sort((a, z) => z.length - a.length).join('|')})\\s(\\d+):(\\d+)`, 'g');
  const names = ENG();
  return esc(text).replace(refRe, (m, bn, c, v) => {
    const bi = names.findIndex(n => n === bn.replace(/\s/g, ' '));
    return bi < 0 ? m : `<button class="rl" data-ref="${bi}.${c}.${v}">${esc(refStr(bi, +c, +v))}</button>`;
  });
}
$('#pbody').addEventListener('click', e => {
  const t = e.target.closest('[data-com]'); if (!t) return;
  S.com = t.dataset.com; store.set('com2', S.com); renderPanel();
});

async function tabC(b, c, v) {
  const vs = allVersions();
  const texts = await Promise.all(vs.map(id => verseText(id, b, c, v).catch(() => '')));
  let html = vs.map((id, i) => texts[i] ? `<div class="cmp"><b>${esc(versionName(id))}</b><p>${esc(texts[i])}</p></div>` : '').join('');
  if (Object.keys(userVers).length === 0) html += `<p class="hint">ASV는 1901년 미국표준역으로 ESV와 다른 역본입니다. 개역개정·새번역·NASB·ESV는 저작권 때문에 기본 포함되지 않으며, 설정 › 역본 가져오기로 추가할 수 있습니다.</p>`;
  return html;
}

function jump(b, c, v) {
  S.b = b; S.c = c; S.sel = 0;
  renderChapter().then(() => { if (v) { $('#v' + v)?.scrollIntoView({ block: 'center' }); selectVerse(v); } });
}

// ---------- sheets ----------
function openSheet(id) { $(id).hidden = false; }
document.querySelectorAll('.sheet').forEach(s => s.addEventListener('click', e => { if (e.target === s || e.target.closest('[data-close]')) s.hidden = true; }));

let pkBook = null;
function renderPicker() {
  const body = $('#pkBody');
  if (pkBook == null) {
    $('#pkTitle').textContent = '성경 선택';
    const btn = i => `<button data-b="${i}" class="${i === S.b ? 'on' : ''}">${esc(META.books[i].ko)}</button>`;
    body.innerHTML = `<div class="testa">구약</div><div class="grid">${META.books.slice(0, 39).map((_, i) => btn(i)).join('')}</div>
      <div class="testa">신약</div><div class="grid">${META.books.slice(39).map((_, i) => btn(i + 39)).join('')}</div>`;
  } else {
    const bk = META.books[pkBook];
    $('#pkTitle').textContent = bk.ko;
    body.innerHTML = `<div class="testa"><button class="btn" data-back>‹ 책 목록</button></div><div class="grid ch">${Array.from({ length: bk.ch }, (_, i) => `<button data-c="${i + 1}" class="${pkBook === S.b && i + 1 === S.c ? 'on' : ''}">${i + 1}</button>`).join('')}</div>`;
  }
}
$('#where').onclick = () => { pkBook = null; renderPicker(); openSheet('#picker'); };
$('#pkBody').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.back != null) { pkBook = null; return renderPicker(); }
  if (t.dataset.b) { pkBook = +t.dataset.b; if (META.books[pkBook].ch === 1) { $('#picker').hidden = true; S.b = pkBook; S.c = 1; S.sel = 0; closePanel(); return renderChapter(); } return renderPicker(); }
  if (t.dataset.c) { $('#picker').hidden = true; S.b = pkBook; S.c = +t.dataset.c; S.sel = 0; closePanel(); renderChapter(); }
});

// ---------- search ----------
$('#openSearch').onclick = () => { openSheet('#search'); $('#sq').focus(); };
function bookIndex(tok) {
  const t = tok.toLowerCase().replace(/\s/g, '');
  let i = ABBR.indexOf(tok); if (i >= 0) return i;
  i = META.books.findIndex(x => x.ko === tok); if (i >= 0) return i;
  i = META.books.findIndex(x => x.en.toLowerCase().replace(/\s/g, '') === t); if (i >= 0) return i;
  i = EN3.indexOf(t.slice(0, 3)); if (i >= 0 && t.length <= 4) return i;
  i = META.books.findIndex(x => x.en.toLowerCase().replace(/\s/g, '').startsWith(t) && t.length >= 3); if (i >= 0) return i;
  i = EN3.indexOf(t); return i;
}
$('#sform').addEventListener('submit', e => {
  e.preventDefault();
  const q = $('#sq').value.trim(); if (!q) return;
  const m = q.match(/^(.+?)\s*(\d+)(?:[:장\s]\s*(\d+))?절?$/);
  if (m) { const bi = bookIndex(m[1].trim()); if (bi >= 0 && +m[2] <= META.books[bi].ch) { $('#search').hidden = true; return jump(bi, +m[2], m[3] ? +m[3] : 0); } }
  const scope = $('#sscope').value;
  const words = q.split(/\s+/);
  const res = [];
  for (let b = 0; b < 66; b++) {
    if (scope === 'ot' && b > 38 || scope === 'nt' && b < 39 || scope === 'book' && b !== S.b) continue;
    KRV[b].forEach((ch, ci) => ch.forEach((t, vi) => { if (words.every(w => t.includes(w))) res.push([b, ci + 1, vi + 1, t]); }));
  }
  const re = new RegExp(words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
  const shown = res.slice(0, 300);
  $('#sres').innerHTML = `<p class="cnt">${res.length}개 구절${res.length > 300 ? ' (처음 300개 표시)' : ''}</p>` + shown.map(([b, c, v, t]) => `<button class="xr" data-ref="${b}.${c}.${v}"><b>${esc(refStr(b, c, v))}</b>${esc(t).replace(re, '<mark>$&</mark>')}</button>`).join('');
});
$('#sres').addEventListener('click', e => {
  const r = e.target.closest('[data-ref]'); if (!r) return;
  const [b, c, v] = r.dataset.ref.split('.').map(Number); $('#search').hidden = true; jump(b, c, v);
});

// ---------- settings & import ----------
$('#openSettings').onclick = () => { renderSettings(); openSheet('#settings'); };
function applyFs() { document.documentElement.style.setProperty('--fs', S.fs + 'px'); }
function renderSettings() {
  $('#fs').value = S.fs; $('#inter').checked = S.inter; $('#esvKey').value = S.esvKey;
  $('#optHead').checked = S.head; $('#optRed').checked = S.red; $('#optXm').checked = S.xm;
  $('#cmpList').innerHTML = allVersions().filter(id => id !== S.main).map(id => `<label><input type="checkbox" value="${esc(id)}" ${S.cmp.includes(id) ? 'checked' : ''}> ${esc(versionName(id))}</label>`).join('') || '<span class="hint">추가된 역본이 없습니다.</span>';
  $('#impList').innerHTML = Object.entries(userVers).map(([id, x]) => `<div class="row"><span class="grow">${esc(x.name)} <span class="hint">(${x.count}절)</span></span><button data-del="${esc(id)}">삭제</button></div>`).join('');
}
$('#fs').oninput = e => { S.fs = +e.target.value; store.set('fs', S.fs); applyFs(); };
for (const [id, k] of [['optHead', 'head'], ['optRed', 'red'], ['optXm', 'xm']]) $('#' + id).onchange = e => { S[k] = e.target.checked; store.set(k, S[k]); renderChapter(true); };
$('#inter').onchange = e => { S.inter = e.target.checked; store.set('inter', S.inter); renderChapter(true); };
$('#cmpList').onchange = () => { S.cmp = [...document.querySelectorAll('#cmpList input:checked')].map(x => x.value); store.set('cmp', S.cmp); renderVers(); renderChapter(true); };
$('#esvSave').onclick = () => { S.esvKey = $('#esvKey').value.trim(); store.set('esvKey', S.esvKey); esvCache.clear(); if (!S.esvKey) { S.cmp = S.cmp.filter(x => x !== 'esv'); if (S.main === 'esv') S.main = 'krv'; } renderVers(); renderSettings(); renderChapter(true); toast(S.esvKey ? 'ESV 키를 저장했습니다' : 'ESV 키를 지웠습니다'); };
$('#impList').addEventListener('click', async e => {
  const d = e.target.closest('[data-del]'); if (!d) return;
  const id = d.dataset.del;
  delete userVers[id]; try { await idb.del(id); } catch {}
  S.cmp = S.cmp.filter(x => x !== id); if (S.main === id) S.main = 'krv';
  store.set('cmp', S.cmp); store.set('main', S.main);
  renderVers(); renderSettings(); renderChapter(true);
});

const KO_FULL = () => META.books.map(b => b.ko);
function parseVersion(text) {
  const books = Array.from({ length: 66 }, () => []);
  let count = 0;
  const put = (b, c, v, t) => { if (b < 0 || b > 65 || !c || !v || !t) return; (books[b][c - 1] ||= [])[v - 1] = String(t).trim(); count++; };
  const s = text.replace(/^﻿/, '').trim();
  if (s[0] === '[' || s[0] === '{') {
    const j = JSON.parse(s);
    if (Array.isArray(j)) {
      j.slice(0, 66).forEach((bk, bi) => {
        const chs = Array.isArray(bk) ? bk : bk.chapters;
        (chs || []).forEach((ch, ci) => (ch || []).forEach((t, vi) => put(bi, ci + 1, vi + 1, typeof t === 'string' ? t : t?.text)));
      });
    } else {
      const root = j.books || j;
      for (const [name, chs] of Object.entries(root)) {
        const bi = bookIndex(name); if (bi < 0) continue;
        for (const [c, vs] of Object.entries(chs)) for (const [v, t] of Object.entries(vs)) put(bi, +c, +v, typeof t === 'string' ? t : t?.text);
      }
    }
  } else {
    for (const line of s.split(/\r?\n/)) {
      const l = line.trim(); if (!l) continue;
      let m = l.match(/^(\d{1,2})[\t,](\d+)[\t,](\d+)[\t,](.+)$/);
      if (m) { put(+m[1] - 1, +m[2], +m[3], m[4]); continue; }
      m = l.match(/^([1-3]?\s?[^\d\s:]+)\s?(\d+)\s*[:：]\s*(\d+)\s+(.+)$/);
      if (m) put(bookIndex(m[1].trim()), +m[2], +m[3], m[4]);
    }
  }
  return { books, count };
}
$('#impBtn').onclick = async () => {
  const f = $('#impFile').files[0];
  const name = $('#impName').value.trim() || (f ? f.name.replace(/\.\w+$/, '') : '');
  if (!f) { $('#impMsg').textContent = '파일을 먼저 선택해 주세요.'; return; }
  $('#impMsg').textContent = '읽는 중…';
  try {
    const { books, count } = parseVersion(await f.text());
    if (count < 10) { $('#impMsg').textContent = '구절을 찾지 못했습니다. 아래 지원 형식을 확인해 주세요.'; return; }
    const id = 'u' + Date.now().toString(36);
    userVers[id] = { name, books, count };
    let saved = true; try { await idb.put(id, userVers[id]); } catch { saved = false; }
    if (!S.cmp.includes(id)) S.cmp.push(id); store.set('cmp', S.cmp);
    $('#impMsg').textContent = `${name}: ${count.toLocaleString()}절을 가져왔습니다.${saved ? '' : ' (이 환경에서는 기기에 저장되지 않아 새로고침하면 사라집니다)'}`;
    $('#impFile').value = ''; $('#impName').value = '';
    renderVers(); renderSettings(); renderChapter(true);
  } catch (err) { $('#impMsg').textContent = '파일을 읽지 못했습니다: ' + err.message; }
};

// ---------- hash routing ----------
function fromHash() {
  const m = location.hash.slice(1).match(/^([1-3]?[a-z]{2,3})-(\d+)(?:-(\d+))?$/);
  if (!m) return false;
  const b = EN3.indexOf(m[1]); if (b < 0) return false;
  const c = Math.min(+m[2], META.books[b].ch) || 1;
  return [b, c, m[3] ? +m[3] : 0];
}
window.addEventListener('hashchange', () => {
  const r = fromHash(); if (!r) return;
  const [b, c, v] = r;
  if (b === S.b && c === S.c && v === S.sel) return;
  if (b !== S.b || c !== S.c) jump(b, c, v); else if (v) selectVerse(v);
});

// ---------- boot ----------
(async () => {
  applyFs();
  try {
    META = await getJSON('data/meta.json');
    KRV = await getJSON('data/krv.json', n => { $('#loading').textContent = `개역한글 본문을 불러오는 중… ${(n / 1048576).toFixed(1)} MB`; });
  } catch (e) {
    $('#loading').textContent = '성경 데이터를 불러오지 못했습니다. 새로고침해 주세요.';
    console.error(e); return;
  }
  try { Object.assign(userVers, await idb.all()); } catch {}
  if (!allVersions().includes(S.main)) S.main = 'krv';
  S.cmp = S.cmp.filter(x => allVersions().includes(x) && x !== S.main);
  const h = fromHash();
  const pos = store.get('pos', [42, 3]);
  [S.b, S.c] = h || pos;
  renderVers();
  await renderChapter();
  if (h && h[2]) selectVerse(h[2]);
  loadLex().catch(() => {});
})();
}
