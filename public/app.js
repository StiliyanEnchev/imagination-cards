const $ = (s) => document.querySelector(s);
const app = $('#app');
const AVATARS = ['🦊', '🐸', '🐼', '🦉', '🐙', '🦄', '🐧', '🐻', '🐵', '🐱', '🐲', '🦖'];
let token = localStorage.getItem('imc_token');
let me = null, socket = null, state = null, tickTimer = null;
let selectedAvatar = AVATARS[0];
let pendingRoom = (new URLSearchParams(location.search).get('room') || '').toUpperCase();

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600);
}
async function api(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Something went wrong.');
  return d;
}
const err = (res) => { if (res && res.error) toast(res.error); };
const sentence = (prompt, fill) => {
  const [a, ...rest] = prompt.split('___');
  return esc(a) + (fill == null ? '<span class="blank">_____</span>' : '<span class="fill">' + esc(fill) + '</span>') + esc(rest.join('___'));
};

// ---------- Boot / auth ----------
function connect() {
  socket = io({ auth: { token } });
  socket.on('connect', () => {
    if (pendingRoom) {
      socket.emit('room:join', { code: pendingRoom }, err);
      pendingRoom = ''; history.replaceState(null, '', '/');
    }
  });
  socket.on('state', (s) => { state = s; render(); });
  socket.on('connect_error', () => logout());
  render();
}
function logout() {
  localStorage.removeItem('imc_token'); token = null; me = null; state = null;
  if (socket) socket.disconnect();
  render();
}
async function auth(kind) {
  const name = ($('#name').value || '').trim();
  try {
    const details = kind === 'register' ? { name, avatar: selectedAvatar } : { name };
    me = await api('/api/' + kind, details);
    selectedAvatar = me.avatar || AVATARS[0];
    token = me.token; localStorage.setItem('imc_token', token);
    connect();
  } catch (e) { toast(e.message); }
}
if (token) api('/api/me', { token }).then((u) => { me = u; selectedAvatar = u.avatar || AVATARS[0]; connect(); }).catch(() => { token = null; render(); });
else render();

// ---------- Views ----------
function authHtml() {
  const choices = AVATARS.map((avatar) => `<button type="button" class="avatar-choice ${avatar === selectedAvatar ? 'selected' : ''}" data-act="avatar" data-avatar="${avatar}" aria-label="Choose avatar">${avatar}</button>`).join('');
  return `<div class="card center"><h1>Imagination Cards</h1>
  <p>The party game where you are the deck. Pick a name to start.</p>
  <input id="name" maxlength="16" placeholder="Your name" autocomplete="off">
  <fieldset class="avatar-picker"><legend>Choose your avatar</legend><div class="avatar-choices">${choices}</div></fieldset>
  <div class="row"><button data-act="register">Register</button><button class="ghost" data-act="login">Log in</button></div>
  ${pendingRoom ? `<p>You were invited to room <span class="code">${esc(pendingRoom)}</span>. Register or log in to join.</p>` : ''}</div>`;
}
function homeHtml() {
  return `<div class="card center"><h1>Hi, <span class="profile-avatar" aria-hidden="true">${esc(me.avatar || AVATARS[0])}</span> ${esc(me.name)}</h1>
  <p>${me.wins} wins in ${me.games} games</p>
  <button data-act="create" style="width:100%">Create a room</button>
  <p>or join with a code</p>
  <input id="code" maxlength="5" placeholder="ROOM CODE" style="text-transform:uppercase;text-align:center">
  <div class="row"><button class="ghost" data-act="join">Join room</button><button class="ghost" data-act="logout">Log out</button></div></div>`;
}
function roomHtml(s) {
  const isHost = s.hostId === s.you, isWriter = s.writerId === s.you;
  const writer = s.players.find((p) => p.id === s.writerId);
  const wn = writer ? `${esc(writer.avatar || AVATARS[0])} ${esc(writer.name)}` : '';
  const timer = s.msLeft ? `<div class="timer" data-end="${Date.now() + s.msLeft}"></div>` : '';
  const banner = s.message ? `<div class="banner">${esc(s.message)}</div>` : '';
  const conn = s.players.filter((p) => p.connected);
  let main = '';
  if (s.phase === 'lobby') {
    const link = location.origin + '/?room=' + s.code;
    main = `${banner}<h2>Waiting room</h2><p class="mute">Send this link to your friends. You need at least ${s.minPlayers} players.</p>
    <div class="invite"><input readonly id="link" value="${esc(link)}"><button data-act="copy">Copy</button></div>
    ${isHost ? `<div class="row"><select data-act="target"><option value="5" ${s.target === 5 ? 'selected' : ''}>First to 5 points</option><option value="10" ${s.target === 10 ? 'selected' : ''}>First to 10 points</option><option value="15" ${s.target === 15 ? 'selected' : ''}>First to 15 points</option></select>
    <button data-act="start" ${conn.length < s.minPlayers ? 'disabled' : ''}>Start game</button></div>`
      : '<p class="mute">Waiting for the host to start the game…</p>'}`;
  } else if (s.phase === 'writing') {
    main = `${timer}${banner}<h2>Round ${s.round}</h2>` + (isWriter
      ? `<p>You write the sentence. Leave one blank for the others to fill.</p>
      <textarea id="inp" maxlength="200" placeholder="My secret talent is ___"></textarea>
      <div class="row"><button class="ghost" data-act="blank">Insert blank</button><button data-act="sendPrompt">Send sentence</button></div>`
      : `<p class="sentence">${wn} is writing a sentence…</p>`);
  } else if (s.phase === 'answering') {
    const need = conn.filter((p) => p.id !== s.writerId), done = need.filter((p) => p.answered).length;
    main = `${timer}<h2>Fill the blank</h2><p class="sentence">${sentence(s.prompt)}</p>` + (isWriter
      ? `<p class="mute">You are the judge this round. Answers in: ${done}/${need.length}</p>`
      : s.myAnswer
        ? `<textarea id="inp" maxlength="60" style="min-height:64px" readonly>${esc(s.myAnswer)}</textarea>
           <div class="row"><button class="ghost" disabled>Sent</button></div>
           <p class="mute">Answers in: ${done}/${need.length}</p>`
        : `<textarea id="inp" maxlength="60" style="min-height:64px" placeholder="Your answer"></textarea>
           <div class="row"><button data-act="sendAnswer">Send answer</button></div>
           <p class="mute">Answers in: ${done}/${need.length}</p>`);
  } else if (s.phase === 'judging') {
    main = `${timer}<h2>${isWriter ? 'Pick the winner' : wn + ' is choosing…'}</h2><p class="sentence">${sentence(s.prompt)}</p>` +
      s.options.map((o) => `<button class="opt" data-act="pick" data-id="${o.id}" ${isWriter ? '' : 'disabled'}>${esc(o.text)}</button>`).join('');
  } else if (s.phase === 'reveal') {
    const w = s.reveal.options.find((o) => o.id === s.reveal.optionId);
    main = `<h2>${esc(w.avatar || AVATARS[0])} ${esc(w.name)} wins the round</h2><p class="sentence">${sentence(s.prompt, w.text)}</p>` +
      s.reveal.options.map((o) => `<div class="opt ${o.id === w.id ? 'win' : ''}">${esc(o.text)}<small>${esc(o.avatar || AVATARS[0])} ${esc(o.name)}</small></div>`).join('') +
      (s.reveal.gameOver ? '<p class="big">That is the game!</p>' : '<p class="mute">Next round starting…</p>');
  } else if (s.phase === 'ended') {
    main = `<h2>Game over</h2><p class="big">${esc(s.champion ? `${s.champion.avatar || AVATARS[0]} ${s.champion.name}` : '')} wins!</p>` +
      (isHost ? '<div class="row"><button data-act="again">Play again</button></div>' : '<p class="mute">Waiting for the host to start a new game…</p>');
  }
  const board = [...s.players].sort((a, b) => b.score - a.score).map((p) =>
    `<li class="${p.connected ? '' : 'off'}"><span class="player-name"><span class="player-avatar" aria-hidden="true">${esc(p.avatar || AVATARS[0])}</span><span>${esc(p.name)}${p.id === s.hostId ? '<small class="tag"> Host</small>' : ''}</span></span><strong>${p.score}</strong></li>`).join('');
  return `<header class="top"><div><span class="code">${s.code}</span> <span class="meta">${s.phase === 'lobby' ? '' : 'Round ' + s.round + ', first to ' + s.target}</span></div>
  <button class="ghost" data-act="leave">Leave room</button></header>
  <div class="grid"><section class="card">${main}</section><aside class="card"><h3>Players</h3><ul class="players">${board}</ul></aside></div>`;
}

function render() {
  clearInterval(tickTimer);
  const keep = $('#inp'), key = state ? state.phase + state.round : '';
  const saved = keep && app.dataset.key === key ? { v: keep.value, f: document.activeElement === keep } : null;
  app.innerHTML = !me ? authHtml() : state ? roomHtml(state) : homeHtml();
  app.dataset.key = key;
  const inp = $('#inp');
  if (inp && state && state.myAnswer && state.phase === 'answering') inp.value = state.myAnswer;
  tick(); tickTimer = setInterval(tick, 250);
}
function tick() {
  document.querySelectorAll('.timer').forEach((el) => {
    el.textContent = Math.max(0, Math.ceil((Number(el.dataset.end) - Date.now()) / 1000)) + 's';
  });
}

// ---------- Actions ----------
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.tagName === 'SELECT') return;
  const a = b.dataset.act, inp = $('#inp');
  if (a === 'avatar') {
    if (!AVATARS.includes(b.dataset.avatar)) return;
    selectedAvatar = b.dataset.avatar;
    document.querySelectorAll('.avatar-choice').forEach((choice) => {
      const selected = choice.dataset.avatar === selectedAvatar;
      choice.classList.toggle('selected', selected);
      choice.setAttribute('aria-pressed', String(selected));
    });
  }
  else if (a === 'register' || a === 'login') auth(a);
  else if (a === 'logout') logout();
  else if (a === 'create') socket.emit('room:create', null, err);
  else if (a === 'join') socket.emit('room:join', { code: $('#code').value }, err);
  else if (a === 'leave') socket.emit('room:leave');
  else if (a === 'start') socket.emit('game:start', null, err);
  else if (a === 'again') socket.emit('game:again');
  else if (a === 'copy') { $('#link').select(); navigator.clipboard && navigator.clipboard.writeText($('#link').value); toast('Invite link copied'); }
  else if (a === 'blank') {
    if (inp.value.includes('___')) return toast('One blank is enough.');
    const i = inp.selectionStart ?? inp.value.length;
    inp.value = inp.value.slice(0, i) + '___' + inp.value.slice(inp.selectionEnd ?? i); inp.focus();
  }
  else if (a === 'sendPrompt') socket.emit('prompt:submit', { text: inp.value }, err);
  else if (a === 'sendAnswer') {
    if (state && state.myAnswer) return;
    socket.emit('answer:submit', { text: inp.value }, (r) => {
      if (r && r.error) return err(r);
      if (r && r.ok) toast('Answer sent');
    });
  }
  else if (a === 'pick') socket.emit('judge:pick', { id: Number(b.dataset.id) });
});
app.addEventListener('change', (e) => { if (e.target.dataset.act === 'target') socket.emit('room:target', Number(e.target.value)); });
app.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.shiftKey) return;
  if (e.target.id === 'name') auth('login');
  else if (e.target.id === 'code') $('[data-act=join]').click();
  else if (e.target.id === 'inp') { e.preventDefault(); const b = $('[data-act=sendAnswer],[data-act=sendPrompt]'); if (b) b.click(); }
});
