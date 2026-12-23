const express = require('express');
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { Server } = require('socket.io');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const PORT = Number(process.env.PORT || 10000);
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
const BUCKET = process.env.SUPABASE_BUCKET || 'gac-chat-media';

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY');
  process.exit(1);
}

const authOptions = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
const authClient = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: authOptions });
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: false, maxHttpBufferSize: 1e6 });

app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const sessionLimit = new Map();
const joinAttempts = new Map();
const adminSessions = new Map();
const adminPassword = process.env.ADMIN_PASSWORD || '';
const adminSessionTtl = 8 * 60 * 60 * 1000;
const users = new Map();
const rooms = new Map();
const forums = new Map();

const availableAvatars = ['😀','😎','🤓','🥳','😈','👽','🤖','👻','🦊','🐱','🐶','🦁','🐸','🐵','🦄','🐲','🎃','👾','🤡','😺','🦉','🦋','🐢','🐙','🦑','🐳','🦈','🐘','🦒','🐧','🦩','🦚','🐬','🦔','🐿️','🌵','🍕','🍔','🌮','🍣','🍦','🎮','🎲','🎸','🎨','📚','💻','🔬','🚀','✈️','🏆','💎','🔥','⚡','🌟','🎯','🧠','💪','👑','🎭','🕶️','🧙','🧛','🧟','🧞','🧚','🦸','🥷','🧑‍🚀','👨‍🎤','👩‍🎨','🧑‍💻','👨‍🔬','🚴','🏄','🤸','⛷️','🏋️','🤺','🎣','🏊','🧗'];
const forumCategories = [
  { id: 'tech', name: '💻 Tecnología', icon: '💻', description: 'Programación, IA, hardware, software' },
  { id: 'gaming', name: '🎮 Gaming', icon: '🎮', description: 'Videojuegos, esports, consolas' },
  { id: 'science', name: '🔬 Ciencia', icon: '🔬', description: 'Descubrimientos, física, biología' },
  { id: 'art', name: '🎨 Arte y Diseño', icon: '🎨', description: 'Dibujo, pintura, diseño gráfico' },
  { id: 'music', name: '🎵 Música', icon: '🎵', description: 'Géneros, instrumentos, producción' },
  { id: 'movies', name: '🎬 Cine y Series', icon: '🎬', description: 'Películas, series, documentales' },
  { id: 'sports', name: '⚽ Deportes', icon: '⚽', description: 'Deportes y actividad física' },
  { id: 'food', name: '🍕 Gastronomía', icon: '🍕', description: 'Recetas, restaurantes, cocina' },
  { id: 'travel', name: '✈️ Viajes', icon: '✈️', description: 'Destinos, consejos, experiencias' },
  { id: 'random', name: '🎲 Random', icon: '🎲', description: 'Temas variados y libre debate' }
];

function cookieValue(header, name) {
  const match = new RegExp('(?:^|;\\s*)' + name + '=([^;]+)').exec(header || '');
  return match ? decodeURIComponent(match[1]) : null;
}
function encodeSession(session) {
  return Buffer.from(JSON.stringify({ access_token: session.access_token, refresh_token: session.refresh_token })).toString('base64url');
}
function decodeSession(raw) {
  try { return JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')); } catch { return null; }
}
function setSessionCookie(res, session) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', 'gac_session=' + encodeURIComponent(encodeSession(session)) + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000' + secure);
}
function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', 'gac_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure');
}
function makeUserClient() {
  return createClient(SUPABASE_URL, SUPABASE_KEY, { auth: authOptions });
}
async function contextFromCookie(cookieHeader) {
  const raw = cookieValue(cookieHeader, 'gac_session');
  const saved = raw && decodeSession(raw);
  if (!saved?.access_token || !saved?.refresh_token) return null;
  const sb = makeUserClient();
  const { data, error } = await sb.auth.setSession(saved);
  if (error || !data.session || !data.user) return null;
  return { sb, user: data.user, session: data.session };
}
async function requireSession(req, res, next) {
  try {
    const ctx = await contextFromCookie(req.headers.cookie);
    if (!ctx) return res.status(401).json({ error: 'Sesión vencida. Recargá la página.' });
    req.sb = ctx.sb;
    req.user = ctx.user;
    if (ctx.session.access_token !== decodeSession(cookieValue(req.headers.cookie, 'gac_session'))?.access_token) {
      setSessionCookie(res, ctx.session);
    }
    next();
  } catch (error) {
    console.error('session middleware:', error.message);
    res.status(401).json({ error: 'No se pudo validar la sesión' });
  }
}
function generateRoomId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < 8; i++) result += chars.charAt(crypto.randomInt(chars.length));
  return result;
}
function randomColor() {
  const colors = ['#e74c3c','#c0392b','#e67e22','#d35400','#f39c12','#f1c40f','#2ecc71','#27ae60','#3498db','#2980b9','#9b59b6','#8e44ad','#1abc9c','#16a085','#e91e63','#ff5722'];
  return colors[crypto.randomInt(colors.length)];
}
function cleanName(value, max = 24) {
  return String(value || '').replace(/[<>\\u0000-\\u001f]/g, '').trim().slice(0, max) || 'Invitado';
}
function allowJoinAttempt(socket) {
  const ip = socket.handshake.address || 'unknown';
  const now = Date.now();
  const entry = joinAttempts.get(ip) || { start: now, count: 0 };
  if (now - entry.start > 60 * 1000) { entry.start = now; entry.count = 0; }
  entry.count += 1;
  joinAttempts.set(ip, entry);
  return entry.count <= 20;
}
function roomError(socket, message) {
  socket.emit('room error', { error: message || 'No se pudo completar la operación' });
}
function toClientMessage(row, signedUrl) {
  const type = row.message_type;
  return {
    id: row.id,
    username: row.username,
    color: row.user_color,
    message: row.content || '',
    timestamp: row.created_at,
    type,
    audioUrl: type === 'voice' ? signedUrl : undefined,
    duration: row.audio_duration || undefined,
    fileUrl: type === 'file' ? signedUrl : undefined,
    fileName: row.file_name || undefined,
    fileSize: row.file_size || undefined,
    fileType: row.file_type || undefined
  };
}
async function signedMessage(row, sb) {
  if (!row.file_url) return toClientMessage(row, null);
  const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(row.file_url, 3600);
  return toClientMessage(row, error ? null : data.signedUrl);
}
async function loadHistory(sb, roomId) {
  const { data, error } = await sb.from('gac_chat_messages').select('*').eq('room_id', roomId).order('created_at', { ascending: true }).limit(300);
  if (error) throw error;
  return Promise.all((data || []).map(row => signedMessage(row, sb)));
}
async function saveMessage(socket, payload) {
  const user = socket.data.user;
  const roomId = socket.data.currentRoom;
  if (!roomId || !user) return null;
  const username = cleanName(socket.data.username);
  const row = {
    room_id: roomId,
    user_id: user.id,
    username,
    user_color: socket.data.userColor || '#e74c3c',
    message_type: payload.message_type,
    content: payload.content || null,
    file_url: payload.file_url || null,
    file_name: payload.file_name || null,
    file_size: payload.file_size || null,
    file_type: payload.file_type || null,
    audio_duration: payload.audio_duration || null
  };
  const { data, error } = await socket.data.sb.from('gac_chat_messages').insert(row).select('*').single();
  if (error) throw error;
  return signedMessage(data, socket.data.sb);
}
async function updateRoomUsers(roomId) {
  const room = rooms.get(roomId);
  if (!room) return;
  const list = [...room.users].map(id => users.get(id)).filter(Boolean).map(u => ({ id: u.id, username: u.username, color: u.color }));
  io.to(roomId).emit('users update', list);
}
async function addMember(sb, roomId, userId, username, color, role = 'member') {
  const { error } = await sb.from('gac_chat_members').upsert({
    room_id: roomId, user_id: userId, username, user_color: color, role
  }, { onConflict: 'room_id,user_id' });
  if (error) throw error;
}
async function enterRoom(socket, roomId, roomName, username, color) {
  const user = socket.data.user;
  const { error: memberUpdateError } = await socket.data.sb.from('gac_chat_members').update({ username, user_color: color }).eq('room_id', roomId).eq('user_id', user.id);
  if (memberUpdateError) throw memberUpdateError;
  socket.data.currentRoom = roomId;
  socket.data.username = username;
  socket.data.userColor = color;
  if (!rooms.has(roomId)) rooms.set(roomId, { id: roomId, name: roomName, users: new Set(), createdAt: new Date().toISOString() });
  const room = rooms.get(roomId);
  room.name = roomName;
  room.users.add(socket.id);
  users.set(socket.id, { id: socket.id, username, color, roomId });
  socket.join(roomId);
  await socket.data.sb.from('gac_chat_presence').insert({
    socket_id: socket.id, room_id: roomId, user_id: user.id, username, user_color: color, is_online: true
  });
  await updateRoomUsers(roomId);
}
function ipLimit(req, res, next) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const record = sessionLimit.get(ip) || { start: now, count: 0 };
  if (now - record.start > 10 * 60 * 1000) { record.start = now; record.count = 0; }
  record.count += 1;
  sessionLimit.set(ip, record);
  if (record.count > 18) return res.status(429).json({ error: 'Demasiados intentos. Probá de nuevo en unos minutos.' });
  next();
}

app.get('/healthz', (req, res) => res.json({ ok: true, service: 'gusty-charlalink-cloud', persistence: 'supabase' }));
app.get('/api/health', (req, res) => res.json({ ok: true }));

app.post('/api/session', ipLimit, async (req, res) => {
  try {
    const existing = await contextFromCookie(req.headers.cookie);
    if (existing) {
      setSessionCookie(res, existing.session);
      return res.json({ ok: true, userId: existing.user.id });
    }
    const { data, error } = await authClient.auth.signInAnonymously({ options: { data: { app: 'gusty-charlalink' } } });
    if (error || !data.session || !data.user) {
      console.error('anonymous sign-in:', error?.message);
      return res.status(503).json({ error: 'La autenticación anónima no está habilitada en Supabase.' });
    }
    setSessionCookie(res, data.session);
    res.json({ ok: true, userId: data.user.id });
  } catch (error) {
    console.error('session create:', error.message);
    res.status(500).json({ error: 'No se pudo iniciar la sesión' });
  }
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /\\.(jpe?g|png|gif|mp4|webm|mp3|wav|ogg|pdf|docx?|zip|rar)$/i;
    if (allowed.test(file.originalname) || /^(image|video|audio)\\//.test(file.mimetype) || ['application/pdf','application/zip','application/x-rar-compressed'].includes(file.mimetype)) return cb(null, true);
    cb(new Error('Tipo de archivo no permitido'));
  }
});

app.post('/upload', requireSession, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No se subió ningún archivo' });
    const roomId = String(req.body.roomId || '').toUpperCase();
    if (!roomId) return res.status(400).json({ error: 'Falta la sala de destino' });
    const { data: membership, error: memberError } = await req.sb.from('gac_chat_members').select('room_id').eq('room_id', roomId).eq('user_id', req.user.id).maybeSingle();
    if (memberError || !membership) return res.status(403).json({ error: 'No pertenecés a esa sala' });
    const safeName = path.basename(req.file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
    const objectPath = roomId + '/' + crypto.randomUUID() + '-' + safeName;
    const { error } = await req.sb.storage.from(BUCKET).upload(objectPath, req.file.buffer, { contentType: req.file.mimetype, upsert: false });
    if (error) throw error;
    const { data: signed, error: signError } = await req.sb.storage.from(BUCKET).createSignedUrl(objectPath, 3600);
    if (signError) throw signError;
    res.json({ success: true, filename: objectPath, originalName: req.file.originalname, size: req.file.size, mimetype: req.file.mimetype, filePath: objectPath, fileUrl: signed.signedUrl });
  } catch (error) {
    console.error('upload:', error.message);
    res.status(500).json({ error: 'No se pudo guardar el archivo' });
  }
});

app.post('/generate-image', async (req, res) => {
  const { prompt, model, width, height, negativePrompt, style } = req.body || {};
  if (!prompt) return res.status(400).json({ error: 'Prompt requerido' });
  const apiKey = process.env.VENICE_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'VENICE_API_KEY no está configurada' });
  try {
    const response = await fetch((process.env.VENICE_API_URL || 'https://api.venice.ai/api/v1') + '/image/generate', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: model || 'flux-dev', prompt: style ? prompt + ', ' + style : prompt, negative_prompt: negativePrompt || '', width: width || 1024, height: height || 1024, steps: 30, cfg_scale: 7.5 })
    });
    if (!response.ok) throw new Error('Venice respondió HTTP ' + response.status);
    const data = await response.json();
    res.json({ success: true, imageUrl: data.image || data.url, prompt });
  } catch (error) {
    console.error('Venice:', error.message);
    res.status(502).json({ error: 'No se pudo generar la imagen' });
  }
});
app.get('/venice-models', (req, res) => res.json({ models: [
  { id: 'flux-dev', name: 'Flux Dev' }, { id: 'flux-dev-uncensored', name: 'Flux Dev Uncensored' },
  { id: 'qwen-turbo', name: 'Qwen Turbo' }, { id: 'sd3.5', name: 'Stable Diffusion 3.5' }
]}));

app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
function getAdminToken(req) {
  return cookieValue(req.headers.cookie, 'chat_admin_session');
}
function requireAdmin(req, res, next) {
  const token = getAdminToken(req);
  const expiresAt = token && adminSessions.get(token);
  if (!expiresAt || expiresAt <= Date.now()) return res.status(401).json({ error: 'Sesión administrativa requerida' });
  next();
}
app.get('/api/admin/session', (req, res) => {
  const token = getAdminToken(req);
  const expiresAt = token && adminSessions.get(token);
  res.json({ enabled: Boolean(adminPassword), authenticated: Boolean(expiresAt && expiresAt > Date.now()) });
});
app.post('/api/admin/login', (req, res) => {
  if (!adminPassword) return res.status(503).json({ error: 'La consola administrativa no está configurada' });
  const supplied = String(req.body?.password || '');
  const expectedHash = crypto.createHash('sha256').update(adminPassword).digest();
  const suppliedHash = crypto.createHash('sha256').update(supplied).digest();
  if (!crypto.timingSafeEqual(expectedHash, suppliedHash)) return res.status(401).json({ error: 'Contraseña incorrecta' });
  const token = crypto.randomBytes(32).toString('hex');
  adminSessions.set(token, Date.now() + adminSessionTtl);
  res.setHeader('Set-Cookie', 'chat_admin_session=' + token + '; Path=/api/admin; HttpOnly; SameSite=Strict; Secure; Max-Age=' + (adminSessionTtl / 1000));
  res.json({ authenticated: true });
});
app.post('/api/admin/logout', requireAdmin, (req, res) => {
  adminSessions.delete(getAdminToken(req));
  res.setHeader('Set-Cookie', 'chat_admin_session=; Path=/api/admin; HttpOnly; SameSite=Strict; Secure; Max-Age=0');
  res.json({ authenticated: false });
});
app.get('/api/admin/rooms', requireAdmin, (req, res) => res.status(501).json({ error: 'La consola global se habilitará con rol administrativo dedicado.' }));
app.get('/api/admin/rooms/:roomId/messages', requireAdmin, (req, res) => res.status(501).json({ error: 'La consola global se habilitará con rol administrativo dedicado.' }));

app.use('/api', requireSession);
app.get('/api/profile/:username', async (req, res) => {
  const { data, error } = await req.sb.from('gac_chat_profiles').select('username,avatar,bio,status,created_at,updated_at').ilike('username', req.params.username).maybeSingle();
  if (error) return res.status(500).json({ success: false, error: 'No se pudo consultar el perfil' });
  res.json(data ? { success: true, profile: data } : { success: false, error: 'Perfil no encontrado' });
});
app.post('/api/profile', async (req, res) => {
  const username = cleanName(req.body.username);
  const { data, error } = await req.sb.from('gac_chat_profiles').upsert({
    user_id: req.user.id, username, avatar: req.body.avatar || '😀', bio: String(req.body.bio || '').slice(0, 160), status: req.body.status || 'online'
  }, { onConflict: 'user_id' }).select().single();
  if (error) return res.status(400).json({ error: error.code === '23505' ? 'Ese nombre ya está en uso' : 'No se pudo guardar el perfil' });
  res.json({ success: true, profile: data });
});
app.get('/api/profiles', async (req, res) => {
  const { data, error } = await req.sb.from('gac_chat_profiles').select('username,avatar,bio,status,created_at').order('updated_at', { ascending: false }).limit(100);
  if (error) return res.status(500).json({ success: false, error: 'No se pudieron cargar los perfiles' });
  res.json({ success: true, profiles: data || [] });
});
app.get('/api/avatars', (req, res) => res.json({ success: true, avatars: availableAvatars }));
app.get('/api/forums/categories', (req, res) => res.json({ success: true, categories: forumCategories }));
app.get('/api/forums/category/:categoryId', async (req, res) => {
  const { data, error } = await req.sb.from('gac_chat_forums').select('*').eq('category', req.params.categoryId).order('created_at', { ascending: false });
  if (error) return res.status(500).json({ success: false, error: 'No se pudieron cargar los foros' });
  res.json({ success: true, forums: data || [] });
});
app.get('/api/forums', async (req, res) => {
  const { data, error } = await req.sb.from('gac_chat_forums').select('*').order('created_at', { ascending: false });
  if (error) return res.status(500).json({ success: false, error: 'No se pudieron cargar los foros' });
  res.json({ success: true, forums: data || [] });
});
app.get('/api/forums/:forumId', async (req, res) => {
  const { data, error } = await req.sb.from('gac_chat_forums').select('*').eq('id', req.params.forumId).maybeSingle();
  if (error || !data) return res.status(404).json({ success: false, error: 'Foro no encontrado' });
  res.json({ success: true, forum: data });
});
app.post('/api/forums', async (req, res) => {
  try {
    const name = cleanName(req.body.name, 80);
    const category = String(req.body.category || '');
    if (!forumCategories.some(c => c.id === category)) return res.status(400).json({ error: 'Categoría inválida' });
    const id = generateRoomId();
    const { error: roomErrorDb } = await req.sb.from('gac_chat_rooms').insert({ id, name: '[Foro] ' + name, created_by: req.user.id, is_forum: true });
    if (roomErrorDb) throw roomErrorDb;
    const { error: memberError } = await req.sb.from('gac_chat_members').insert({ room_id: id, user_id: req.user.id, username: cleanName(req.body.createdBy), role: 'owner' });
    if (memberError) throw memberError;
    const { data, error } = await req.sb.from('gac_chat_forums').insert({ id, room_id: id, name, description: String(req.body.description || '').slice(0, 500), category, created_by: req.user.id, created_by_name: cleanName(req.body.createdBy) }).select().single();
    if (error) throw error;
    res.json({ success: true, forum: data });
  } catch (error) {
    console.error('create forum:', error.message);
    res.status(500).json({ error: 'No se pudo crear el foro' });
  }
});
app.post('/api/forums/:forumId/join', async (req, res) => {
  const { data: forum, error } = await req.sb.from('gac_chat_forums').select('*').eq('id', req.params.forumId).maybeSingle();
  if (error || !forum) return res.status(404).json({ error: 'Foro no encontrado' });
  const { error: joinError } = await req.sb.rpc('gac_join_chat_room', { p_room_id: forum.room_id });
  if (joinError) return res.status(400).json({ error: 'No se pudo entrar al foro' });
  res.json({ success: true, forum });
});
app.get('/api/forums/:forumId/messages', async (req, res) => {
  const { data: forum, error: forumError } = await req.sb.from('gac_chat_forums').select('room_id').eq('id', req.params.forumId).maybeSingle();
  if (forumError || !forum) return res.status(404).json({ error: 'Foro no encontrado' });
  try {
    const messages = await loadHistory(req.sb, forum.room_id);
    res.json({ success: true, messages });
  } catch {
    res.status(403).json({ error: 'Tenés que unirte al foro para ver los mensajes' });
  }
});

io.on('connection', async (socket) => {
  try {
    const ctx = await contextFromCookie(socket.handshake.headers.cookie);
    if (!ctx) { socket.disconnect(true); return; }
    socket.data.sb = ctx.sb;
    socket.data.user = ctx.user;
    socket.data.currentRoom = null;
    console.log('socket connected:', socket.id);

    socket.on('create room', async (data = {}) => {
      try {
        const username = cleanName(data.username);
        const color = randomColor();
        let roomId = generateRoomId();
        let inserted = false;
        for (let attempt = 0; attempt < 5 && !inserted; attempt++) {
          const { error } = await socket.data.sb.from('gac_chat_rooms').insert({ id: roomId, name: cleanName(data.roomName, 60) || 'Sala sin nombre', created_by: socket.data.user.id }).select().single();
          if (!error) inserted = true;
          else if (error.code === '23505') roomId = generateRoomId();
          else throw error;
        }
        if (!inserted) throw new Error('No se pudo generar un código de sala');
        await addMember(socket.data.sb, roomId, socket.data.user.id, username, color, 'owner');
        await enterRoom(socket, roomId, cleanName(data.roomName, 60) || 'Sala sin nombre', username, color);
        socket.emit('room created', { roomId, roomName: cleanName(data.roomName, 60) || 'Sala sin nombre', username });
      } catch (error) { console.error('create room:', error.message); roomError(socket, 'No se pudo crear la sala'); }
    });

    socket.on('join room', async (data = {}) => {
      try {
        const roomId = String(data.roomId || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (roomId.length !== 8) return roomError(socket, 'El código debe tener 8 caracteres');
        if (!allowJoinAttempt(socket)) return roomError(socket, 'Demasiados intentos. Esperá un minuto y probá de nuevo.');
        const { data: room, error } = await socket.data.sb.rpc('gac_join_chat_room', { p_room_id: roomId });
        if (error || !room?.length) return roomError(socket, 'La sala no existe o el código no es válido');
        const username = cleanName(data.username);
        const color = randomColor();
        await enterRoom(socket, roomId, room[0].room_name, username, color);
        socket.emit('room joined', { roomId, roomName: room[0].room_name, username });
        socket.emit('message history', await loadHistory(socket.data.sb, roomId));
      } catch (error) { console.error('join room:', error.message); roomError(socket, 'No se pudo entrar a la sala'); }
    });

    socket.on('chat message', async (data = {}) => {
      try {
        const message = String(data.message || '').trim().slice(0, 8000);
        if (!message) return;
        const msg = await saveMessage(socket, { message_type: 'text', content: message });
        if (msg) io.to(socket.data.currentRoom).emit('chat message', msg);
      } catch (error) { console.error('chat message:', error.message); roomError(socket, 'No se pudo guardar el mensaje'); }
    });
    socket.on('voice message', async (data = {}) => {
      try {
        if (!data.filePath) return roomError(socket, 'El audio debe subirse primero');
        const msg = await saveMessage(socket, { message_type: 'voice', file_url: data.filePath, audio_duration: Number(data.duration) || 0 });
        if (msg) io.to(socket.data.currentRoom).emit('voice message', msg);
      } catch (error) { console.error('voice message:', error.message); roomError(socket, 'No se pudo guardar el audio'); }
    });
    socket.on('file shared', async (data = {}) => {
      try {
        if (!data.filePath) return roomError(socket, 'El archivo debe subirse primero');
        const msg = await saveMessage(socket, { message_type: 'file', file_url: data.filePath, file_name: String(data.fileName || '').slice(0, 180), file_size: Number(data.fileSize) || 0, file_type: String(data.fileType || '').slice(0, 100) });
        if (msg) io.to(socket.data.currentRoom).emit('file shared', msg);
      } catch (error) { console.error('file shared:', error.message); roomError(socket, 'No se pudo guardar el archivo'); }
    });

    socket.on('typing', data => { const u = users.get(socket.id); if (u && socket.data.currentRoom) socket.to(socket.data.currentRoom).emit('typing', { username: u.username, isTyping: Boolean(data?.isTyping) }); });
    socket.on('screen share started', () => { const u = users.get(socket.id); if (u && socket.data.currentRoom) socket.to(socket.data.currentRoom).emit('screen share started', { userId: socket.id, username: u.username }); });
    socket.on('screen share stopped', () => { if (socket.data.currentRoom) socket.to(socket.data.currentRoom).emit('screen share stopped', { userId: socket.id }); });
    socket.on('webrtc offer', data => { if (data?.target) socket.to(data.target).emit('webrtc offer', { sender: socket.id, offer: data.offer }); });
    socket.on('webrtc answer', data => { if (data?.target) socket.to(data.target).emit('webrtc answer', { sender: socket.id, answer: data.answer }); });
    socket.on('webrtc ice candidate', data => { if (data?.target) socket.to(data.target).emit('webrtc ice candidate', { sender: socket.id, candidate: data.candidate }); });
    socket.on('mute toggled', data => { const u = users.get(socket.id); if (u && socket.data.currentRoom) socket.to(socket.data.currentRoom).emit('mute toggled', { username: u.username, isMuted: Boolean(data?.isMuted) }); });

    socket.on('update profile', async data => {
      try {
        const username = cleanName(data?.username);
        const { data: profile, error } = await socket.data.sb.from('gac_chat_profiles').upsert({
          user_id: socket.data.user.id, username, avatar: data?.avatar || '😀', bio: String(data?.bio || '').slice(0, 160), status: data?.status || 'online'
        }, { onConflict: 'user_id' }).select().single();
        if (error) throw error;
        socket.emit('profile updated', profile);
      } catch (error) { console.error('update profile:', error.message); roomError(socket, 'No se pudo guardar el perfil'); }
    });
    socket.on('get profile', async data => {
      const { data: profile } = await socket.data.sb.from('gac_chat_profiles').select('username,avatar,bio,status').ilike('username', String(data?.username || '')).maybeSingle();
      socket.emit('profile data', profile || null);
    });
    socket.on('get avatars', () => socket.emit('avatars list', availableAvatars));
    socket.on('get forum categories', () => socket.emit('forum categories', forumCategories));
    socket.on('get forums', async data => {
      let query = socket.data.sb.from('gac_chat_forums').select('*').order('created_at', { ascending: false }).limit(100);
      if (data?.category) query = query.eq('category', data.category);
      const { data: list, error } = await query;
      if (error) return roomError(socket, 'No se pudieron cargar los foros');
      socket.emit('forums list', list || []);
    });
    socket.on('get forum', async data => {
      const { data: forum } = await socket.data.sb.from('gac_chat_forums').select('*').eq('id', data?.forumId).maybeSingle();
      if (!forum) return roomError(socket, 'Foro no encontrado');
      const { data: members } = await socket.data.sb.from('gac_chat_members').select('username').eq('room_id', forum.room_id);
      socket.emit('forum data', { ...forum, members: (members || []).map(m => m.username) });
    });
    socket.on('create forum', async data => {
      try {
        const name = cleanName(data?.name, 80);
        const category = String(data?.category || '');
        if (!name || !forumCategories.some(c => c.id === category)) return roomError(socket, 'Nombre y categoría válidos requeridos');
        const id = generateRoomId();
        const username = cleanName(data?.createdBy);
        const color = randomColor();
        const { error: roomErrorDb } = await socket.data.sb.from('gac_chat_rooms').insert({ id, name: '[Foro] ' + name, created_by: socket.data.user.id, is_forum: true });
        if (roomErrorDb) throw roomErrorDb;
        await addMember(socket.data.sb, id, socket.data.user.id, username, color, 'owner');
        const { data: forum, error } = await socket.data.sb.from('gac_chat_forums').insert({ id, room_id: id, name, description: String(data?.description || '').slice(0, 500), category, created_by: socket.data.user.id, created_by_name: username }).select().single();
        if (error) throw error;
        forums.set(id, forum);
        await enterRoom(socket, id, '[Foro] ' + name, username, color);
        socket.emit('forum created', { forum: { ...forum, members: [username] } });
        socket.emit('forum joined', { forumId: id, forumName: name, category, forum });
      } catch (error) { console.error('create forum:', error.message); roomError(socket, 'No se pudo crear el foro'); }
    });
    socket.on('join forum', async data => {
      try {
        const { data: forum, error } = await socket.data.sb.from('gac_chat_forums').select('*').eq('id', data?.forumId).maybeSingle();
        if (error || !forum) return roomError(socket, 'Foro no encontrado');
        const { data: room, error: joinError } = await socket.data.sb.rpc('gac_join_chat_room', { p_room_id: forum.room_id });
        if (joinError || !room?.length) return roomError(socket, 'No se pudo entrar al foro');
        const username = cleanName(data?.username);
        const color = randomColor();
        await enterRoom(socket, forum.room_id, '[Foro] ' + forum.name, username, color);
        socket.emit('message history', await loadHistory(socket.data.sb, forum.room_id));
        const { data: members } = await socket.data.sb.from('gac_chat_members').select('username').eq('room_id', forum.room_id);
        socket.emit('forum joined', { forumId: forum.id, forumName: forum.name, category: forum.category, forum: { ...forum, members: (members || []).map(m => m.username) } });
      } catch (error) { console.error('join forum:', error.message); roomError(socket, 'No se pudo entrar al foro'); }
    });
    socket.on('forum message', async data => {
      try {
        const msg = await saveMessage(socket, { message_type: 'text', content: String(data?.message || '').trim().slice(0, 8000) });
        if (msg) io.to(socket.data.currentRoom).emit('forum message', { ...msg, forumId: socket.data.currentRoom });
      } catch (error) { console.error('forum message:', error.message); roomError(socket, 'No se pudo guardar el mensaje del foro'); }
    });

    socket.on('disconnect', async () => {
      const currentRoom = socket.data.currentRoom;
      const user = users.get(socket.id);
      if (currentRoom && user) {
        const room = rooms.get(currentRoom);
        if (room) { room.users.delete(socket.id); await updateRoomUsers(currentRoom); }
        await socket.data.sb.from('gac_chat_presence').update({ is_online: false, last_seen: new Date().toISOString() }).eq('socket_id', socket.id);
        socket.to(currentRoom).emit('user left', { username: user.username, message: user.username + ' salió del chat' });
      }
      users.delete(socket.id);
    });
  } catch (error) {
    console.error('socket auth:', error.message);
    socket.disconnect(true);
  }
});

server.listen(PORT, '0.0.0.0', () => console.log('GUSTY CharlaLink Cloud listening on ' + PORT));
