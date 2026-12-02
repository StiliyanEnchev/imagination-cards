const express = require('express');
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const { Server } = require('socket.io');
const { DatabaseSync } = require('node:sqlite');

const PORT = process.env.PORT || 3000;
const WRITE_MS = 40000, ANSWER_MS = 20000, JUDGE_MS = 45000, REVEAL_MS = 7000;
const MIN_PLAYERS = 3, MAX_PLAYERS = 10;
const AVATARS = ['🦊', '🐸', '🐼', '🦉', '🐙', '🦄', '🐧', '🐻', '🐵', '🐱', '🐲', '🦖'];
const DEFAULT_AVATAR = AVATARS[0];

const db = new DatabaseSync(process.env.DB_PATH || path.join(__dirname, 'data.db'));
db.exec(`CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE COLLATE NOCASE NOT NULL,
  token TEXT NOT NULL,
  wins INTEGER NOT NULL DEFAULT 0,
  games INTEGER NOT NULL DEFAULT 0,
  avatar TEXT NOT NULL DEFAULT '${DEFAULT_AVATAR}'
)`);
if (!db.prepare('PRAGMA table_info(users)').all().some((column) => column.name === 'avatar')) {
  db.exec(`ALTER TABLE users ADD COLUMN avatar TEXT NOT NULL DEFAULT '${DEFAULT_AVATAR}'`);
}
const q = {
  byName: db.prepare('SELECT * FROM users WHERE name = ?'),
  byToken: db.prepare('SELECT * FROM users WHERE token = ?'),
  insert: db.prepare('INSERT INTO users (name, token, avatar) VALUES (?, ?, ?)'),
  setAvatar: db.prepare('UPDATE users SET avatar = ? WHERE id = ?'),
  addGame: db.prepare('UPDATE users SET games = games + 1 WHERE id = ?'),
  addWin: db.prepare('UPDATE users SET wins = wins + 1 WHERE id = ?'),
};
process.on('exit', () => db.close());

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
const server = http.createServer(app);
const io = new Server(server);

const online = new Map();
const rooms = new Map();
const userRoom = new Map();

const validName = (n) => typeof n === 'string' && /^[\p{L}\p{N}_ -]{2,16}$/u.test(n.trim());
const validAvatar = (avatar) => AVATARS.includes(avatar);
const publicUser = (u) => ({ token: u.token, name: u.name, avatar: validAvatar(u.avatar) ? u.avatar : DEFAULT_AVATAR, wins: u.wins, games: u.games });

app.post('/api/register', (req, res) => {
  const name = String(req.body.name || '').trim();
  if (!validName(name)) return res.status(400).json({ error: 'Use 2-16 letters, numbers, spaces, _ or -.' });
  if (q.byName.get(name)) return res.status(409).json({ error: 'That name is taken. Log in instead.' });
  q.insert.run(name, crypto.randomBytes(24).toString('hex'), DEFAULT_AVATAR);
  res.json(publicUser(q.byName.get(name)));
});
app.post('/api/login', (req, res) => {
  const u = q.byName.get(String(req.body.name || '').trim());
  if (!u) return res.status(404).json({ error: 'No player with that name. Register first.' });
  if (online.get(u.id)) return res.status(409).json({ error: 'That player is online right now.' });
  res.json(publicUser(u));
});
app.post('/api/me', (req, res) => {
  const u = q.byToken.get(String(req.body.token || ''));
  if (!u) return res.status(401).json({ error: 'Session expired.' });
  res.json(publicUser(u));
});

const roomAnimals = ['ant','badger','bat','bear','beaver','bee','bison','boar','bull','camel','cat','cheetah','chicken','cow','crab','crane','crow','deer','dog','dolphin','donkey','dove','dragon','duck','eagle','eel','elephant','falcon','ferret','finch','fish','fox','frog','gecko','gerbil','goat','goose','gopher','hawk','hedgehog','hippo','horse','hyena','ibis','iguana','jaguar','koala','lemur','lion','llama','lobster','lynx','mole','monkey','moose','mouse','mule','newt','otter','owl','ox','panda','parrot','peacock','pelican','penguin','pig','pigeon','pony','poodle','puffin','rabbit','raccoon','ram','rat','raven','rhino','robin','rooster','seal','shark','sheep','skunk','sloth','snake','sparrow','squid','swan','tiger','toad','trout','turkey','turtle','viper','walrus','weasel','whale','wolf','wombat','yak','zebra'];
function makeRoomName(code) { let hash = 0; for (const char of code) hash = (hash * 31 + char.charCodeAt(0)) >>> 0; const base = `${roomAnimals[hash % roomAnimals.length]}Brains`; let name = base, suffix = 1; for (const room of rooms.values()) if (room.name === name) name = `${base}${suffix++}`; return name; }

const rnd = (n) => crypto.randomInt(n);
function newCode() { let c; do { c = Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[rnd(24)]).join(''); } while (rooms.has(c)); return c; }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const nameOf = (room, uid) => (room.players.find((p) => p.id === uid) || {}).name || '?';
const avatarOf = (room, uid) => (room.players.find((p) => p.id === uid) || {}).avatar || DEFAULT_AVATAR;
const connected = (room) => room.players.filter((p) => p.connected);
const usedAvatars = (room, exceptUid) => new Set(room.players.filter((p) => p.id !== exceptUid && p.connected).map((p) => p.avatar));
function firstAvailableAvatar(room, exceptUid) { const used = usedAvatars(room, exceptUid); return AVATARS.find((avatar) => !used.has(avatar)) || DEFAULT_AVATAR; }

function view(room, uid) {
  const v = {
    code: room.code, name: room.name, phase: room.phase, hostId: room.hostId, target: room.target, round: room.round,
    you: uid, writerId: room.writerId, prompt: room.prompt, message: room.message, minPlayers: MIN_PLAYERS,
    msLeft: room.deadline ? Math.max(0, room.deadline - Date.now()) : 0, usedAvatars: [...usedAvatars(room, uid)], avatars: AVATARS,
    players: room.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar || DEFAULT_AVATAR, score: p.score, connected: p.connected, answered: room.phase === 'answering' && room.answers.has(p.id) })),
  };
  if (room.phase === 'answering') v.myAnswer = room.answers.get(uid) || '';
  if (room.phase === 'judging') v.options = room.shuffled.map((o) => ({ id: o.id, text: o.text }));
  if (room.phase === 'reveal') v.reveal = { optionId: room.winner.optionId, winnerId: room.winner.uid, gameOver: room.gameOver, options: room.shuffled.map((o) => ({ id: o.id, text: o.text, name: nameOf(room, o.uid), avatar: avatarOf(room, o.uid) })) };
  if (room.phase === 'ended') { const top = [...room.players].sort((a, b) => b.score - a.score)[0]; v.champion = top ? { id: top.id, name: top.name, avatar: top.avatar || DEFAULT_AVATAR } : null; }
  return v;
}
function broadcast(room) { for (const p of room.players) io.to('u' + p.id).emit('state', view(room, p.id)); }
function at(room, ms, fn) { clearTimeout(room.timer); room.deadline = Date.now() + ms; room.timer = setTimeout(fn, ms); }
function toLobby(room, msg) { clearTimeout(room.timer); Object.assign(room, { phase: 'lobby', deadline: 0, writerId: null, prompt: '', message: msg || '' }); broadcast(room); }
function nextWriter(room) { const n = room.players.length; for (let i = 1; i <= n; i++) { const idx = (((room.writerIdx + i) % n) + n) % n; if (room.players[idx].connected) { room.writerIdx = idx; return room.players[idx]; } } return null; }

function startRound(room, msg) { if (connected(room).length < MIN_PLAYERS) return toLobby(room, 'Not enough players to continue.'); const w = nextWriter(room); room.round += 1; Object.assign(room, { phase: 'writing', writerId: w.id, prompt: '', message: msg || '', winner: null }); room.answers = new Map(); room.shuffled = []; at(room, WRITE_MS, () => startRound(room, w.name + ' ran out of time. New round.')); broadcast(room); }
function startAnswering(room) { room.phase = 'answering'; room.message = ''; at(room, ANSWER_MS, () => endAnswering(room)); broadcast(room); }
function maybeFinishAnswering(room) { if (room.phase !== 'answering') return; const need = connected(room).filter((p) => p.id !== room.writerId); if (need.length && need.every((p) => room.answers.has(p.id))) endAnswering(room); }
function endAnswering(room) { if (room.phase !== 'answering') return; const entries = shuffle([...room.answers.entries()]); if (!entries.length) return startRound(room, 'Nobody answered in time. New round.'); room.shuffled = entries.map(([uid, text], i) => ({ id: i, uid, text })); if (room.shuffled.length === 1) return reveal(room, room.shuffled[0]); room.phase = 'judging'; at(room, JUDGE_MS, () => startRound(room, 'The judge ran out of time. New round.')); broadcast(room); }
function reveal(room, opt) { const p = room.players.find((x) => x.id === opt.uid); if (p) p.score += 1; room.winner = { optionId: opt.id, uid: opt.uid }; room.gameOver = !!p && p.score >= room.target; room.phase = 'reveal'; at(room, REVEAL_MS, () => (room.gameOver ? endGame(room) : startRound(room))); broadcast(room); }
function endGame(room) { clearTimeout(room.timer); room.phase = 'ended'; room.deadline = 0; const top = [...room.players].sort((a, b) => b.score - a.score)[0]; for (const p of room.players) q.addGame.run(p.id); if (top) q.addWin.run(top.id); broadcast(room); }

function destroy(room) { clearTimeout(room.timer); clearTimeout(room.cleanup); for (const p of room.players) if (userRoom.get(p.id) === room.code) userRoom.delete(p.id); rooms.delete(room.code); }
function afterGone(room, uid) { if (room.hostId === uid) { const h = room.players.find((p) => p.connected && p.id !== uid); if (h) room.hostId = h.id; } if (!room.players.some((p) => p.connected)) { clearTimeout(room.cleanup); room.cleanup = setTimeout(() => destroy(room), 10 * 60 * 1000); return; } const active = ['writing', 'answering', 'judging'].includes(room.phase); if (active && room.writerId === uid) return startRound(room, 'The prompt writer left. New round.'); maybeFinishAnswering(room); broadcast(room); }
function leaveRoom(room, uid) { userRoom.delete(uid); const p = room.players.find((x) => x.id === uid); if (!p) return; if (room.phase === 'lobby' || room.phase === 'ended') room.players = room.players.filter((x) => x.id !== uid); else p.connected = false; if (!room.players.length) return destroy(room); afterGone(room, uid); }

io.use((socket, next) => { const u = q.byToken.get(String((socket.handshake.auth || {}).token || '')); if (!u) return next(new Error('auth')); socket.user = { id: u.id, name: u.name, avatar: validAvatar(u.avatar) ? u.avatar : DEFAULT_AVATAR }; next(); });

io.on('connection', (socket) => {
  const user = socket.user, reply = (cb, o) => typeof cb === 'function' && cb(o), myRoom = () => rooms.get(userRoom.get(user.id));
  socket.join('u' + user.id); online.set(user.id, (online.get(user.id) || 0) + 1);
  const existing = myRoom(); if (existing) { const p = existing.players.find((x) => x.id === user.id); if (p) p.connected = true; clearTimeout(existing.cleanup); broadcast(existing); } else userRoom.delete(user.id);

  socket.on('room:create', (_, cb) => { const old = myRoom(); if (old) leaveRoom(old, user.id); const code = newCode(); const room = { code, name: makeRoomName(code), hostId: user.id, players: [{ id: user.id, name: user.name, avatar: user.avatar, score: 0, connected: true }], phase: 'lobby', round: 0, target: 10, writerId: null, writerIdx: -1, prompt: '', answers: new Map(), shuffled: [], deadline: 0, timer: null, winner: null, gameOver: false, message: '' }; rooms.set(room.code, room); userRoom.set(user.id, room.code); broadcast(room); reply(cb, { ok: true }); });

  socket.on('room:join', (data, cb) => {
    const lookup = String((data && (data.code || data.name)) || '').trim().toUpperCase(); let room = rooms.get(lookup); if (!room) room = [...rooms.values()].find((candidate) => candidate.name.toUpperCase() === lookup); if (!room) return reply(cb, { error: 'Room not found. Check the name or code.' });
    const old = myRoom(); if (old && old !== room) leaveRoom(old, user.id); let p = room.players.find((x) => x.id === user.id);
    if (!p) { if (room.players.length >= MAX_PLAYERS) return reply(cb, { error: 'This room is full.' }); let avatar = validAvatar(user.avatar) ? user.avatar : DEFAULT_AVATAR; if (usedAvatars(room).has(avatar)) avatar = firstAvailableAvatar(room, user.id); p = { id: user.id, name: user.name, avatar, score: 0, connected: true }; room.players.push(p); q.setAvatar.run(avatar, user.id); user.avatar = avatar; }
    else if (usedAvatars(room, user.id).has(p.avatar)) { p.avatar = firstAvailableAvatar(room, user.id); q.setAvatar.run(p.avatar, user.id); user.avatar = p.avatar; }
    p.connected = true; clearTimeout(room.cleanup); userRoom.set(user.id, room.code); broadcast(room); reply(cb, { ok: true });
  });

  socket.on('room:avatar', (data, cb) => { const r = myRoom(); if (!r || r.phase !== 'lobby') return reply(cb, { error: 'You can change avatars only in the waiting room.' }); const avatar = data && data.avatar; if (!validAvatar(avatar)) return reply(cb, { error: 'Invalid avatar.' }); if (usedAvatars(r, user.id).has(avatar)) return reply(cb, { error: 'That avatar is already used.' }); const p = r.players.find((x) => x.id === user.id); if (!p) return; p.avatar = avatar; user.avatar = avatar; q.setAvatar.run(avatar, user.id); broadcast(r); reply(cb, { ok: true }); });

  socket.on('room:leave', () => { const r = myRoom(); if (r) leaveRoom(r, user.id); socket.emit('state', null); });
  socket.on('room:target', (n, cb) => { const r = myRoom(); if (!r || r.hostId !== user.id || r.phase !== 'lobby' || ![5, 10, 15].includes(n)) return; r.target = n; broadcast(r); reply(cb, { ok: true }); });
  socket.on('game:start', (_, cb) => { const r = myRoom(); if (!r || r.hostId !== user.id || r.phase !== 'lobby') return; if (connected(r).length < MIN_PLAYERS) return reply(cb, { error: `Need at least ${MIN_PLAYERS} players.` }); r.players.forEach((p) => (p.score = 0)); r.round = 0; r.writerIdx = -1; startRound(r); reply(cb, { ok: true }); });
  socket.on('game:again', () => { const r = myRoom(); if (!r || r.hostId !== user.id || r.phase !== 'ended') return; r.players.forEach((p) => (p.score = 0)); toLobby(r, ''); });
  socket.on('prompt:submit', (data, cb) => { const r = myRoom(); if (!r || r.phase !== 'writing' || r.writerId !== user.id) return; const text = String((data && data.text) || '').trim().replace(/_{3,}/g, '___'); if (text.length < 5 || text.length > 200) return reply(cb, { error: 'Write between 5 and 200 characters.' }); if (text.split('___').length - 1 !== 1) return reply(cb, { error: 'Use exactly one blank: ___' }); r.prompt = text; startAnswering(r); reply(cb, { ok: true }); });
  socket.on('answer:submit', (data, cb) => { const r = myRoom(); if (!r || r.phase !== 'answering' || r.writerId === user.id) return; if (r.answers.has(user.id)) return reply(cb, { error: 'Answer already sent.' }); const text = String((data && data.text) || '').trim(); if (!text || text.length > 60) return reply(cb, { error: 'Answer must be 1 to 60 characters.' }); r.answers.set(user.id, text); broadcast(r); maybeFinishAnswering(r); reply(cb, { ok: true }); });
  socket.on('judge:pick', (data) => { const r = myRoom(); if (!r || r.phase !== 'judging' || r.writerId !== user.id) return; const opt = r.shuffled.find((o) => o.id === (data && data.id)); if (opt) reveal(r, opt); });
  socket.on('disconnect', () => { const c = (online.get(user.id) || 1) - 1; if (c > 0) return online.set(user.id, c); online.delete(user.id); setTimeout(() => { if (online.get(user.id)) return; const r = myRoom(); const p = r && r.players.find((x) => x.id === user.id); if (p && p.connected) { p.connected = false; afterGone(r, user.id); } }, 6000); });
});

server.listen(PORT, () => console.log(`Imagination Cards running on http://localhost:${PORT}`));
