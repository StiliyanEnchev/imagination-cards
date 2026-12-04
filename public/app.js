const $ = (s) => document.querySelector(s);
const app = $('#app');
const AVATARS = ['🦊', '🐸', '🐼', '🦉', '🐙', '🦄', '🐧', '🐻', '🐵', '🐱', '🐲', '🦖'];
let token = localStorage.getItem('imc_token');
let me = null, socket = null, state = null, tickTimer = null;
let pendingRoom = (new URLSearchParams(location.search).get('room') || '').trim();

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }
async function api(path, body) { const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Something went wrong.'); return d; }
const err = (res) => { if (res && res.error) toast(res.error); else if (res instanceof Error) toast(res.message); };
const sentence = (prompt, fill) => { const [a, ...rest] = prompt.split('___'); return esc(a) + (fill == null ? '<span class="blank">_____</span>' : '<span class="fill">' + esc(fill) + '</span>') + esc(rest.join('___')); };

function openRules() { const dialog = $('#rules-dialog'); if (dialog && !dialog.open) dialog.showModal(); }
function closeRules() { const dialog = $('#rules-dialog'); if (dialog && dialog.open) dialog.close(); }
function howToPlay() {
  return `<details class="how-to-play"><summary>How to play</summary><ol>
    <li><span aria-hidden="true">✍️</span> <strong>Write a prompt:</strong> The Prompt Writer writes a sentence with one blank.</li>
    <li><span aria-hidden="true">🤫</span> <strong>Fill the blank:</strong> Everyone else fills the blank anonymously.</li>
    <li><span aria-hidden="true">😂</span> <strong>Pick the funniest:</strong> The Prompt Writer picks the funniest answer to earn 1 point.</li>
    <li><span aria-hidden="true">🏁</span> <strong>Keep playing:</strong> The role rotates. First to 5, 10 or 15 points wins.</li>
    <li><span aria-hidden="true">😎</span> <strong>Enjoy!</strong> Have fun with your friends!</li>
  </ol></details>`;
}

function connect() {
  socket = io({ auth: { token } });
  socket.on('connect', () => {
    if (pendingRoom) {
      socket.emit('room:join', { code: pendingRoom, name: pendingRoom }, err);
      pendingRoom = '';
      history.replaceState(null, '', '/');
    }
  });
  socket.on('state', (s) => { state = s; render(); });
  socket.on('connect_error', () => logout());
  render();
}

function logout() {
  localStorage.removeItem('imc_token');
  token = null;
  me = null;
  state = null;
  if (socket) socket.disconnect();
  render();
}

async function auth(kind) {
  const name = ($('#name').value || '').trim();
  try {
    me = await api('/api/' + kind, { name });
    token = me.token;
    localStorage.setItem('imc_token', token);
    connect();
  } catch (e) {
    toast(e.message);
  }
}

if (token) {
  api('/api/me', { token }).then((u) => { me = u; connect(); }).catch(() => { token = null; render(); });
} else {
  render();
}

function authHtml() {
  return `<div class="card center"><h1>Imagination Cards</h1><p>The party game where you are the deck. Pick a name to start.</p>${howToPlay()}<input id="name" maxlength="16" placeholder="Your name" autocomplete="off"><div class="row"><button data-act="register">Register</button><button class="ghost" data-act="login">Login</button></div>${pendingRoom ? `<p>You were invited to room <span class="code">${esc(pendingRoom)}</span>. Register or log in to join.</p>` : ''}</div>`;
}

function homeHtml() {
  return `<div class="card center"><h1>Hi, <span class="profile-avatar" aria-hidden="true">${esc(me.avatar || AVATARS[0])}</span> ${esc(me.name)}</h1><p>${me.wins} wins in ${me.games} games</p>${howToPlay()}<button data-act="create" style="width:100%">Create a room</button><p>or join with a code or room name</p><input id="code" maxlength="24" placeholder="ROOM NAME OR CODE" style="text-transform:uppercase;text-align:center"><div class="row"><button class="ghost" data-act="join">Join room</button><button class="ghost" data-act="logout">Log out</button></div></div>`;
}

function roomAvatarPicker(s) {
  if (!s || s.phase !== 'lobby') return '';
  const mePlayer = s.players.find((p) => p.id === s.you);
  const used = new Set(s.usedAvatars || []);
  const choices = AVATARS.map((avatar) => {
    const selected = mePlayer && mePlayer.avatar === avatar;
    const unavailable = used.has(avatar) && !selected;
    return `<button type="button" class="avatar-choice ${selected ? 'selected' : ''}" data-act="room-avatar" data-avatar="${avatar}" aria-label="${unavailable ? 'Avatar unavailable: ' : 'Choose avatar '}${avatar}" aria-pressed="${selected}" ${unavailable ? 'disabled' : ''}>${avatar}</button>`;
  }).join('');
  return `<fieldset class="avatar-picker room-avatar-picker"><legend>Choose your room avatar</legend><div class="avatar-choices">${choices}</div></fieldset>`;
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
    const link = location.origin + '/?room=' + encodeURIComponent(s.name);
    main = `${banner}<h2>Waiting room</h2><p class="mute">Send this link to your friends. You need at least ${s.minPlayers} players.</p>${roomAvatarPicker(s)}<div class="invite"><input readonly id="link" value="${esc(link)}"><button data-act="copy">Copy</button></div>${isHost ? `<div class="row"><select data-act="target"><option value="5" ${s.target === 5 ? 'selected' : ''}>First to 5 points</option><option value="10" ${s.target === 10 ? 'selected' : ''}>First to 10 points</option><option value="15" ${s.target === 15 ? 'selected' : ''}>First to 15 points</option></select><button data-act="start" ${conn.length < s.minPlayers ? 'disabled' : ''}>Start game</button></div>` : '<p class="mute">Waiting for the host to start…</p>'}`;
  } else if (s.phase === 'writing') {
    main = `${timer}${banner}<h2>Round ${s.round}</h2>` + (isWriter ? `<p>You write the sentence. Leave one blank for the others to fill.</p><textarea id="inp" maxlength="200" placeholder="My secret talent is ___"></textarea><div class="row"><button class="ghost" data-act="blank">Insert blank</button><button data-act="sendPrompt">Send sentence</button></div>` : `<p class="sentence">${wn} is writing a sentence…</p>`);
  } else if (s.phase === 'answering') {
    const need = conn.filter((p) => p.id !== s.writerId), done = need.filter((p) => p.answered).length;
    main = `${timer}<h2>Fill the blank</h2><p class="sentence">${sentence(s.prompt)}</p>` + (isWriter ? `<p class="mute">You are the judge this round. Answers in: ${done}/${need.length}</p>` : s.myAnswer ? `<textarea id="inp" maxlength="60" style="min-height:64px" readonly>${esc(s.myAnswer)}</textarea><div class="row"><button class="ghost" disabled>Sent</button></div><p class="mute">Answers in: ${done}/${need.length}</p>` : `<textarea id="inp" maxlength="60" style="min-height:64px" placeholder="Your answer"></textarea><div class="row"><button data-act="sendAnswer">Send answer</button></div><p class="mute">Answers in: ${done}/${need.length}</p>`);
  } else if (s.phase === 'judging') {
    main = `${timer}<h2>${isWriter ? 'Pick the winner' : wn + ' is choosing…'}</h2><p class="sentence">${sentence(s.prompt)}</p>` + s.options.map((o) => `<button class="opt" data-act="pick" data-id="${o.id}" ${isWriter ? '' : 'disabled'}>${esc(o.text)}</button>`).join('');
  } else if (s.phase === 'reveal') {
    const w = s.reveal.options.find((o) => o.id === s.reveal.optionId);
    main = `<h2>${esc(w.avatar || AVATARS[0])} ${esc(w.name)} wins the round</h2><p class="sentence">${sentence(s.prompt, w.text)}</p>` + s.reveal.options.map((o) => `<div class="opt ${o.id === w.id ? 'win' : ''}">${esc(o.text)}<small>${esc(o.avatar || AVATARS[0])} ${esc(o.name)}</small></div>`).join('') + (s.reveal.gameOver ? '<p class="big">That is the game!</p>' : '<p class="mute">Next round starting…</p>');
  } else if (s.phase === 'ended') {
    main = `<h2>Game over</h2><p class="big">${esc(s.champion ? `${s.champion.avatar || AVATARS[0]} ${s.champion.name}` : '')} wins!</p>` + (isHost ? '<div class="row"><button data-act="again">Play again</button></div>' : '<p class="mute">Waiting for the host to start a new game…</p>');
  }

  const board = [...s.players].sort((a, b) => b.score - a.score).map((p) => `<li class="${p.connected ? '' : 'off'}"><span class="player-name"><span class="player-avatar" aria-hidden="true">${esc(p.avatar || AVATARS[0])}</span><span>${esc(p.name)}${p.id === s.hostId ? ' <span class="tag">HOST</span>' : ''}</span></span><strong>${p.score}</strong></li>`).join('');
  return `<header class="top"><div><span class="code" data-room-name="${esc(s.name)}">${esc(s.name)}</span> <span class="meta">${s.phase === 'lobby' ? '' : 'Round ' + s.round + ', first to ' + s.target}</span></div><div class="room-actions"><button type="button" class="ghost" data-act="rules">Rules</button><button class="ghost" data-act="leave">Leave room</button></div></header><div class="grid"><section class="card">${main}</section><aside class="card"><h3>Players</h3><ul class="players">${board}</ul></aside></div>`;
}

function render() {
  clearInterval(tickTimer);
  app.innerHTML = !me ? authHtml() : state ? roomHtml(state) : homeHtml();
  tick();
  tickTimer = setInterval(tick, 250);
}

function tick() {
  document.querySelectorAll('.timer').forEach((el) => {
    el.textContent = Math.max(0, Math.ceil((Number(el.dataset.end) - Date.now()) / 1000)) + 's';
  });
}

app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.tagName === 'SELECT') return;
  const a = b.dataset.act, inp = $('#inp');
  if (a === 'room-avatar') {
    if (b.disabled) return;
    socket.emit('room:avatar', { avatar: b.dataset.avatar }, (r) => { if (r && r.error) toast(r.error); });
  } else if (a === 'register' || a === 'login') {
    auth(a);
  } else if (a === 'logout') {
    logout();
  } else if (a === 'create') {
    socket.emit('room:create', null, err);
  } else if (a === 'join') {
    socket.emit('room:join', { code: $('#code').value, name: $('#code').value }, err);
  } else if (a === 'leave') {
    socket.emit('room:leave');
  } else if (a === 'rules') {
    openRules();
  } else if (a === 'start') {
    socket.emit('game:start', null, err);
  } else if (a === 'again') {
    socket.emit('game:again');
  } else if (a === 'copy') {
    $('#link').select();
    navigator.clipboard && navigator.clipboard.writeText($('#link').value);
    toast('Invite link copied');
  } else if (a === 'blank') {
    if (inp.value.includes('___')) return toast('One blank is enough.');
    const i = inp.selectionStart ?? inp.value.length;
    inp.value = inp.value.slice(0, i) + '___' + inp.value.slice(inp.selectionEnd ?? i);
    inp.focus();
  } else if (a === 'sendPrompt') {
    socket.emit('prompt:submit', { text: inp.value }, err);
  } else if (a === 'sendAnswer') {
    if (state && state.myAnswer) return;
    socket.emit('answer:submit', { text: inp.value }, (r) => { if (r && r.error) return err(r); if (r && r.ok) toast('Answer sent'); });
  } else if (a === 'pick') {
    socket.emit('judge:pick', { id: Number(b.dataset.id) });
  }
});

app.addEventListener('change', (e) => {
  if (e.target.dataset.act === 'target') socket.emit('room:target', Number(e.target.value));
});

app.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.shiftKey) return;
  if (e.target.id === 'name') auth('login');
  else if (e.target.id === 'code') $('[data-act=join]').click();
  else if (e.target.id === 'inp') {
    e.preventDefault();
    const b = $('[data-act=sendAnswer],[data-act=sendPrompt]');
    if (b) b.click();
  }
});

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-close-rules]')) closeRules();
});

const rulesDialog = $('#rules-dialog');
if (rulesDialog) rulesDialog.addEventListener('click', (e) => {
  if (e.target === rulesDialog) closeRules();
});
