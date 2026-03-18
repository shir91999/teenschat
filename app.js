/* ============================================
   ChatZone — app.js  (Socket.io client)
   ============================================ */

// ─── CONSTANTS ──────────────────────────────────────────────────────────────

const AVATARS = ['😎','🦊','🐼','🦄','🐸','🐺','🦁','🐯','🐻','🐨',
                 '🦋','🐙','🦖','🐉','🌟','🍉','🎮','🎧','🚀','🔥'];

const EMOJIS = ['😂','❤️','😍','🤩','😎','🥳','😅','🤣','😭','😤',
                '🙈','💀','🤔','😴','🤯','🥺','💪','👏','🙌','🔥',
                '💯','✨','🎉','🎊','👑','⚡','🌈','💜','💙','💚',
                '🍕','🎮','🎵','🎬','📸','⚽','🏀','🎯','🎸','🎤'];

const ROOMS = [
  { id: 'general',  emoji: '💬', name: 'כללי',         desc: 'דיון חופשי על הכל' },
  { id: 'music',    emoji: '🎵', name: 'מוזיקה',       desc: 'אמנים, שירים, פלייליסטים' },
  { id: 'gaming',   emoji: '🎮', name: 'גיימינג',      desc: 'משחקים, טיפים ו-GG' },
  { id: 'school',   emoji: '📚', name: 'בית ספר',      desc: 'שיעורי בית ומבחנים' },
  { id: 'movies',   emoji: '🎬', name: 'סרטים וסדרות', desc: 'ספוילרים, המלצות ודיונים' },
  { id: 'sport',    emoji: '⚽', name: 'ספורט',        desc: 'כדורגל, כדורסל ועוד' },
  { id: 'art',      emoji: '🎨', name: 'אמנות',        desc: 'ציור, עיצוב וצילום' },
  { id: 'memes',    emoji: '😂', name: 'מימז',         desc: 'כי הומור זה חיים' },
];

// ─── STATE ──────────────────────────────────────────────────────────────────

let currentUser    = null;
let activeRoom     = null;
let selectedAvatar = AVATARS[0];
let typingTimeout  = null;
let typingClearTO  = null;

// ─── SOCKET ─────────────────────────────────────────────────────────────────

const socket = io();

socket.on('connect', () => console.log('Connected to ChatZone server ✅'));

socket.on('disconnect', () => showToast('החיבור לשרת אבד. מנסה להתחבר מחדש... 🔄'));

socket.on('auth_success', (user) => {
  currentUser = user;
  clearAuthErrors();
  showApp();
  showToast(`שלום ${user.username}! 👋`);
});

socket.on('auth_error', (msg) => {
  const regForm = document.getElementById('register-form');
  const errEl   = regForm.classList.contains('hidden')
    ? document.getElementById('login-error')
    : document.getElementById('reg-error');
  errEl.textContent = msg;
});

socket.on('room_messages', ({ roomId, messages }) => {
  if (roomId !== activeRoom) return;
  renderMessages(messages);
});

socket.on('new_message', ({ roomId, message }) => {
  if (roomId === activeRoom) {
    appendMessage(message);
    clearTypingIndicator();
  }
});

socket.on('online_users', (users) => renderOnlineUsers(users));

socket.on('user_typing', ({ username }) => {
  if (!currentUser || username === currentUser.username) return;
  const typingEl  = document.getElementById('typing-indicator');
  const typingTxt = document.getElementById('typing-text');
  typingEl.classList.remove('hidden');
  typingTxt.textContent = `${username} מקליד...`;
  clearTimeout(typingClearTO);
  typingClearTO = setTimeout(clearTypingIndicator, 2500);
});

socket.on('room_counts', (counts) => {
  Object.entries(counts).forEach(([roomId, count]) => {
    const li = document.getElementById(`room-li-${roomId}`);
    if (li) li.querySelector('.room-count').textContent = `${count} הודעות`;
  });
});

// ─── INIT ────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  buildAvatarPicker();
  buildEmojiPicker();
  buildRoomList();
});

// ─── AVATAR PICKER ───────────────────────────────────────────────────────────

function buildAvatarPicker() {
  const container = document.getElementById('avatar-options');
  AVATARS.forEach((av, i) => {
    const btn       = document.createElement('button');
    btn.type        = 'button';
    btn.className   = 'avatar-opt' + (i === 0 ? ' selected' : '');
    btn.textContent = av;
    btn.onclick     = () => selectAvatar(av, btn);
    container.appendChild(btn);
  });
}

function selectAvatar(av, btn) {
  selectedAvatar = av;
  document.querySelectorAll('.avatar-opt').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
}

// ─── EMOJI PICKER ────────────────────────────────────────────────────────────

function buildEmojiPicker() {
  const popup = document.getElementById('emoji-popup');
  EMOJIS.forEach(em => {
    const btn       = document.createElement('button');
    btn.className   = 'emoji-btn-item';
    btn.textContent = em;
    btn.type        = 'button';
    btn.onclick     = () => insertEmoji(em);
    popup.appendChild(btn);
  });
}

function toggleEmojiPicker() {
  document.getElementById('emoji-popup').classList.toggle('hidden');
}

function insertEmoji(em) {
  const input  = document.getElementById('message-input');
  input.value += em;
  input.focus();
  document.getElementById('emoji-popup').classList.add('hidden');
}

document.addEventListener('click', (e) => {
  const popup = document.getElementById('emoji-popup');
  if (!popup) return;
  if (!popup.contains(e.target) && !e.target.classList.contains('emoji-btn')) {
    popup.classList.add('hidden');
  }
});

// ─── AUTH ─────────────────────────────────────────────────────────────────────

function switchTab(tab) {
  const loginForm = document.getElementById('login-form');
  const regForm   = document.getElementById('register-form');
  const tabLogin  = document.getElementById('tab-login');
  const tabReg    = document.getElementById('tab-register');
  if (tab === 'login') {
    loginForm.classList.remove('hidden');
    regForm.classList.add('hidden');
    tabLogin.classList.add('active');
    tabReg.classList.remove('active');
  } else {
    regForm.classList.remove('hidden');
    loginForm.classList.add('hidden');
    tabReg.classList.add('active');
    tabLogin.classList.remove('active');
  }
  clearAuthErrors();
}

function handleRegister(e) {
  e.preventDefault();
  clearAuthErrors();
  const username = document.getElementById('reg-username').value.trim();
  const age      = parseInt(document.getElementById('reg-age').value, 10);
  const password = document.getElementById('reg-password').value;
  socket.emit('register', { username, age, avatar: selectedAvatar, password });
}

function handleLogin(e) {
  e.preventDefault();
  clearAuthErrors();
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;
  socket.emit('login', { username, password });
}

function logout() {
  socket.emit('logout');
  currentUser = null;
  activeRoom  = null;
  document.getElementById('app-screen').classList.remove('active');
  document.getElementById('landing-screen').classList.add('active');
  document.getElementById('login-username').value = '';
  document.getElementById('login-password').value = '';
  document.getElementById('messages-area').innerHTML = '';
  document.querySelectorAll('.room-item').forEach(el => el.classList.remove('active'));
  switchTab('login');
}

function clearAuthErrors() {
  document.getElementById('login-error').textContent = '';
  document.getElementById('reg-error').textContent   = '';
}

// ─── SHOW APP ────────────────────────────────────────────────────────────────

function showApp() {
  document.getElementById('landing-screen').classList.remove('active');
  document.getElementById('app-screen').classList.add('active');
  document.getElementById('sidebar-avatar').textContent   = currentUser.avatar;
  document.getElementById('sidebar-username').textContent = currentUser.username;
  switchRoom('general');
}

// ─── ROOM LIST ───────────────────────────────────────────────────────────────

function buildRoomList() {
  const list = document.getElementById('room-list');
  ROOMS.forEach(room => {
    const li     = document.createElement('li');
    li.className = 'room-item';
    li.id        = `room-li-${room.id}`;
    li.innerHTML = `
      <span class="room-emoji">${room.emoji}</span>
      <div class="room-info">
        <p class="room-name">${room.name}</p>
        <p class="room-count">0 הודעות</p>
      </div>`;
    li.onclick = () => switchRoom(room.id);
    list.appendChild(li);
  });
}

function switchRoom(roomId) {
  if (activeRoom === roomId) { closeSidebar(); return; }
  activeRoom = roomId;

  document.querySelectorAll('.room-item').forEach(el => el.classList.remove('active'));
  const liEl = document.getElementById(`room-li-${roomId}`);
  if (liEl) liEl.classList.add('active');

  const room = ROOMS.find(r => r.id === roomId);
  document.getElementById('active-room-emoji').textContent = room.emoji;
  document.getElementById('active-room-title').textContent = room.name;
  document.getElementById('active-room-desc').textContent  = room.desc;
  document.getElementById('welcome-msg').style.display     = 'none';

  document.getElementById('messages-area').innerHTML = '';
  clearTypingIndicator();

  socket.emit('join_room', roomId);
  closeSidebar();
}

// ─── MESSAGES ───────────────────────────────────────────────────────────────

function renderMessages(messages) {
  const area = document.getElementById('messages-area');
  area.innerHTML = '';
  messages.forEach(msg => appendMessage(msg, false));
  area.scrollTop = area.scrollHeight;
}

function appendMessage(msg, scroll = true) {
  const area = document.getElementById('messages-area');
  area.appendChild(createMessageEl(msg));
  if (scroll) area.scrollTop = area.scrollHeight;
}

function createMessageEl(msg) {
  if (msg.type === 'system') {
    const div       = document.createElement('div');
    div.className   = 'system-msg';
    div.textContent = msg.text;
    return div;
  }
  const isMe    = currentUser && msg.sender === currentUser.username;
  const row     = document.createElement('div');
  row.className = 'msg-row' + (isMe ? ' mine' : '');
  row.innerHTML = `
    <div class="msg-avatar">${escapeHtml(msg.avatar || '😎')}</div>
    <div class="msg-bubble-wrap">
      ${!isMe ? `<span class="msg-sender">${escapeHtml(msg.sender)}</span>` : ''}
      <div class="msg-bubble">${escapeHtml(msg.text)}</div>
      <span class="msg-meta">${formatTime(msg.ts)}</span>
    </div>`;
  return row;
}

function sendMessage() {
  if (!activeRoom) { showToast('בחר חדר קודם! 💬'); return; }
  const input = document.getElementById('message-input');
  const text  = input.value.trim();
  if (!text) return;
  socket.emit('send_message', { roomId: activeRoom, text });
  input.value = '';
  clearTypingIndicator();
}

function handleInputKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
}

function handleTyping() {
  if (!activeRoom) return;
  clearTimeout(typingTimeout);
  socket.emit('typing', { roomId: activeRoom });
  typingTimeout = setTimeout(() => {}, 2000);
}

function clearMyMessages() {
  showToast('מחיקת הודעות לא זמינה בשרת משותף 🔒');
}

// ─── TYPING INDICATOR ────────────────────────────────────────────────────────

function clearTypingIndicator() {
  document.getElementById('typing-indicator').classList.add('hidden');
}

// ─── ONLINE USERS ────────────────────────────────────────────────────────────

function renderOnlineUsers(users) {
  const list = document.getElementById('online-users-list');
  list.innerHTML = '';
  users.forEach(u => {
    const isMe = currentUser && u.username === currentUser.username;
    const li   = document.createElement('li');
    li.className = 'user-item';
    li.innerHTML = `
      <span class="uavatar">${escapeHtml(u.avatar || '😎')}</span>
      <div>
        <p class="uname">${escapeHtml(u.username)}${isMe ? ' <em style="font-size:10px;color:#7c3aed">(אתה)</em>' : ''}</p>
        <p class="uage">גיל ${u.age}</p>
      </div>`;
    list.appendChild(li);
  });
}

// ─── SIDEBAR ─────────────────────────────────────────────────────────────────

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('sidebar-overlay').classList.toggle('open');
}

function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebar-overlay').classList.remove('open');
}

// ─── TOAST ───────────────────────────────────────────────────────────────────

function showToast(msg) {
  let toast = document.getElementById('global-toast');
  if (!toast) {
    toast           = document.createElement('div');
    toast.id        = 'global-toast';
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2800);
}

// ─── UTILS ───────────────────────────────────────────────────────────────────

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTime(ts) {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
}


