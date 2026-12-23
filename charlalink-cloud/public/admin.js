const loginView = document.getElementById('login-view');
const adminView = document.getElementById('admin-view');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
const roomList = document.getElementById('room-list');
const roomCount = document.getElementById('room-count');
const roomTitle = document.getElementById('room-title');
const roomMeta = document.getElementById('room-meta');
const messageList = document.getElementById('message-list');
const messageSearch = document.getElementById('message-search');
const statusMessage = document.getElementById('status-message');
let selectedRoomId = null;
let currentMessages = [];

async function request(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'No se pudo completar la solicitud');
  return data;
}

function showAdmin() {
  loginView.classList.add('hidden');
  adminView.classList.remove('hidden');
  loadRooms();
}

async function checkSession() {
  try {
    const data = await request('/api/admin/session');
    if (!data.enabled) {
      loginError.textContent = 'El administrador no está configurado. Define ADMIN_PASSWORD en .env.';
    } else if (data.authenticated) {
      showAdmin();
    }
  } catch {
    loginError.textContent = 'No se pudo conectar con el servidor.';
  }
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  loginError.textContent = '';
  const password = document.getElementById('admin-password').value;
  try {
    await request('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password })
    });
    loginForm.reset();
    showAdmin();
  } catch (error) {
    loginError.textContent = error.message;
  }
});

document.getElementById('logout-button').addEventListener('click', async () => {
  try {
    await request('/api/admin/logout', { method: 'POST' });
  } finally {
    adminView.classList.add('hidden');
    loginView.classList.remove('hidden');
    roomList.replaceChildren();
    messageList.replaceChildren();
    selectedRoomId = null;
  }
});

document.getElementById('refresh-button').addEventListener('click', loadRooms);
messageSearch.addEventListener('input', renderMessages);

async function loadRooms() {
  try {
    const data = await request('/api/admin/rooms');
    roomCount.textContent = `${data.rooms.length} ${data.rooms.length === 1 ? 'sala' : 'salas'}`;
    roomList.replaceChildren();
    data.rooms.forEach((room) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `room-button${room.id === selectedRoomId ? ' active' : ''}`;
      button.addEventListener('click', () => loadRoom(room));

      const name = document.createElement('span');
      name.className = 'room-name';
      name.textContent = room.name || room.id;
      const details = document.createElement('span');
      details.className = 'room-details';
      const type = document.createElement('span');
      type.textContent = room.type === 'forum' ? 'Foro' : 'Sala';
      const count = document.createElement('span');
      count.textContent = `${room.messageCount} mensajes`;
      details.append(type, count);
      button.append(name, details);
      roomList.append(button);
    });

    if (selectedRoomId && !data.rooms.some((room) => room.id === selectedRoomId)) {
      selectedRoomId = null;
      currentMessages = [];
      messageList.replaceChildren();
      roomTitle.textContent = 'Selecciona una sala';
      messageSearch.disabled = true;
    }
    if (data.rooms.length === 0) {
      statusMessage.textContent = 'Todavía no hay salas registradas en esta ejecución.';
    }
  } catch (error) {
    if (error.message.includes('Sesión')) {
      adminView.classList.add('hidden');
      loginView.classList.remove('hidden');
    }
    roomCount.textContent = error.message;
  }
}

async function loadRoom(room) {
  selectedRoomId = room.id;
  roomTitle.textContent = room.name || room.id;
  roomMeta.textContent = `${room.id} · ${room.activeUsers} usuarios en línea · ${room.messageCount} mensajes`;
  messageSearch.disabled = false;
  messageSearch.value = '';
  statusMessage.textContent = 'Cargando historial…';
  roomList.querySelectorAll('.room-button').forEach((button) => {
    button.classList.toggle('active', button.querySelector('.room-name')?.textContent === roomTitle.textContent);
  });

  try {
    const data = await request(`/api/admin/rooms/${encodeURIComponent(room.id)}/messages?limit=1000`);
    if (selectedRoomId !== room.id) return;
    currentMessages = data.messages;
    statusMessage.textContent = data.total > data.messages.length
      ? `Mostrando los ${data.messages.length} mensajes más recientes de ${data.total}.`
      : `${data.total} mensajes en el historial.`;
    renderMessages();
  } catch (error) {
    statusMessage.textContent = error.message;
  }
}

function safeMediaUrl(value, allowAudioData = false) {
  if (typeof value !== 'string') return null;
  if (allowAudioData && /^data:audio\/[a-z0-9.+-]+;base64,/i.test(value)) return value;
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin === window.location.origin || url.protocol === 'https:') return url.href;
  } catch {
    return null;
  }
  return null;
}

function formatTimestamp(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
}

function renderMedia(message) {
  const wrapper = document.createElement('div');
  const fileType = message.fileType || '';
  const source = safeMediaUrl(message.audioUrl || message.fileUrl, message.type === 'voice');
  const label = document.createElement('p');
  label.className = 'media-label';
  label.textContent = message.fileName || (message.type === 'voice' ? 'Mensaje de voz' : 'Archivo compartido');
  wrapper.append(label);
  if (!source) {
    label.textContent += ' · URL multimedia no válida';
    return wrapper;
  }

  let media;
  if (message.type === 'voice' || fileType.startsWith('audio/')) {
    media = document.createElement('audio');
    media.className = 'media-audio';
    media.controls = true;
    media.preload = 'metadata';
  } else if (fileType.startsWith('video/')) {
    media = document.createElement('video');
    media.className = 'media-video';
    media.controls = true;
    media.preload = 'metadata';
  } else if (fileType.startsWith('image/')) {
    media = document.createElement('img');
    media.className = 'media-image';
    media.alt = message.fileName || 'Imagen compartida';
    media.loading = 'lazy';
  } else {
    media = document.createElement('a');
    media.className = 'media-link';
    media.href = source;
    media.target = '_blank';
    media.rel = 'noopener noreferrer';
    media.textContent = 'Abrir archivo';
  }
  media.src = source;
  wrapper.append(media);
  return wrapper;
}

function renderMessages() {
  messageList.replaceChildren();
  const query = messageSearch.value.trim().toLocaleLowerCase();
  const filtered = currentMessages.filter((message) => {
    const content = [message.username, message.message, message.fileName, message.fileType].join(' ').toLocaleLowerCase();
    return content.includes(query);
  });

  if (filtered.length === 0) {
    statusMessage.textContent = query ? 'No hay coincidencias.' : 'Esta sala no tiene mensajes.';
    return;
  }
  statusMessage.textContent = `${filtered.length} de ${currentMessages.length} mensajes mostrados.`;

  filtered.forEach((message) => {
    const item = document.createElement('article');
    item.className = 'message';
    item.dataset.type = message.type || 'text';

    const header = document.createElement('div');
    header.className = 'message-header';
    const username = document.createElement('span');
    username.className = 'message-user';
    username.textContent = message.username || 'Usuario';
    const timestamp = document.createElement('time');
    timestamp.className = 'message-time';
    timestamp.dateTime = message.timestamp || '';
    timestamp.textContent = formatTimestamp(message.timestamp);
    header.append(username, timestamp);
    item.append(header);

    if (message.type === 'voice' || message.type === 'file') {
      item.append(renderMedia(message));
    } else {
      const text = document.createElement('p');
      text.className = 'message-text';
      text.textContent = message.message || '';
      item.append(text);
    }
    messageList.append(item);
  });
}

checkSession();
window.setInterval(() => {
  if (!adminView.classList.contains('hidden')) loadRooms();
}, 15000);