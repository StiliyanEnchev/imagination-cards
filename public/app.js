const $ = (s) => document.querySelector(s);
const app = $('#app');
const AVATARS = ['🦊', '🐸', '🐼', '🦉', '🐙', '🦄', '🐧', '🐻', '🐵', '🐱', '🐲', '🦖'];
let token = localStorage.getItem('imc_token');
let me = null, socket = null, state = null, tickTimer = null;
let pendingRoom = (new URLSearchParams(location.search).get('room') || '').trim();

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }
async function api(path, body) { const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const d = await r.json().catch(() => ({})); return r.ok ? d : Promise.reject(d); }
const err = (res) => { if (res && res.error) toast(res.error); };
const sentence = (prompt, fill) => { const [a, ...rest] = prompt.split('___'); return esc(a) + (fill == null ? '<span class="blank">_____</span>' : '<span class="fill">' + esc(fill) + '</span>') + rest.join('___'); };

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

function connect() { socket = io({ auth: { token } }); socket.on('connect', () => { if (pendingRoom) { socket.emit('room:join', { code: pendingRoom, name: pendingRoom }, err); pendingRoom = ''; } }); socket.on('state', (s) => { state = s; render(); }); socket.on('disconnect', () => {}); }
function logout() { localStorage.removeItem('imc_token'); token = null; me = null; state = null; if (socket) socket.disconnect(); render(); }
async function auth(kind) { const name = ($('#name').value || '').trim(); try { me = await api('/api/' + kind, { name }); token = me.token; localStorage.setItem('imc_token', token); connect(); } catch (e) { err(e); } }
if (token) api('/api/me', { token }).then((u) => { me = u; connect(); }).catch(() => { token = null; render(); }); else render();

function authHtml() { return `<div class="card center"><h1>Imagination Cards</h1><p>The party game where you are the deck. Pick a name to start.</p>${howToPlay()}<input id="name" maxlength="16" placeholder="Your name"><div class="row"><button data-act="login">Login</button><button data-act="register">New player</button></div></div>`; }
function homeHtml() { return `<div class="card center"><h1>Hi, <span class="profile-avatar" aria-hidden="true">${esc(me.avatar || AVATARS[0])}</span> ${esc(me.name)}</h1><p>${me.wins} wins in ${me.games} games</p><div class="row"><button data-act="create">Create room</button><button data-act="join">Join room</button></div><input id="code" maxlength="5" placeholder="Room name or code"><button data-act="logout">Logout</button></div>`; }

function roomAvatarPicker(s) { if (!s || s.phase !== 'lobby') return ''; const mePlayer = s.players.find((p) => p.id === s.you); const used = new Set(s.usedAvatars || []); const choices = AVATARS.map((a) => `<option value="${esc(a)}" ${mePlayer && mePlayer.avatar === a ? 'selected' : ''} ${used.has(a) && mePlayer && mePlayer.avatar !== a ? 'disabled' : ''}>${esc(a)}</option>`).join(''); return `<label class="avatar-picker"><span>Avatar</span><select data-act="room-avatar">${choices}</select></label>`; }

function roomHtml(s) {
  const isHost = s.hostId === s.you, isWriter = s.writerId === s.you;
  const writer = s.players.find((p) => p.id === s.writerId); const wn = writer ? `${esc(writer.avatar || AVATARS[0])} ${esc(writer.name)}` : '';
  const timer = s.msLeft ? `<div class="timer" data-end="${Date.now() + s.msLeft}"></div>` : ''; const banner = s.message ? `<div class="banner">${esc(s.message)}</div>` : ''; const conn = s.players.filter((p) => p.connected);
  let main;
  if (s.phase === 'lobby') { const link = location.origin + '/?room=' + encodeURIComponent(s.name); main = `${banner}<h2>Waiting room</h2><p class="mute">Send this link to your friends. You need at least 3 players.</p><div class="row"><input readonly value="${esc(link)}"><button data-act="copy" data-link="${esc(link)}">Copy</button></div>${roomAvatarPicker(s)}<label>Target points<select data-act="target"><option value="5" ${s.target === 5 ? 'selected' : ''}>5</option><option value="10" ${s.target === 10 ? 'selected' : ''}>10</option><option value="15" ${s.target === 15 ? 'selected' : ''}>15</option></select></label>${isHost ? '<button data-act="start">Start game</button>' : '<p class="mute">Waiting for the host...</p>'}`; }
  else if (s.phase === 'writing') { main = `${timer}${banner}<h2>Round ${s.round}</h2>` + (isWriter ? `<p>You write the sentence. Leave one blank for the others to fill.</p><textarea id="inp" maxlength="200" placeholder="My secret talent is ___"></textarea><button data-act="blank">Add blank</button><button data-act="prompt">Submit prompt</button>` : `<p>${wn} is writing the prompt...</p>`); }
  else if (s.phase === 'answering') { const need = conn.filter((p) => p.id !== s.writerId), done = need.filter((p) => p.answered).length; main = `${timer}<h2>Fill the blank</h2><p class="sentence">${sentence(s.prompt)}</p>` + (isWriter ? `<p>You are the Prompt Writer. Wait for answers.</p>` : s.myAnswer ? `<p>Your answer: <strong>${esc(s.myAnswer)}</strong></p>` : `<input id="inp" maxlength="60" placeholder="Your answer"><button data-act="answer">Submit answer</button>`) + `<p class="mute">${done}/${need.length} answers</p>`; }
  else if (s.phase === 'judging') { main = `${timer}<h2>${isWriter ? 'Pick the winner' : wn + ' is choosing…'}</h2><p class="sentence">${sentence(s.prompt)}</p>` + s.options.map((o) => `<button data-act="pick" data-option="${o.id}" ${isWriter ? '' : 'disabled'}>${esc(o.text)}</button>`).join(''); }
  else if (s.phase === 'reveal') { const w = s.reveal.options.find((o) => o.id === s.reveal.optionId); main = `<h2>${esc(w.avatar || AVATARS[0])} ${esc(w.name)} wins the round</h2><p class="sentence">${sentence(s.prompt, w.text)}</p>`; }
  else if (s.phase === 'ended') { main = `<h2>Game over</h2><p class="big">${esc(s.champion ? `${s.champion.avatar || AVATARS[0]} ${s.champion.name}` : '')} wins!</p>` + (isHost ? '<div class="row"><button data-act="again">Play again</button></div>' : ''); }
  const board = [...s.players].sort((a, b) => b.score - a.score).map((p) => `<li class="${p.connected ? '' : 'off'}"><span class="player-name"><span class="player-avatar" aria-hidden="true">${esc(p.avatar || AVATARS[0])}</span> ${esc(p.name)}</span><strong>${p.score}</strong></li>`).join('');
  return `<header class="top"><div><span class="code" data-room-name="${esc(s.name)}">${esc(s.name)}</span> <span class="meta">${s.phase === 'lobby' ? '' : 'Round ' + s.round + ', first to ' + s.target}</span></div><button data-act="leave">Leave</button></header><div class="grid"><div class="main-card">${main}</div><aside class="board"><h3>Scores</h3><ol>${board}</ol></aside></div>`;
}

function render() { clearInterval(tickTimer); app.innerHTML = !me ? authHtml() : state ? roomHtml(state) : homeHtml(); tick(); tickTimer = setInterval(tick, 250); }
function tick() { document.querySelectorAll('.timer').forEach((el) => { el.textContent = Math.max(0, Math.ceil((Number(el.dataset.end) - Date.now()) / 1000)) + 's'; }); }

app.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (!b || b.tagName === 'SELECT') return; const a = b.dataset.act, inp = $('#inp'); if (a === 'room-avatar') { socket.emit('room:avatar', { avatar: b.value }); } else if (a === 'target') return; else if (a === 'login') auth('login'); else if (a === 'register') auth('register'); else if (a === 'logout') logout(); else if (a === 'create') socket.emit('room:create', {}, err); else if (a === 'join') socket.emit('room:join', { code: ($('#code').value || '').trim(), name: ($('#code').value || '').trim() }, err); else if (a === 'leave') socket.emit('room:leave', {}, err); else if (a === 'copy') navigator.clipboard.writeText(b.dataset.link).then(() => toast('Copied!')).catch(() => toast('Could not copy')); else if (a === 'start') socket.emit('game:start', {}, err); else if (a === 'again') socket.emit('game:again', {}, err); else if (a === 'prompt') socket.emit('prompt:submit', { text: inp.value }, err); else if (a === 'answer') socket.emit('answer:submit', { text: inp.value }, err); else if (a === 'pick') socket.emit('judge:pick', { id: Number(b.dataset.option) }); else if (a === 'blank') { } });
app.addEventListener('change', (e) => { if (e.target.dataset.act === 'target') socket.emit('room:target', Number(e.target.value)); if (e.target.dataset.act === 'room-avatar') socket.emit('room:avatar', { avatar: e.target.value }); });
app.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || e.shiftKey) return; if (e.target.id === 'name') auth('login'); else if (e.target.id === 'code') $('[data-act=join]').click(); else if (e.target.id === 'inp') { const act = e.target.closest('.main-card').querySelector('[data-act="answer"]'); if (act) act.click(); } });
document.addEventListener('click', (e) => { if (e.target.closest('[data-close-rules]')) closeRules(); });
const rulesDialog = $('#rules-dialog'); if (rulesDialog) rulesDialog.addEventListener('click', (e) => { if (e.target === rulesDialog) closeRules(); });
