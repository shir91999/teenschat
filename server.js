const express = require('express');
const http    = require('http');
const { Server } = require('socket.io');
const bcrypt  = require('bcryptjs');
const fs      = require('fs');
const path    = require('path');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server);

const PORT       = process.env.PORT || 3000;
const USERS_FILE = path.join(__dirname, 'users.json');
const MAX_MSGS   = 100;

// ─── DATA ────────────────────────────────────────────────────────────────────

const ROOM_IDS = ['general', 'music', 'gaming', 'school', 'movies', 'sport', 'art', 'memes'];

const rooms = {};
ROOM_IDS.forEach(id => { rooms[id] = { messages: [] }; });

const onlineUsers = new Map(); // socketId -> userInfo

// ─── USER STORAGE ─────────────────────────────────────────────────────────────

function loadUsers() {
  try {
    if (fs.existsSync(USERS_FILE)) {
      return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
    }
  } catch (e) { console.error('loadUsers error:', e.message); }
  return {};
}

function saveUsers(users) {
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
  } catch (e) { console.error('saveUsers error:', e.message); }
}

// ─── SECURITY: block server-side files from being served ────────────────────

app.use((req, res, next) => {
  const p = req.path.toLowerCase();
  if (p === '/server.js' || p.endsWith('.json') || p === '/.env') {
    return res.status(404).end();
  }
  next();
});

// ─── STATIC FILES ─────────────────────────────────────────────────────────────

app.use(express.static(path.join(__dirname)));

// ─── SOCKET.IO ────────────────────────────────────────────────────────────────

io.on('connection', (socket) => {

  // REGISTER
  socket.on('register', async (data) => {
    let { username, password, age, avatar } = data;
    username = String(username || '').trim().substring(0, 20);
    age      = parseInt(age, 10);

    if (!username || username.length < 2)
      return socket.emit('auth_error', 'שם משתמש קצר מדי');
    if (!/^[\u0590-\u05FFa-zA-Z0-9_\- ]+$/.test(username))
      return socket.emit('auth_error', 'שם משתמש מכיל תווים לא חוקיים');
    if (isNaN(age) || age < 13 || age > 19)
      return socket.emit('auth_error', 'גיל חייב להיות בין 13 ל-19');
    if (!password || String(password).length < 4)
      return socket.emit('auth_error', 'סיסמה חייבת להכיל לפחות 4 תווים');

    const users = loadUsers();
    const key   = username.toLowerCase();
    if (users[key])
      return socket.emit('auth_error', 'שם משתמש כבר תפוס 😬');

    const hash  = await bcrypt.hash(String(password), 10);
    users[key]  = { username, age, avatar: String(avatar || '😎'), password: hash, joined: Date.now() };
    saveUsers(users);

    const userInfo = { username, age, avatar: users[key].avatar };
    onlineUsers.set(socket.id, userInfo);
    socket.emit('auth_success', userInfo);
    broadcastOnlineUsers();
  });

  // LOGIN
  socket.on('login', async (data) => {
    let { username, password } = data;
    username = String(username || '').trim();
    const key = username.toLowerCase();

    const users = loadUsers();
    if (!users[key])
      return socket.emit('auth_error', 'שם משתמש לא נמצא 🤔');

    const valid = await bcrypt.compare(String(password || ''), users[key].password);
    if (!valid)
      return socket.emit('auth_error', 'סיסמה שגויה 🔒');

    const u        = users[key];
    const userInfo = { username: u.username, age: u.age, avatar: u.avatar };
    onlineUsers.set(socket.id, userInfo);
    socket.emit('auth_success', userInfo);
    broadcastOnlineUsers();
  });

  // JOIN ROOM
  socket.on('join_room', (rawRoomId) => {
    const roomId = String(rawRoomId);
    if (!rooms[roomId]) return;
    const user = onlineUsers.get(socket.id);
    if (!user) return;

    Array.from(socket.rooms).forEach(r => { if (r !== socket.id) socket.leave(r); });
    socket.join(roomId);

    // Send history
    socket.emit('room_messages', { roomId, messages: rooms[roomId].messages });

    // Broadcast join system message
    const sysMsg = { type: 'system', text: `${user.username} הצטרף לחדר`, ts: Date.now() };
    addToRoom(roomId, sysMsg);
    io.to(roomId).emit('new_message', { roomId, message: sysMsg });
    broadcastRoomCounts();
  });

  // SEND MESSAGE
  socket.on('send_message', (data) => {
    const roomId = String(data.roomId || '');
    if (!rooms[roomId]) return;
    const user = onlineUsers.get(socket.id);
    if (!user) return;

    const text = String(data.text || '').trim();
    if (!text || text.length > 300) return;

    const msg = { sender: user.username, avatar: user.avatar, text, ts: Date.now() };
    addToRoom(roomId, msg);
    io.to(roomId).emit('new_message', { roomId, message: msg });
    broadcastRoomCounts();
  });

  // TYPING
  socket.on('typing', (data) => {
    const user = onlineUsers.get(socket.id);
    if (!user || !data.roomId) return;
    socket.to(String(data.roomId)).emit('user_typing', { username: user.username });
  });

  // LOGOUT
  socket.on('logout', () => {
    onlineUsers.delete(socket.id);
    broadcastOnlineUsers();
  });

  // DISCONNECT
  socket.on('disconnect', () => {
    onlineUsers.delete(socket.id);
    broadcastOnlineUsers();
  });
});

// ─── HELPERS ─────────────────────────────────────────────────────────────────

function addToRoom(roomId, msg) {
  rooms[roomId].messages.push(msg);
  if (rooms[roomId].messages.length > MAX_MSGS) {
    rooms[roomId].messages = rooms[roomId].messages.slice(-MAX_MSGS);
  }
}

function broadcastOnlineUsers() {
  io.emit('online_users', Array.from(onlineUsers.values()));
}

function broadcastRoomCounts() {
  const counts = {};
  ROOM_IDS.forEach(id => {
    counts[id] = rooms[id].messages.filter(m => !m.type).length;
  });
  io.emit('room_counts', counts);
}

// ─── START ────────────────────────────────────────────────────────────────────

server.listen(PORT, () => {
  console.log(`\n🚀  ChatZone פועל על  http://localhost:${PORT}\n`);
});
