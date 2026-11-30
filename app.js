'use strict';
/* ===== データ ===== */
const C = window.COURSE, ITEMS = {}, BYKM = {};
C.forEach((d, di) => (d.items || []).forEach((s, i) => {
  const [km, ro, kana, ja] = s.split('|'), id = `${di + 1}_${i}`;
  ITEMS[id] = { id, km, ro, kana, ja, day: di }; BYKM[km] = id;
}));
// 入れ替え練習の文（習った単語を組み替えた新しい文）。id は「日_m番号」
const MIX = window.MIX || {};
Object.keys(MIX).forEach(dn => MIX[dn].forEach((s, i) => {
  const [km, ro, kana, ja] = s.split('|'), id = `${dn}_m${i}`;
  ITEMS[id] = { id, km, ro, kana, ja, day: dn - 1, mix: true };
}));
const TOTAL = C.length, INTERVAL = [1, 2, 4, 7, 14, 30];
const $app = document.getElementById('app');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pad = n => String(n).padStart(2, '0');
const dkey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dnum = (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);

/* ===== 保存 ===== */
const KEY = 'khmer_v1';
let S = { lesson: 0, done: {}, srs: {}, mission: {}, tests: {}, sess: null, set: { voice: 'mix', lock: 'KhmerUnlock', km: true } };
try { const j = JSON.parse(localStorage.getItem(KEY)); if (j) S = Object.assign(S, j, { set: Object.assign(S.set, j.set) }); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
const doneToday = () => !!S.done[dkey()];
function streak() {
  let n = 0; const d = new Date(); if (!S.done[dkey(d)]) d.setDate(d.getDate() - 1);
  while (S.done[dkey(d)]) { n++; d.setDate(d.getDate() - 1); } return n;
}
const unlockUrl = () => `shortcuts://run-shortcut?name=${encodeURIComponent(S.set.lock)}&input=text&text=${dkey()}`;

/* ===== 音声 ===== */
// iPhoneでは「タップで一度再生した音声プレーヤー」しか自動再生できないため、お手本も自分の録音も同じ player で鳴らす
const player = new Audio(); let flip = 0, rec = null, myUrl = null;
const SILENT = (() => { // タップの瞬間に鳴らしてプレーヤーを解錠するための無音(0.05秒)
  const n = 400, b = new Uint8Array(44 + n), dv = new DataView(b.buffer), w = (o, s) => [...s].forEach((c, i) => b[o + i] = c.charCodeAt(0));
  w(0, 'RIFF'); dv.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); w(36, 'data'); dv.setUint32(40, n, true); b.fill(128, 44);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
})();
// iPhone: 録音モードのままだと再生音が小さくなるので、録音時以外は「再生専用」に切り替える（消音スイッチ中も鳴る）
const audioMode = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch (e) {} };
audioMode('playback');
function play(id, opt = {}) {
  let v = opt.voice || S.set.voice; if (v === 'mix') v = (flip++ % 2) ? 'm' : 'f';
  player.src = `audio/${v}/${id}.mp3?v=2`; player.playbackRate = opt.slow ? 0.65 : 1;
  player.onended = opt.then || null; player.play().catch(() => {});
}
function playMine(then) {
  if (!myUrl) return then && then();
  player.src = myUrl; player.playbackRate = 1; player.onended = then || null; player.play().catch(() => then && then());
}
let recStream = null;
function stopRec() { // 録音を止めずに次の画面へ進んだ時に、マイクを使いっぱなしにしない
  if (rec && rec.state === 'recording') { rec.onstop = null; try { rec.stop(); } catch (e) {} }
  if (recStream) { recStream.getTracks().forEach(t => t.stop()); recStream = null; audioMode('playback'); }
}
const micOK = () => !!(navigator.mediaDevices && window.MediaRecorder && window.isSecureContext);
async function toggleRec(btn, onDone) {
  if (rec && rec.state === 'recording') { rec.stop(); return; }
  try {
    player.onended = null; player.src = SILENT; player.playbackRate = 1; player.play().catch(() => {});
    audioMode('play-and-record');
    const stream = recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [], r = rec = new MediaRecorder(stream);
    r.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    r.onstop = () => {
      stream.getTracks().forEach(t => t.stop()); recStream = null; audioMode('playback'); // マイクを離さないとiPhoneは再生音が極端に小さくなる
      btn.textContent = '🎙 もう一度録音'; btn.classList.remove('ng');
      if (myUrl) URL.revokeObjectURL(myUrl);
      myUrl = URL.createObjectURL(new Blob(chunks, { type: r.mimeType || 'audio/mp4' })); onDone();
    };
    rec.start(); btn.textContent = '■ 止めて聞き比べる'; btn.classList.add('ng');
  } catch (e) { audioMode('playback'); btn.textContent = '✓ 声に出して言った'; onDone(true); }
}
function recBtnHtml() { return micOK() ? '<button class="btn" id="rec">🎙 録音して聞き比べる</button>' : '<button class="btn" id="rec">✓ 声に出して言った</button>'; }
function wireRec(id, onSaid) {
  const b = document.getElementById('rec'); if (!b) return;
  if (myUrl) { URL.revokeObjectURL(myUrl); myUrl = null; }
  const compare = () => playMine(() => play(id));
  b.onclick = () => { if (!micOK()) { b.textContent = '✓ 言えた！'; b.classList.add('ok'); onSaid(); return; }
    toggleRec(b, noPlay => { onSaid(); if (noPlay) return;
      if (!document.getElementById('mineb')) { const m = document.createElement('button'); m.className = 'btn'; m.id = 'mineb'; m.textContent = '▶ 自分の声 → お手本を聞く'; m.onclick = compare; b.after(m); }
      compare(); }); };
}

/* ===== 復習(SRS) ===== */
function grade(id, g) {
  const t = dnum(), r = S.srs[id] || { box: 0, due: t };
  if (g === 2) { r.box = Math.min(r.box + 1, INTERVAL.length - 1); r.due = t + INTERVAL[r.box]; }
  else if (g === 1) r.due = t + 1; else { r.box = Math.max(0, r.box - 1); r.due = t + 1; }
  S.srs[id] = r; save();
}
function pickReview(n, exclude) {
  const t = dnum(), ex = new Set(exclude);
  return shuffle(Object.keys(S.srs).filter(id => ITEMS[id] && !ex.has(id)))
    .sort((a, b) => (S.srs[a].due > t) - (S.srs[b].due > t) || S.srs[a].box - S.srs[b].box).slice(0, n);
}

/* ===== セッション組み立て ===== */
// 会話の1行: 数字だけなら「相手→自分」の交互。[参照, 'a'(相手)|'b'(自分), お題の日本語] で個別指定。参照は同じ日の番号か '日_番号'
const dlg = (di, d) => d.dialog.map((e, p) => { const [ref, role, ja] = Array.isArray(e) ? e : [e, p % 2 ? 'b' : 'a']; return { id: typeof ref === 'string' ? ref : `${di + 1}_${ref}`, me: role === 'b', ja }; });
function buildSteps(extra) {
  const li = S.lesson, day = (!extra && C[li]) || { t: '復習トレーニング', review: true }, steps = [];
  if (!day.review) {
    const ids = day.items.map((_, i) => `${li + 1}_${i}`);
    const mx = (MIX[li + 1] || []).map((_, i) => `${li + 1}_m${i}`);
    steps.push({ k: 'learn', name: '聞いてまねる', ids });
    steps.push({ k: 'shadow', name: 'シャドーイング', ids });
    steps.push({ k: 'quiz', name: '聞き取りクイズ', fresh: ids, ids: shuffle([...ids, ...pickReview(6, ids)]) });
    steps.push({ k: 'speak', name: '日本語→クメール語', ids: shuffle([...ids, ...pickReview(15, [...ids, ...mx])]) });
    if (mx.length) steps.push({ k: 'speak', name: '入れ替え練習', ids: mx, hint: '習った単語を組み合わせた「初めての文」です。自力で組み立てて言ってみよう' });
    if (day.dialog) steps.push({ k: 'talk', name: '会話ロールプレイ', lines: dlg(li, day) });
  } else {
    const f = day.focus;
    steps.push({ k: 'quiz', name: '聞き取りクイズ', ids: pickReview(extra ? 10 : f === 'listen' ? 30 : f === 'final' ? 10 : 16, []) });
    steps.push({ k: 'speak', name: '日本語→クメール語', ids: pickReview(extra ? 10 : f === 'speak' ? 30 : f === 'final' ? 10 : 20, []) });
    const ds = []; C.forEach((d, di) => { if (d.dialog && di < S.lesson) ds.push(dlg(di, d)); });
    shuffle(ds.slice(-8)).slice(0, extra ? 1 : 3).forEach(lines => steps.push({ k: 'talk', name: '会話ロールプレイ', lines }));
    // 週1回の総復習日と最終日は、最後にやり直しなしのテスト
    if (!extra && C[li] && (!f || f === 'final')) steps.push({ k: 'test', name: f === 'final' ? '卒業テスト' : '週末テスト', final: f === 'final', n: f === 'final' ? 20 : 10, ids: [1] });
  }
  return { title: day.t, tip: day.tip, steps: steps.filter(s => (s.ids || s.lines).length), extra: !!extra };
}
let SES = null, si = 0;
function startSession(extra) {
  SES = buildSteps(extra); si = 0;
  if (!extra && S.sess && S.sess.date === dkey() && S.sess.lesson === S.lesson) si = Math.min(S.sess.step, SES.steps.length - 1);
  runStep();
}
function nextStep() {
  si++; if (!SES.extra) { S.sess = { date: dkey(), lesson: S.lesson, step: si }; save(); }
  si >= SES.steps.length ? finish() : runStep();
}
function head(sub, p) {
  stopRec();
  return`<div class="top"><button class="x" id="quit">×</button><div style="flex:1"><div class="mut sm">ステップ ${si + 1}/${SES.steps.length}・${esc(SES.steps[si].name)}</div></div><div class="mut sm">${esc(sub)}</div></div>
  <div class="bar"><i style="width:${Math.round(p * 100)}%"></i></div>`;
}
const wireQuit = () => { document.getElementById('quit').onclick = () => { player.pause(); home(); }; };
const itemHtml = it => `<div class="kana">${esc(it.kana)}</div><div class="ro">${esc(it.ro)}</div>${S.set.km ? `<div class="km">${esc(it.km)}</div>` : ''}`;
function runStep() { window.scrollTo(0, 0); ({ learn: stepLearn, shadow: stepShadow, quiz: stepQuiz, speak: stepSpeak, talk: stepTalk, test: stepTest })[SES.steps[si].k](SES.steps[si]); }

/* --- 1. 聞いてまねる --- */
function stepLearn(st, i = 0) {
  if (i >= st.ids.length) return nextStep();
  const it = ITEMS[st.ids[i]]; let heard = 0, said = false;
  $app.innerHTML = head(`${i + 1}/${st.ids.length}`, i / st.ids.length) +
    (i === 0 && SES.tip ? `<div class="tip">💡 ${esc(SES.tip)}</div>` : '') +
    `<div class="card"><div class="ja">${esc(it.ja)}</div>${itemHtml(it)}</div>
    <div class="row"><button class="btn pri" id="p1">▶ 聞く</button><button class="btn" id="p2">🐢 ゆっくり</button></div>
    ${recBtnHtml()}<button class="btn ok" id="nx" disabled>次へ</button>
    <div class="mut sm" id="hint" style="text-align:center">2回聞いて、1回声に出すと進めます</div>`;
  wireQuit();
  const chk = () => { document.getElementById('nx').disabled = !(heard >= 2 && said); };
  document.getElementById('p1').onclick = () => { heard++; play(it.id); chk(); };
  document.getElementById('p2').onclick = () => { heard++; play(it.id, { slow: true }); chk(); };
  wireRec(it.id, () => { said = true; chk(); });
  document.getElementById('nx').onclick = () => { if (!S.srs[it.id]) { S.srs[it.id] = { box: 0, due: dnum() + 1 }; save(); } stepLearn(st, i + 1); };
  if (i > 0) { heard++; play(it.id); }
}

/* --- 1.5 シャドーイング：音声のすぐ後に続けて3回まねる --- */
function stepShadow(st, i = 0) {
  if (i >= st.ids.length) return nextStep();
  const it = ITEMS[st.ids[i]]; let r = 0;
  const label = ['▶ 1回目：ゆっくり聞いてまねる', '言えた → 2回目（ふつうの速さ）', '言えた → 3回目（別の声）', '言えた → 次へ'];
  $app.innerHTML = head(`${i + 1}/${st.ids.length}`, i / st.ids.length) +
    (i === 0 ? `<div class="tip">💡 音声が終わったらすぐ、同じ速さ・同じ調子で声に出します。意味より「音をそっくりまねる」ことに集中。</div>` : '') +
    `<div class="card">${itemHtml(it)}<div class="mut" style="text-align:center;margin-top:6px">${esc(it.ja)}</div></div>
    <div class="big" id="cnt" style="font-size:30px">0 / 3</div><button class="btn pri" id="go2">${label[0]}</button>`;
  wireQuit();
  document.getElementById('go2').onclick = e => {
    if (r >= 3) return stepShadow(st, i + 1);
    play(it.id, r === 0 ? { slow: true, voice: 'f' } : { voice: r === 1 ? 'f' : 'm' }); r++;
    document.getElementById('cnt').textContent = `${r} / 3`; e.target.textContent = label[r];
  };
}

/* --- 2. 聞き取りクイズ --- */
function stepQuiz(st) {
  const q = [...st.ids], total = q.length; let cleared = 0;
  const pool = Object.keys(ITEMS).filter(id => S.srs[id] || st.ids.includes(id));
  (function ask() {
    if (!q.length) return nextStep();
    const id = q.shift(), it = ITEMS[id];
    // 2週目以降、一度は言えた表現は選択肢なし（実際の会話に近い聞き取り）
    if (S.lesson >= 7 && S.srs[id] && S.srs[id].box >= 1 && !(st.fresh || []).includes(id)) {
      $app.innerHTML = head(`${cleared + 1}/${total}`, cleared / total) +
        `<div class="card" style="text-align:center"><div class="mut">選択肢なし：意味を思い浮かべてから答えを見よう</div>
        <div class="row"><button class="btn pri" id="p1">▶ もう一度</button><button class="btn" id="p2">🐢 ゆっくり</button></div><div id="ans"></div></div>
        <div id="act"><button class="btn pri" id="show">答えを見る</button></div>`;
      wireQuit();
      document.getElementById('p1').onclick = () => play(id);
      document.getElementById('p2').onclick = () => play(id, { slow: true });
      document.getElementById('show').onclick = () => {
        document.getElementById('ans').innerHTML = `<div class="ja">${esc(it.ja)}</div>${itemHtml(it)}`;
        document.getElementById('act').innerHTML = `<div class="row"><button class="btn ng" id="no">分からなかった</button><button class="btn ok" id="yes">分かった</button></div>`;
        document.getElementById('no').onclick = () => { q.push(id); grade(id, 0); ask(); };
        document.getElementById('yes').onclick = () => { cleared++; ask(); };
      };
      return play(id);
    }
    const opts = shuffle([id, ...shuffle(pool.filter(x => ITEMS[x].ja !== it.ja)).slice(0, 3)]);
    $app.innerHTML = head(`${cleared + 1}/${total}`, cleared / total) +
      `<div class="card" style="text-align:center"><div class="mut">聞こえた言葉の意味は？</div>
      <div class="row"><button class="btn pri" id="p1">▶ もう一度</button><button class="btn" id="p2">🐢 ゆっくり</button></div></div>
      ${opts.map(o => `<button class="ch" data-id="${o}">${esc(ITEMS[o].ja)}</button>`).join('')}<div id="after"></div>`;
    wireQuit();
    document.getElementById('p1').onclick = () => play(id);
    document.getElementById('p2').onclick = () => play(id, { slow: true });
    let answered = false;
    $app.querySelectorAll('.ch').forEach(b => b.onclick = () => {
      if (answered) return; answered = true; const right = b.dataset.id === id;
      $app.querySelector(`.ch[data-id="${id}"]`).classList.add('good');
      if (right) cleared++; else { b.classList.add('bad'); q.push(id); grade(id, 0); }
      document.getElementById('after').innerHTML = `<div class="card">${itemHtml(it)}</div><button class="btn ok" id="nx">${right ? '正解！ 次へ' : '次へ（あとでもう一度出ます）'}</button>`;
      document.getElementById('nx').onclick = ask; play(id);
      document.getElementById('nx').scrollIntoView({ behavior: 'smooth', block: 'end' });
    });
    play(id);
  })();
}

/* --- 3. 日本語→クメール語 --- */
function stepSpeak(st) {
  const q = [...st.ids], total = q.length; let cleared = 0;
  (function ask() {
    if (!q.length) return nextStep();
    const id = q.shift(), it = ITEMS[id];
    $app.innerHTML = head(`${cleared + 1}/${total}`, cleared / total) +
      `<div class="card"><div class="mut" style="text-align:center">${esc(st.hint || 'クメール語で声に出して言ってみよう')}</div><div class="ja">${esc(it.ja)}</div><div id="ans"></div></div>
      <div id="act"><button class="btn pri" id="show">答えを聞く</button></div>`;
    wireQuit();
    document.getElementById('show').onclick = () => {
      document.getElementById('ans').innerHTML = itemHtml(it); play(id);
      document.getElementById('act').innerHTML = `<div class="row"><button class="btn" id="p1">▶ もう一度</button><button class="btn" id="p2">🐢 ゆっくり</button></div>${recBtnHtml()}
        <div class="mut sm" style="text-align:center;margin-top:8px">自己採点</div>
        <div class="row"><button class="btn ng" data-g="0">言えない</button><button class="btn" data-g="1">あやしい</button><button class="btn ok" data-g="2">言えた</button></div>`;
      document.getElementById('p1').onclick = () => play(id);
      document.getElementById('p2').onclick = () => play(id, { slow: true });
      wireRec(id, () => {});
      $app.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { const g = +b.dataset.g; grade(id, g); if (g === 0) q.push(id); else cleared++; ask(); });
    };
  })();
}

/* --- 4. 会話ロールプレイ --- */
function stepTalk(st, p = 0, log = '') {
  if (p >= st.lines.length) return nextStep();
  const ln = st.lines[p], it = ITEMS[ln.id], me = ln.me, ja = ln.ja || it.ja;
  const bubble = (who, body, cls) => `<div class="bub ${cls}"><div class="who">${who}</div>${body}</div>`;
  const doneBub = bubble(me ? 'あなた' : '相手', `<b>${esc(it.kana)}</b><div class="mut sm">${esc(ja)}</div>`, me ? 'b' : 'a');
  $app.innerHTML = head(`${p + 1}/${st.lines.length}`, p / st.lines.length) + `<div class="mut sm">相手のセリフは音だけで聞き取り、自分の番は声に出して答えよう</div>` + log +
    (me ? bubble('あなたの番', `<div class="ja" style="font-size:19px">「${esc(ja)}」と言おう</div><div id="ans"></div>`, 'b') + `<button class="btn pri" id="show">言った！ 答えを聞く</button>`
        : bubble('相手', `<div id="ans" class="mut">🔊 何と言った？</div>`, 'a') + `<div class="row"><button class="btn" id="p1">▶ もう一度</button><button class="btn pri" id="show">意味を見る</button></div>`) +
    `<button class="btn ok" id="nx" disabled>次へ</button>`;
  wireQuit();
  const pv = me ? 'm' : 'f', v = S.set.voice === 'mix' ? pv : S.set.voice;
  if (!me) { play(it.id, { voice: v }); document.getElementById('p1').onclick = () => play(it.id, { voice: v }); }
  document.getElementById('show').onclick = () => { document.getElementById('ans').innerHTML = itemHtml(it) + (me ? '' : `<div style="text-align:center">${esc(ja)}</div>`); if (me) play(it.id, { voice: v }); document.getElementById('nx').disabled = false; };
  document.getElementById('nx').onclick = () => stepTalk(st, p + 1, log + doneBub);
}

/* --- 5. テスト：やり直しなしの一発勝負。聞き取りn問＋スピーキングn問 --- */
const PASS = 80;
function testPick(n, final) {
  const li = S.lesson, learned = shuffle(Object.keys(S.srs).filter(id => ITEMS[id]));
  if (final) return learned.slice(0, n);
  const recent = learned.filter(id => ITEMS[id].day >= li - 6), older = learned.filter(id => ITEMS[id].day < li - 6);
  return shuffle([...recent.slice(0, Math.ceil(n * 0.7)), ...older, ...recent.slice(Math.ceil(n * 0.7))].slice(0, n));
}
function stepTest(st) {
  const L = testPick(st.n, st.final), Sp = testPick(st.n, st.final), pool = Object.keys(S.srs).filter(id => ITEMS[id]);
  let ls = 0, ss = 0;
  const top = (part, i, n) => head(`${part} ${i + 1}/${n}`, (part === '聞き取り' ? i : n + i) / (n * 2));
  $app.innerHTML = head('', 0) + `<div class="big">📝</div><h1 style="text-align:center">${esc(st.name)}</h1>
    <div class="card"><ol><li>聞き取り ${L.length}問（4択）</li><li>スピーキング ${Sp.length}問（自己採点）</li></ol>
    <div class="mut sm">やり直しなしの一発勝負です。合格ラインは${PASS}%。結果は記録され、ホームでいつでも見られます。不合格でも先へ進めます。</div></div>
    <button class="btn pri" id="st">テストをはじめる</button>`;
  wireQuit(); document.getElementById('st').onclick = () => listen(0);
  function listen(i) {
    if (i >= L.length) return speak(0);
    const id = L[i], it = ITEMS[id], opts = shuffle([id, ...shuffle(pool.filter(x => ITEMS[x].ja !== it.ja)).slice(0, 3)]);
    $app.innerHTML = top('聞き取り', i, L.length) + `<div class="card" style="text-align:center"><div class="mut">聞こえた言葉の意味は？</div><button class="btn pri" id="p1">▶ もう一度聞く</button></div>
      ${opts.map(o => `<button class="ch" data-id="${o}">${esc(ITEMS[o].ja)}</button>`).join('')}`;
    wireQuit(); document.getElementById('p1').onclick = () => play(id);
    let done = false;
    $app.querySelectorAll('.ch').forEach(b => b.onclick = () => {
      if (done) return; done = true; const right = b.dataset.id === id;
      $app.querySelector(`.ch[data-id="${id}"]`).classList.add('good');
      if (right) ls++; else { b.classList.add('bad'); grade(id, 0); }
      const ses = SES; setTimeout(() => { if (SES === ses) listen(i + 1); }, right ? 500 : 1300); // 途中でやめた時に画面が戻らないように
    });
    play(id);
  }
  function speak(i) {
    if (i >= Sp.length) return result();
    const id = Sp[i], it = ITEMS[id];
    $app.innerHTML = top('スピーキング', i, Sp.length) + `<div class="card"><div class="mut" style="text-align:center">クメール語で声に出して言おう</div><div class="ja">${esc(it.ja)}</div><div id="ans"></div></div>
      <div id="act"><button class="btn pri" id="show">言った！ 答えを聞く</button></div>`;
    wireQuit();
    document.getElementById('show').onclick = () => {
      document.getElementById('ans').innerHTML = itemHtml(it); play(id);
      document.getElementById('act').innerHTML = `<div class="mut sm" style="text-align:center">正直に自己採点</div>
        <div class="row"><button class="btn ng" data-g="0">言えない</button><button class="btn" data-g="1">あやしい</button><button class="btn ok" data-g="2">言えた</button></div>`;
      $app.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { const g = +b.dataset.g; ss += g / 2; grade(id, g); speak(i + 1); });
    };
  }
  function result() {
    const n = L.length + Sp.length, pct = n ? Math.round((ls + ss) / n * 100) : 0, ok = pct >= PASS;
    S.tests[S.lesson] = { d: dkey(), name: st.name, l: ls, ln: L.length, s: ss, sn: Sp.length, pct }; save();
    $app.innerHTML = head('結果', 1) + `<div class="big">${ok ? '🏆' : '💪'}</div><h1 style="text-align:center">${pct}%　${ok ? '合格！' : 'あと少し'}</h1>
      <div class="stats"><div class="stat"><b>${ls}<span class="sm">/${L.length}</span></b><span class="mut sm">聞き取り</span></div><div class="stat"><b>${ss}<span class="sm">/${Sp.length}</span></b><span class="mut sm">スピーキング</span></div></div>
      <div class="card mut sm">${ok ? 'この調子です。間違えた表現は明日からの復習に優先して出ます。' : `合格ラインは${PASS}%。間違えた表現は明日からの復習に優先して出るので、そのまま先へ進んで大丈夫です。`}</div>
      <button class="btn ok" id="nx">結果を記録して進む</button>`;
    wireQuit(); document.getElementById('nx').onclick = nextStep;
  }
}

/* ===== 完了 ===== */
function finish() {
  player.pause();
  if (SES.extra) return home();
  const today = dkey(), lessonDone = S.lesson, ahead = !!S.done[today];   // ahead: 今日2つ目以降（先取り）
  S.done[today] = true; S.lesson++; S.sess = null; S.lastLesson = lessonDone; save();
  doneScreen(ahead);
}
function missionHtml() {
  const today = dkey(), d = C[S.lastLesson] || {}, n = (d.items || []).length;
  const id = n ? `${S.lastLesson + 1}_${n - 1}` : pickReview(1, [])[0]; if (!id) return '';
  const it = ITEMS[id];
  return `<div class="card"><b>🎯 今日の実戦ミッション（任意）</b><div class="mut sm">下のフレーズを、今日中に実際の相手に声かボイスメッセージで使おう。本物の相手に通じた1回は、練習100回より記憶に残ります。</div>
    <div style="margin:10px 0">${itemHtml(it)}<div style="text-align:center">${esc(it.ja)}</div></div>
    <div class="row"><button class="btn" id="mp">▶ 聞く</button><button class="btn ${S.mission[today] ? 'ok' : ''}" id="md">${S.mission[today] ? '✓ 使った！' : '使った！'}</button></div></div>`;
}
function wireMission() {
  const d = C[S.lastLesson] || {}, n = (d.items || []).length, id = n ? `${S.lastLesson + 1}_${n - 1}` : null;
  const mp = document.getElementById('mp'), md = document.getElementById('md'); if (!mp) return;
  mp.onclick = () => id && play(id);
  md.onclick = () => { S.mission[dkey()] = true; save(); md.textContent = '✓ 使った！'; md.classList.add('ok'); };
}
function doneScreen(ahead) {
  window.scrollTo(0, 0);
  $app.innerHTML = `<div class="big">${ahead ? '🚀' : '🎉'}</div><h1 style="text-align:center">${ahead ? '先取りクリア！' : '今日の課題クリア！'}</h1>
    <p class="mut" style="text-align:center">${S.lesson}/${TOTAL}日目まで完了・連続 ${streak()} 日</p>
    ${ahead ? `<div class="tip">先に進んでも、明日のロックは免除されません。明日も1セッションやると解除されます。</div>`
      : `<a class="btn pri" href="${unlockUrl()}">🔓 SNSのロックを解除する</a>
    <div class="mut sm" style="text-align:center">押すと「ショートカット」が開き、今日の分のロックが外れます</div>`}
    ${missionHtml()}<button class="btn ghost" id="hm">ホームへ</button>`;
  wireMission(); document.getElementById('hm').onclick = home;
}

/* ===== ホーム ===== */
function home() {
  stopRec(); SES = null; window.scrollTo(0, 0);
  const done = doneToday(), li = Math.min(S.lesson, TOTAL), day = C[S.lesson], learned = Object.keys(S.srs).length;
  const dots = C.map((d, i) => `<div class="dot ${i < S.lesson ? 'done' : i === S.lesson ? 'cur' : ''} ${d.review ? 'rev' : ''}"></div>`).join('');
  const resume = S.sess && S.sess.date === dkey() && S.sess.lesson === S.lesson && S.sess.step > 0;
  $app.innerHTML = `<h1>クメール語 45日チャレンジ</h1><div class="mut">会話できるようになるまで、1日20分</div>
    <div class="stats" style="margin-top:12px"><div class="stat"><b>${li}<span class="sm">/${TOTAL}</span></b><span class="mut sm">日目</span></div>
      <div class="stat"><b>🔥${streak()}</b><span class="mut sm">連続日数</span></div><div class="stat"><b>${learned}</b><span class="mut sm">覚えた表現</span></div></div>
    <div class="card"><div class="dots">${dots}</div></div>
    ${done ? `<div class="card open"><b>🔓 今日の課題は完了。SNS解放中</b><div class="mut sm">0時になると自動でまたロックされます。</div>
        <a class="btn pri" href="${unlockUrl()}">ロック解除をもう一度実行</a></div>${missionHtml()}
        ${day ? `<div class="card"><div class="mut sm">先取り・${S.lesson + 1}日目</div><h2 style="margin:2px 0 6px">${esc(day.t)}</h2>
          <div class="mut sm">余裕がある日は先へ進めます。何日分進めても、SNSロックが外れるのは今日だけ。明日も1セッションは必須です。</div>
          <button class="btn" id="go">${resume ? '先取りの続きから再開する' : '次の日に進む'}</button></div>` : ''}
        <button class="btn" id="extra">＋ 追加で5分練習する</button>`
      : `<div class="card lock"><b>🔒 SNSロック中</b><div class="mut sm">今日の課題を終えるまで、X・Instagram・TikTok・Threads・YouTubeは開けません。</div></div>
        <div class="card"><div class="mut sm">${S.lesson < TOTAL ? `${S.lesson + 1}日目` : '45日完走後の維持メニュー'}</div><h2 style="margin:2px 0 6px">${esc(day ? day.t : '復習トレーニング')}</h2>
        <div class="mut sm">${day && !day.review ? `新しい表現 ${day.items.length}個 ＋ シャドーイング・復習・約20分` : day && day.focus === 'final' ? '総復習 ＋ 卒業テスト（全範囲から40問）' : day && !day.focus ? '新出なし・総復習 ＋ 週末テスト（20問）' : '新出なし・総復習と会話練習・約20分'}</div>
        <button class="btn pri" id="go">${resume ? '続きから再開する' : '今日の課題をはじめる'}</button></div>`}
    ${Object.keys(S.tests).length ? `<div class="card"><b>📝 テスト結果</b>${Object.keys(S.tests).sort((a, b) => a - b).map(k => { const t = S.tests[k];
        return `<div class="list" style="border:0;padding:6px 0"><div><span class="sm">${+k + 1}日目・${esc(t.name)}</span><div class="bar" style="margin:4px 0 0"><i style="width:${t.pct}%;background:${t.pct >= PASS ? 'var(--ok)' : 'var(--acc)'}"></i></div></div><b>${t.pct}%</b></div>`; }).join('')}
        <div class="mut sm">合格ライン ${PASS}%</div></div>` : ''}
    <div class="row"><button class="btn ghost" id="book">📖 フレーズ帳</button><button class="btn ghost" id="pron">🔊 発音のコツ</button></div>
    <div class="row"><button class="btn ghost" id="setup">🔒 ロックの設定方法</button><button class="btn ghost" id="conf">⚙ 設定</button></div>`;
  const on = (id, f) => { const e = document.getElementById(id); if (e) e.onclick = f; };
  on('go', () => startSession(false)); on('extra', () => startSession(true));
  on('book', book); on('pron', pron); on('setup', setup); on('conf', conf); wireMission();
}
const back = t => `<div class="top"><button class="x" id="bk">‹</button><h1 style="flex:1">${t}</h1></div>`;
const wireBack = () => { document.getElementById('bk').onclick = () => { player.pause(); home(); }; };
const wirePlays = () => $app.querySelectorAll('[data-p]').forEach(b => b.onclick = () => play(b.dataset.p));

function book() {
  window.scrollTo(0, 0); let h = back('フレーズ帳');
  C.forEach((d, di) => { if (di >= S.lesson || !d.items) return;
    h += `<h2>${di + 1}日目　${esc(d.t)}</h2>` + d.items.map((_, i) => { const it = ITEMS[`${di + 1}_${i}`];
      return `<div class="list"><button data-p="${it.id}">▶</button><div><b>${esc(it.kana)}</b> <span class="mut sm">${esc(it.ro)}</span><div class="sm">${esc(it.ja)}</div></div></div>`; }).join(''); });
  if (!S.lesson) h += '<p class="mut">課題を終えると、習った表現がここに貯まっていきます。</p>';
  $app.innerHTML = h; wireBack(); wirePlays();
}
function pron() {
  window.scrollTo(0, 0);
  const ex = (...kms) => kms.map(k => { const it = ITEMS[BYKM[k]]; return `<div class="list"><button data-p="${it.id}">▶</button><div><b>${esc(it.kana)}</b> <span class="mut sm">${esc(it.ro)}</span><div class="sm">${esc(it.ja)}</div></div></div>`; }).join('');
  $app.innerHTML = back('発音のコツ') + `<p class="mut">カタカナは目安です。必ず音声をまねしてください。クメール語には声調（音の高低で意味が変わる仕組み）がないので、日本人には発音しやすい言語です。</p>
    <h2>① 息を出す音・出さない音</h2><p class="sm">k/kh, t/th, p/ph, ch/chh は別の音。h付きは息を強く吐き、h無しは息を出さず「ッタ」のように詰めて言う。</p>${ex('តា', 'ថោក', 'ចង់', 'ឈឺ')}
    <h2>② 語尾の子音は「止めるだけ」</h2><p class="sm">語尾の p・t・k は口の形を作って止め、破裂させない。「バート」ではなく「バーッ」。</p>${ex('បាទ', 'ជិត', 'យប់', 'ទឹក')}
    <h2>③ 語尾の「ニュ」と「ン(ng)」</h2><p class="sm">nh は舌の真ん中を上あごに付けて「ニュ」と止める。ng は鼻に抜く「ン」。</p>${ex('ឆ្ងាញ់', 'ស្រឡាញ់', 'ខឹង', 'ចង់')}
    <h2>④ 子音が2つ続く語頭</h2><p class="sm">「クニョム」は「ク・ニョ・ム」ではなく、kとnhをほぼ同時に一息で。間に母音を入れない。</p>${ex('ខ្ញុំ', 'ស្អាត', 'ផ្ទះ', 'ថ្ងៃនេះ')}
    <h2>⑤ 母音の長短</h2><p class="sm">長い母音と短い母音で意味が変わる。伸ばす音はしっかり伸ばす。</p>${ex('បាយ', 'បាន', 'ដប់', 'មក')}`;
  wireBack(); wirePlays();
}
function setup() {
  window.scrollTo(0, 0); const url = location.origin + location.pathname;
  $app.innerHTML = back('ロックの設定方法') + `<p class="mut">iPhoneの「ショートカット」アプリで、最初に1回だけ設定します（約10分）。アクション名はiOSのバージョンで少し違うことがあります。</p>
    <div class="card"><b>0. このアプリをホーム画面に置く</b><ol><li>Safariでこのページを開き、共有ボタン →「ホーム画面に追加」。</li><li>「Webアプリとして開く」のスイッチがあれば<b>オフ</b>にする（学習記録をSafariと共有するため）。</li></ol></div>
    <div class="card"><b>1. 解除用ショートカットを作る</b><ol><li>ショートカットアプリ →「＋」→ 名前を <code>${esc(S.set.lock)}</code> にする。</li>
      <li>下の検索欄で「ファイルを保存」を探して追加する。</li>
      <li>追加された「〜を保存」という枠の中の、薄い青色の文字（「ファイル」などと書かれた部分）をタップ → 出てきた一覧から「ショートカットの入力」を選ぶ。<div class="mut sm">意味：このアプリの解除ボタンが今日の日付をショートカットに渡すので、「渡された日付をそのままファイルに書く」という指定です。</div></li>
      <li>「保存先を尋ねる」をオフ、保存先は「Shortcuts」フォルダ、サブパスに <code>khmer-done.txt</code>、「既存のファイルを上書き」をオン。</li></ol>
      <div class="mut sm">課題を終えて「ロックを解除する」を押すと、今日の日付がこのファイルに書き込まれます。</div></div>
    <div class="card"><b>2. SNSを開いた時の門番を作る</b><ol><li>ショートカットアプリ →「オートメーション」→「＋」→「アプリ」。</li>
      <li>X・Instagram・TikTok・Threads・YouTubeを選び、「開いたとき」「すぐに実行」を選ぶ。</li>
      <li>「新規の空のオートメーション」で、次の順にアクションを追加：<ol>
        <li>「ファイルを取得」：Shortcutsフォルダの <code>khmer-done.txt</code>（「見つからない場合はエラー」はオフ）</li>
        <li>「入力からテキストを取得」</li>
        <li>「日付をフォーマット」：日付＝現在の日付、フォーマット＝カスタム <code>yyyy-MM-dd</code></li>
        <li>「if文」：テキスト「が次と等しくない」フォーマット済みの日付</li>
        <li>if文の中に「URLを開く」：<code>${esc(url)}</code></li></ol></li></ol>
      <div class="mut sm">これで、課題が終わっていない日にSNSを開くと、即座にこの学習ページへ飛ばされます。</div></div>
    <div class="card"><b>3. おすすめの追加設定</b><ol><li>オートメーション →「時刻」→ 毎朝の起きる時間 →「URLを開く」でこのページを開く（朝いちばんに課題が目に入る）。</li>
      <li>SafariでSNSのWeb版を見てしまう場合：設定 → スクリーンタイム → コンテンツとプライバシーの制限 → Webコンテンツ で該当サイトを「許可しない」に追加。</li>
      <li>本気度を上げるなら、オートメーションを消せないよう、スクリーンタイムのパスコードを友人や恋人に決めてもらう。</li></ol></div>`;
  wireBack();
}
function conf() {
  window.scrollTo(0, 0);
  $app.innerHTML = back('設定') + `<div class="card"><label class="mut sm">お手本の声</label><select id="vo"><option value="mix">男女を交互に（聞き取りに強くなる）</option><option value="f">女性のみ</option><option value="m">男性のみ</option></select>
    <label class="mut sm" style="display:block;margin-top:12px">クメール文字の表示</label><select id="km"><option value="1">表示する（眺めるだけでOK）</option><option value="0">表示しない</option></select>
    <label class="mut sm" style="display:block;margin-top:12px">解除用ショートカットの名前</label><input id="lk" value="${esc(S.set.lock)}"></div>
    <div class="card"><b>学習記録のバックアップ</b><div class="mut sm">機種変更やSafariのデータ消去に備えて、時々コピーしてメモに貼っておくと安全です。</div>
    <button class="btn" id="ex">記録をコピーする</button><textarea id="im" rows="3" placeholder="復元するときは、コピーした記録をここに貼る"></textarea><button class="btn" id="imb">貼った記録で復元する</button></div>`;
  wireBack();
  const vo = document.getElementById('vo'), km = document.getElementById('km'), lk = document.getElementById('lk');
  vo.value = S.set.voice; km.value = S.set.km ? '1' : '0';
  vo.onchange = () => { S.set.voice = vo.value; save(); }; km.onchange = () => { S.set.km = km.value === '1'; save(); };
  lk.onchange = () => { S.set.lock = lk.value.trim() || 'KhmerUnlock'; save(); };
  document.getElementById('ex').onclick = e => { const t = JSON.stringify(S); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => e.target.textContent = '✓ コピーしました', () => { document.getElementById('im').value = t; }); };
  document.getElementById('imb').onclick = () => { try { const j = JSON.parse(document.getElementById('im').value); if (typeof j.lesson !== 'number') throw 0; S = j; save(); home(); } catch (e) { alert('記録の形式が正しくありません'); } };
}
home();
