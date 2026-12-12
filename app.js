(() => {
  'use strict';

  // ---------- helpers ----------
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shuffle = (a) => {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  // ---------- words ----------
  const ALL = [];
  for (const [cat, list] of Object.entries(WORD_LISTS)) {
    list.forEach(([hanzi, py, en, pic]) => ALL.push({ hanzi, py, en, pic, cat }));
  }

  // ---------- storage ----------
  const KEY = 'panda-chinese-v1';
  const AVATARS = ['🐼', '🐰', '🦄', '🐱', '🐻', '🐯', '🐶', '🦊', '🐸', '🐥', '🐨', '🐹'];
  const DEFAULTS = { choices: 3, pinyin: true, english: false, autoSpeak: true, sfx: true, rate: 0.75 };

  function newProfile(name, avatar, settings = {}) {
    return {
      id: Math.random().toString(36).slice(2, 10),
      name, avatar, stars: 0,
      settings: { ...DEFAULTS, ...settings },
      progress: {},
      cats: [],
    };
  }
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && Array.isArray(d.profiles)) return d;
    } catch (e) { /* ignore */ }
    return {
      profiles: [
        newProfile('Big Sister', '🦄', { choices: 4 }),
        newProfile('Little Sister', '🐰', { choices: 3 }),
      ],
      current: null,
    };
  }
  let db = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* ignore */ } };
  const me = () => db.profiles.find((p) => p.id === db.current);
  const S = () => ({ ...DEFAULTS, ...(me() ? me().settings : {}) });

  // ---------- speech ----------
  let zhVoice = null;
  function loadVoices() {
    if (!('speechSynthesis' in window)) return;
    const v = speechSynthesis.getVoices();
    zhVoice =
      v.find((x) => /zh[-_]CN/i.test(x.lang)) ||
      v.find((x) => /cmn/i.test(x.lang)) ||
      v.find((x) => /^zh/i.test(x.lang)) || null;
  }
  if ('speechSynthesis' in window) {
    loadVoices();
    speechSynthesis.onvoiceschanged = loadVoices;
  }
  function speak(text) {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    if (zhVoice) u.voice = zhVoice;
    u.rate = S().rate;
    speechSynthesis.speak(u);
  }

  // ---------- sound effects ----------
  let actx = null;
  function unlockAudio() {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
    } catch (e) { /* ignore */ }
  }
  function tone(freq, start, dur, type = 'sine', vol = 0.18) {
    const t = actx.currentTime + start;
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(actx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  function sfx(kind) {
    if (!S().sfx || !actx) return;
    if (kind === 'good') { tone(660, 0, 0.15); tone(990, 0.1, 0.25); }
    else if (kind === 'bad') { tone(240, 0, 0.3, 'triangle', 0.2); }
    else if (kind === 'flip') { tone(520, 0, 0.08, 'sine', 0.1); }
    else if (kind === 'win') { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.12, 0.3)); }
  }

  function confetti(n = 26) {
    const bits = ['🎉', '⭐', '🌸', '✨', '💖', '🎈', '🌟'];
    for (let i = 0; i < n; i++) {
      const c = el('div', 'confetti', pick(bits));
      c.style.left = Math.random() * 100 + 'vw';
      c.style.fontSize = 18 + Math.random() * 22 + 'px';
      c.style.animationDuration = 1.4 + Math.random() * 1.4 + 's';
      c.style.animationDelay = Math.random() * 0.3 + 's';
      document.body.append(c);
      setTimeout(() => c.remove(), 3300);
    }
  }

  // ---------- progress & word picking ----------
  function prog(w) { return me().progress[w.hanzi] || { c: 0, w: 0 }; }
  function record(w, correct) {
    const p = me().progress[w.hanzi] || (me().progress[w.hanzi] = { c: 0, w: 0 });
    if (correct) p.c++; else p.w++;
    save();
  }
  function addStars(n) {
    me().stars += n;
    save();
    updateStars(true);
  }
  // Words a child struggles with or hasn't seen come up more often.
  function weight(w) {
    const p = me().progress[w.hanzi];
    if (!p) return 3;
    return Math.max(0.4, 2.2 + p.w * 1.2 - p.c * 0.45);
  }
  function pickWeighted(pool, n) {
    const arr = pool.slice();
    const out = [];
    while (out.length < n && arr.length) {
      const total = arr.reduce((a, w) => a + weight(w), 0);
      let r = Math.random() * total;
      let i = 0;
      for (; i < arr.length - 1; i++) { r -= weight(arr[i]); if (r <= 0) break; }
      out.push(arr.splice(i, 1)[0]);
    }
    return out;
  }
  function currentPool() {
    const cats = me().cats || [];
    const pool = cats.length ? ALL.filter((w) => cats.includes(w.cat)) : ALL;
    return pool.length ? pool : ALL;
  }
  function distractors(q, k, pool) {
    const usedPics = new Set([q.pic]);
    const usedHanzi = new Set([q.hanzi]);
    const out = [];
    const tryFrom = (list) => {
      for (const w of shuffle(list)) {
        if (out.length >= k) return;
        if (usedPics.has(w.pic) || usedHanzi.has(w.hanzi)) continue;
        usedPics.add(w.pic); usedHanzi.add(w.hanzi);
        out.push(w);
      }
    };
    tryFrom(pool);
    if (out.length < k) tryFrom(ALL);
    return out;
  }

  // ---------- screen plumbing ----------
  const screenEl = $('#screen');
  let backTarget = null;
  let cleanup = null;

  function go(render) {
    if (cleanup) { cleanup(); cleanup = null; }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    screenEl.innerHTML = '';
    window.scrollTo(0, 0);
    render();
  }
  function setHeader({ back = null, title = '', stars = true }) {
    backTarget = back;
    $('#backBtn').classList.toggle('hidden', !back);
    $('#title').innerHTML = title;
    $('#starBadge').classList.toggle('hidden', !stars || !me());
    updateStars();
  }
  function updateStars(popIt) {
    if (!me()) return;
    const b = $('#starBadge');
    b.textContent = '⭐ ' + me().stars;
    if (popIt) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
  }
  $('#backBtn').onclick = () => { if (backTarget) go(backTarget); };

  // ================= HOME (choose player) =================
  function renderHome() {
    setHeader({ title: '🐼 Panda Chinese', stars: false });
    screenEl.append(el('h1', 'big-title', 'Who is playing?<div class="zh">谁来玩？</div>'));
    const grid = el('div', 'profiles');
    db.profiles.forEach((p) => {
      const b = el('button', 'profile-btn',
        `<div class="avatar">${p.avatar}</div><div class="pname">${esc(p.name)}</div><div class="pstars">⭐ ${p.stars}</div>`);
      b.onclick = () => { db.current = p.id; save(); unlockAudio(); go(renderMenu); };
      grid.append(b);
    });
    const add = el('button', 'profile-btn add', '<div class="avatar">➕</div><div class="pname">Add player</div>');
    add.onclick = () => {
      const name = (prompt('Player name?') || '').trim();
      if (!name) return;
      db.profiles.push(newProfile(name.slice(0, 20), AVATARS[db.profiles.length % AVATARS.length]));
      save();
      go(renderHome);
    };
    grid.append(add);
    screenEl.append(grid);
  }

  // ================= MENU =================
  function renderMenu() {
    const p = me();
    setHeader({ back: renderHome, title: `${p.avatar} ${esc(p.name)}` });

    screenEl.append(el('h2', 'section', 'Pick words 选词'));
    const chips = el('div', 'chips');
    const drawChips = () => {
      chips.innerHTML = '';
      const all = el('button', 'chip' + (!p.cats.length ? ' on' : ''), '🌈 All <span class="zh">全部</span>');
      all.onclick = () => { p.cats = []; save(); drawChips(); };
      chips.append(all);
      CATEGORIES.forEach((c) => {
        const on = p.cats.includes(c.id);
        const b = el('button', 'chip' + (on ? ' on' : ''), `${c.icon} ${c.name} <span class="zh">${c.zh}</span>`);
        b.onclick = () => {
          p.cats = on ? p.cats.filter((x) => x !== c.id) : [...p.cats, c.id];
          if (p.cats.length === CATEGORIES.length) p.cats = [];
          save(); drawChips();
        };
        chips.append(b);
      });
    };
    drawChips();
    screenEl.append(chips);

    screenEl.append(el('h2', 'section', 'Play 玩'));
    const modes = el('div', 'modes');
    const M = [
      ['m-learn', '📖', 'Learn', '学一学', () => startLearn()],
      ['m-pic', '🖼️', 'Find the Picture', '找图片', () => startQuiz('pic')],
      ['m-word', '🔤', 'Find the Word', '找汉字', () => startQuiz('word')],
      ['m-listen', '👂', 'Listen & Find', '听一听', () => startQuiz('listen')],
      ['m-memory', '🧠', 'Memory Match', '翻翻乐', () => startMemory()],
      ['m-book', '📒', 'Sticker Book', '我的贴纸', () => go(renderBook)],
    ];
    M.forEach(([cls, icon, t, zh, fn]) => {
      const b = el('button', 'mode-btn ' + cls,
        `<div class="mi">${icon}</div><div class="mt">${t}</div><div class="ms zh">${zh}</div>`);
      b.onclick = () => { unlockAudio(); fn(); };
      modes.append(b);
    });
    screenEl.append(modes);

    const parent = el('button', 'parent-link', '⚙️ Grown-up settings');
    parent.onclick = () => go(renderSettings);
    screenEl.append(parent);
  }

  // ================= LEARN (flash cards) =================
  let learn = null;
  function startLearn() {
    learn = { list: currentPool(), i: 0 };
    go(renderLearn);
  }
  function renderLearn() {
    setHeader({ back: renderMenu, title: '📖 Learn 学一学' });
    const card = el('div', 'flash');
    const nav = el('div', 'learn-nav');
    const prev = el('button', 'big-btn alt', '⬅️');
    const next = el('button', 'big-btn', '➡️');
    const count = el('div', 'count');
    nav.append(prev, count, next);
    screenEl.append(card, nav);
    screenEl.append(el('p', 'note', 'Tap the card to hear it again. Swipe or use the arrows.'));

    const draw = () => {
      const w = learn.list[learn.i];
      const st = S();
      card.classList.remove('anim'); void card.offsetWidth; card.classList.add('anim');
      card.innerHTML =
        `<button class="speak-btn" aria-label="Say it">🔊</button>
         <div class="f-pic">${w.pic}</div>
         <div class="f-hanzi">${w.hanzi}</div>
         <div class="f-py">${st.pinyin ? w.py : ''}</div>
         <div class="f-en">${w.en}</div>`;
      count.textContent = `${learn.i + 1} / ${learn.list.length}`;
      speak(w.hanzi);
      // looking at a card counts as "seen" in the sticker book, but not mastered
      if (!me().progress[w.hanzi]) { me().progress[w.hanzi] = { c: 0, w: 0, seen: 1 }; save(); }
    };
    const move = (d) => { learn.i = (learn.i + d + learn.list.length) % learn.list.length; draw(); };
    prev.onclick = () => move(-1);
    next.onclick = () => move(1);
    card.onclick = () => speak(learn.list[learn.i].hanzi);

    let sx = null;
    card.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
    card.addEventListener('touchend', (e) => {
      if (sx == null) return;
      const dx = e.changedTouches[0].clientX - sx;
      sx = null;
      if (Math.abs(dx) > 50) move(dx < 0 ? 1 : -1);
    });
    draw();
  }

  // ================= QUIZ =================
  let quiz = null;
  function startQuiz(mode) {
    const pool = currentPool();
    quiz = { mode, pool, qs: pickWeighted(pool, Math.min(10, pool.length)), i: 0, score: 0 };
    go(renderQuestion);
  }
  function renderQuestion() {
    const q = quiz.qs[quiz.i];
    const st = S();
    const titles = { pic: '🖼️ Find the Picture', word: '🔤 Find the Word', listen: '👂 Listen & Find' };
    setHeader({ back: renderMenu, title: titles[quiz.mode] });

    const bar = el('div', 'progress', `<div style="width:${(quiz.i / quiz.qs.length) * 100}%"></div>`);
    screenEl.append(bar);

    const prompt = el('div', 'prompt');
    if (quiz.mode === 'pic') {
      prompt.innerHTML =
        `<div class="ask">Which picture is… <span class="zh">哪个是…</span></div>
         <div class="p-hanzi">${q.hanzi}</div>
         ${st.pinyin ? `<div class="p-py">${q.py}</div>` : ''}
         <button class="speak-btn" aria-label="Say it">🔊</button>`;
    } else if (quiz.mode === 'word') {
      prompt.innerHTML =
        `<div class="ask">Find the word for… <span class="zh">找汉字</span></div>
         <div class="p-pic">${q.pic}</div>
         ${st.english ? `<div class="p-en">${q.en}</div>` : ''}
         <button class="speak-btn" aria-label="Say it">🔊</button>`;
    } else {
      prompt.innerHTML =
        `<div class="ask">Listen! Which word? <span class="zh">听一听</span></div>
         <button class="speak-huge" aria-label="Say it">🔊</button>`;
    }
    prompt.querySelectorAll('button').forEach((b) => (b.onclick = () => speak(q.hanzi)));
    screenEl.append(prompt);

    const options = shuffle([q, ...distractors(q, st.choices - 1, quiz.pool)]);
    const grid = el('div', 'choices n' + options.length);
    let missed = false;
    let done = false;
    options.forEach((w) => {
      const showPic = quiz.mode === 'pic';
      const b = el('button', 'choice', showPic
        ? `<div class="c-pic">${w.pic}</div>`
        : `<div class="c-hanzi">${w.hanzi}</div>${st.pinyin && quiz.mode !== 'listen' ? `<div class="c-py">${w.py}</div>` : ''}`);
      b.onclick = () => {
        if (done) return;
        if (w === q) {
          done = true;
          b.classList.add('right');
          sfx('good');
          speak(q.hanzi);
          if (!missed) { quiz.score++; record(q, true); confetti(14); }
          setTimeout(() => {
            quiz.i++;
            if (quiz.i < quiz.qs.length) go(renderQuestion);
            else finish(quiz.score, quiz.qs.length, () => startQuiz(quiz.mode));
          }, 1500);
        } else {
          b.classList.add('wrong');
          sfx('bad');
          if (!missed) { missed = true; record(q, false); }
        }
      };
      grid.append(b);
    });
    screenEl.append(grid);

    if (st.autoSpeak || quiz.mode === 'listen') {
      const t = setTimeout(() => speak(q.hanzi), 350);
      cleanup = () => clearTimeout(t);
    }
  }

  // ================= MEMORY =================
  function startMemory() {
    const pairs = { 3: 4, 4: 6, 6: 8 }[S().choices] || 6;
    const words = pickWeighted(currentPool(), pairs);
    const cards = shuffle(words.flatMap((w) => [{ w, type: 'pic' }, { w, type: 'hanzi' }]));
    let first = null, lock = false, matched = 0, tries = 0;

    go(() => {
      setHeader({ back: renderMenu, title: '🧠 Memory Match' });
      screenEl.append(el('p', 'note', 'Match each picture with its Chinese word! 找朋友'));
      const grid = el('div', 'memory c' + cards.length);
      cards.forEach((c) => {
        const b = el('button', 'mcard',
          `<div class="inner"><div class="face back">🐼</div><div class="face front">${
            c.type === 'pic' ? `<span class="c-pic">${c.w.pic}</span>` : `<span class="c-hanzi">${c.w.hanzi}</span>`
          }</div></div>`);
        c.btn = b;
        b.onclick = () => {
          if (lock || b.classList.contains('flipped')) return;
          b.classList.add('flipped');
          sfx('flip');
          if (c.type === 'hanzi') speak(c.w.hanzi);
          if (!first) { first = c; return; }
          tries++;
          const a = first;
          first = null;
          if (a.w === c.w) {
            a.btn.classList.add('matched');
            c.btn.classList.add('matched');
            matched++;
            setTimeout(() => { sfx('good'); speak(c.w.hanzi); }, 250);
            record(c.w, true);
            if (matched === words.length) {
              setTimeout(() => finish(words.length, words.length, startMemory, `${tries} tries`), 1300);
            }
          } else {
            lock = true;
            setTimeout(() => {
              a.btn.classList.remove('flipped');
              c.btn.classList.remove('flipped');
              lock = false;
            }, 1100);
          }
        };
        grid.append(b);
      });
      screenEl.append(grid);
    });
  }

  // ================= END =================
  function finish(score, total, again, extra) {
    addStars(score);
    const ratio = total ? score / total : 0;
    const [big, msg, zh] =
      ratio === 1 ? ['🏆', 'Perfect!', '太棒了！'] :
      ratio >= 0.7 ? ['🌟', 'Great job!', '真棒！'] :
      ratio >= 0.4 ? ['😊', 'Good try!', '很好！'] :
      ['💪', 'Keep going!', '加油！'];
    go(() => {
      setHeader({ back: renderMenu, title: 'Well done!' });
      const box = el('div', 'end');
      box.innerHTML =
        `<div class="e-big">${big}</div>
         <div class="e-msg">${msg} <span class="zh">${zh}</span></div>
         <div class="e-sub">${score} / ${total}${extra ? ' · ' + extra : ''}</div>
         <div class="e-stars">${'⭐'.repeat(score) || '🌱'}</div>`;
      const row = el('div', 'btn-row');
      const a = el('button', 'big-btn green', '🔁 Again');
      const m = el('button', 'big-btn alt', '🏠 Menu');
      a.onclick = again;
      m.onclick = () => go(renderMenu);
      row.append(a, m);
      box.append(row);
      screenEl.append(box);
      sfx('win');
      confetti(ratio >= 0.7 ? 40 : 18);
      speak(zh.replace('！', ''));
    });
  }

  // ================= STICKER BOOK =================
  function renderBook() {
    setHeader({ back: renderMenu, title: '📒 Sticker Book' });
    const mastered = ALL.filter((w) => prog(w).c >= 3).length;
    screenEl.append(el('div', 'book-count', `⭐ ${mastered} / ${ALL.length} stickers collected`));
    screenEl.append(el('p', 'note', 'Answer a word right 3 times to win its sticker! Tap a sticker to hear it.'));
    CATEGORIES.forEach((c) => {
      const words = ALL.filter((w) => w.cat === c.id);
      if (!words.length) return;
      screenEl.append(el('h2', 'section', `${c.icon} ${c.name} <span class="zh">${c.zh}</span>`));
      const grid = el('div', 'stickers');
      words.forEach((w) => {
        const p = me().progress[w.hanzi];
        const state = !p ? 'unseen' : p.c >= 3 ? 'mastered' : 'seen';
        const s = el('button', 'sticker ' + state,
          `<div class="s-pic">${w.pic}</div><div class="s-hanzi">${w.hanzi}</div><div class="s-py">${w.py}</div>`);
        s.onclick = () => speak(w.hanzi);
        grid.append(s);
      });
      screenEl.append(grid);
    });
  }

  // ================= SETTINGS =================
  function renderSettings() {
    const p = me();
    setHeader({ back: renderMenu, title: '⚙️ Settings' });

    if (!('speechSynthesis' in window)) {
      screenEl.append(el('div', 'warn', '⚠️ This browser cannot speak. Try Chrome or Safari.'));
    } else if (!zhVoice) {
      screenEl.append(el('div', 'warn',
        '⚠️ No Chinese voice found yet. On Android: Settings → Text-to-speech → install Chinese (Mandarin). ' +
        'On iPhone/iPad: Settings → Accessibility → Spoken Content → Voices → Chinese.'));
    }

    const panel = el('div', 'panel');
    const row = (label, control) => {
      const r = el('div', 'row');
      r.append(el('div', '', label), control);
      panel.append(r);
    };
    const seg = (values, cur, onPick) => {
      const s = el('div', 'seg');
      values.forEach(([v, label]) => {
        const b = el('button', v === cur ? 'on' : '', label);
        b.onclick = () => { onPick(v); go(renderSettings); };
        s.append(b);
      });
      return s;
    };
    const toggle = (key) => {
      const t = el('button', 'toggle' + (p.settings[key] ? ' on' : ''));
      t.onclick = () => { p.settings[key] = !p.settings[key]; save(); t.classList.toggle('on', p.settings[key]); };
      return t;
    };

    const name = el('input');
    name.type = 'text';
    name.value = p.name;
    name.maxLength = 20;
    name.onchange = () => { p.name = name.value.trim() || p.name; save(); };
    row('Name', name);

    const av = el('div', 'avatars');
    AVATARS.forEach((a) => {
      const b = el('button', a === p.avatar ? 'on' : '', a);
      b.onclick = () => { p.avatar = a; save(); go(renderSettings); };
      av.append(b);
    });
    row('Avatar', av);

    const st = S();
    row('Choices per question<small>Fewer = easier. Also sets Memory size.</small>',
      seg([[3, '3'], [4, '4'], [6, '6']], st.choices, (v) => { p.settings.choices = v; save(); }));
    row('Speaking speed', seg([[0.6, '🐢 Slow'], [0.75, 'Normal'], [0.95, '🐇 Fast']], st.rate,
      (v) => { p.settings.rate = v; save(); }));
    row('Show pinyin<small>Turn off when she can read the characters alone.</small>', toggle('pinyin'));
    row('Show English hint<small>In “Find the Word”.</small>', toggle('english'));
    row('Say the word automatically', toggle('autoSpeak'));
    row('Sound effects', toggle('sfx'));
    screenEl.append(panel);

    const tools = el('div', 'btn-row');
    tools.style.marginTop = '20px';
    const test = el('button', 'big-btn', '🔊 Test voice');
    test.onclick = () => speak('你好！我们一起学中文吧！');
    const reset = el('button', 'big-btn alt', '🔄 Reset progress');
    reset.onclick = () => {
      if (confirm(`Reset all stars and stickers for ${p.name}?`)) { p.progress = {}; p.stars = 0; save(); go(renderSettings); }
    };
    const del = el('button', 'big-btn red', '🗑️ Remove player');
    del.onclick = () => {
      if (db.profiles.length <= 1) { alert('You need at least one player.'); return; }
      if (confirm(`Remove ${p.name}?`)) {
        db.profiles = db.profiles.filter((x) => x.id !== p.id);
        db.current = null; save(); go(renderHome);
      }
    };
    tools.append(test, reset, del);
    screenEl.append(tools);
    screenEl.append(el('p', 'note', 'Progress is saved on this device only. Each player has their own settings.'));
  }

  // ---------- passcode lock ----------
  // Simple lock to keep casual visitors out. Not real security: the code is visible in this file.
  const PASSCODE = '123456';
  const UNLOCK_KEY = 'panda-chinese-unlocked';

  function isUnlocked() {
    try { return localStorage.getItem(UNLOCK_KEY) === PASSCODE; } catch (e) { return false; }
  }
  function showLock() {
    setHeader({ title: '🐼 Panda Chinese', stars: false });
    const box = el('div', 'lock');
    box.innerHTML = '<div class="lock-icon">🔒</div><div class="lock-title">Enter code</div>';
    const dots = el('div', 'lock-dots');
    const pad = el('div', 'lock-pad');
    box.append(dots, pad);
    screenEl.append(box);

    let entry = '';
    const draw = () => {
      dots.innerHTML = '';
      for (let i = 0; i < PASSCODE.length; i++) dots.append(el('span', i < entry.length ? 'on' : ''));
    };
    const press = (k) => {
      if (k === '⌫') entry = entry.slice(0, -1);
      else if (entry.length < PASSCODE.length) entry += k;
      draw();
      if (entry.length === PASSCODE.length) {
        if (entry === PASSCODE) {
          try { localStorage.setItem(UNLOCK_KEY, PASSCODE); } catch (e) { /* ignore */ }
          setTimeout(() => go(renderHome), 150);
        } else {
          dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake');
          setTimeout(() => { entry = ''; draw(); }, 400);
        }
      }
    };
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].forEach((k) => {
      const b = el('button', 'lock-key' + (k ? '' : ' blank'), k);
      if (k) b.onclick = () => press(k);
      pad.append(b);
    });
    draw();
  }

  go(isUnlocked() ? renderHome : showLock);

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
