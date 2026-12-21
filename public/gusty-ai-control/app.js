(() => {
  const $ = (id) => document.getElementById(id);
  const authPanel = $('authPanel'), appPanel = $('appPanel'), authForm = $('authForm');
  const authTitle = $('authTitle'), authDescription = $('authDescription'), authSubmit = $('authSubmit');
  const authError = $('authError'), passwordInput = $('passwordInput');
  const connectionState = $('connectionState'), providerSelect = $('providerSelect');
  const messagesEl = $('messages'), messageForm = $('messageForm'), messageInput = $('messageInput');
  const micButton = $('micButton'), stopButton = $('stopButton'), muteButton = $('muteButton');
  const voiceStatus = $('voiceStatus'), interimText = $('interimText'), voiceCard = document.querySelector('.voice-card');
  let token = null, providers = [], selectedProvider = null, history = [];
  let recognition = null, listening = false, speakingEnabled = true, currentController = null;
  let installPrompt = null;

  const authHeaders = () => token ? { Authorization: 'Bearer ' + token } : {};
  async function api(path, options = {}) {
    const response = await fetch(path, { ...options, headers: { 'Content-Type': 'application/json', ...authHeaders(), ...(options.headers || {}) } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Error HTTP ' + response.status);
    return data;
  }
  function setConnection(online, label) {
    connectionState.className = 'status-pill ' + (online ? 'online' : 'offline');
    connectionState.innerHTML = '<i></i> ' + label;
  }
  function showAuth(firstRun) {
    authPanel.classList.remove('hidden'); appPanel.classList.add('hidden');
    authTitle.textContent = firstRun ? 'Crear acceso seguro' : 'Conectar con GUSTY';
    authDescription.textContent = firstRun ? 'Configurá la contraseña inicial de la consola. Guardala en un lugar seguro.' : 'Ingresá la contraseña de la consola para iniciar una sesión segura.';
    authSubmit.textContent = firstRun ? 'Crear acceso' : 'Conectar';
    passwordInput.autocomplete = firstRun ? 'new-password' : 'current-password';
    authForm.dataset.mode = firstRun ? 'setup' : 'login';
  }
  function addMessage(role, text) {
    const empty = messagesEl.querySelector('.empty-state'); if (empty) empty.remove();
    const node = document.createElement('article'); node.className = 'message ' + role;
    const who = document.createElement('span'); who.className = 'who'; who.textContent = role === 'user' ? 'VOS' : 'GUSTY';
    const body = document.createElement('span'); body.textContent = text;
    node.append(who, body); messagesEl.append(node); messagesEl.scrollTop = messagesEl.scrollHeight;
    return body;
  }
  function setVoiceState(state, text) {
    voiceStatus.textContent = text;
    voiceCard.classList.toggle('listening', state === 'listening');
    voiceCard.classList.toggle('is-speaking', state === 'speaking');
    micButton.setAttribute('aria-label', state === 'listening' ? 'Escuchando' : 'Empezar a hablar');
  }
  function speak(text) {
    if (!speakingEnabled || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'es-AR'; utterance.rate = 0.98; utterance.pitch = 1.02;
    const voices = window.speechSynthesis.getVoices();
    const voice = voices.find(v => /es-AR/i.test(v.lang)) || voices.find(v => /^es[-_]/i.test(v.lang));
    if (voice) utterance.voice = voice;
    utterance.onstart = () => setVoiceState('speaking', 'GUSTY ESTÁ HABLANDO');
    utterance.onend = () => setVoiceState('idle', 'TOCÁ EL MICRÓFONO PARA HABLAR');
    utterance.onerror = () => setVoiceState('idle', 'TOCÁ EL MICRÓFONO PARA HABLAR');
    window.speechSynthesis.speak(utterance);
  }
  function stopListening() {
    if (recognition && listening) recognition.stop();
    listening = false; stopButton.disabled = true;
    voiceCard.classList.remove('listening');
  }
  function setupRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { setVoiceState('idle', 'DICTADO NO DISPONIBLE · ESCRIBÍ ABAJO'); return false; }
    recognition = new SpeechRecognition(); recognition.lang = 'es-AR'; recognition.continuous = false; recognition.interimResults = true; recognition.maxAlternatives = 1;
    recognition.onstart = () => { listening = true; stopButton.disabled = false; interimText.textContent = 'Te escucho…'; setVoiceState('listening', 'ESCUCHANDO · HABLÁ AHORA'); };
    recognition.onresult = (event) => {
      let finalText = '', interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += transcript; else interim += transcript;
      }
      interimText.textContent = interim || finalText || 'Te escucho…';
      if (finalText.trim()) { messageInput.value = finalText.trim(); stopListening(); void sendMessage(finalText.trim()); }
    };
    recognition.onerror = (event) => { stopListening(); setVoiceState('idle', event.error === 'not-allowed' ? 'PERMITÍ EL MICRÓFONO EN EL NAVEGADOR' : 'NO PUDE ESCUCHAR · INTENTÁ OTRA VEZ'); };
    recognition.onend = () => { listening = false; stopButton.disabled = true; if (!voiceCard.classList.contains('is-speaking')) setVoiceState('idle', 'TOCÁ EL MICRÓFONO PARA HABLAR'); };
    return true;
  }
  async function loadProviders() {
    const result = await api('/api/chat/providers');
    providers = (result.providers || []).filter(p => p.configured && !p.isMock);
    providerSelect.innerHTML = '';
    if (!providers.length) {
      const option = document.createElement('option'); option.textContent = 'Sin proveedor real configurado'; option.value = ''; providerSelect.append(option);
      selectedProvider = null; $('providerHint').textContent = 'Configurá Ollama u otro proveedor real en la consola principal. No se usarán respuestas MOCK.';
      return;
    }
    providers.forEach(p => { const option = document.createElement('option'); option.value = p.id; option.textContent = p.name + ' · ' + p.defaultModel; providerSelect.append(option); });
    selectedProvider = providers[0]; providerSelect.value = selectedProvider.id;
    $('providerHint').textContent = 'Se muestran únicamente proveedores reales configurados.';
  }
  function parseSseBlock(block, onDelta) {
    let eventName = 'message', dataLine = '';
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) eventName = line.slice(6).trim();
      if (line.startsWith('data:')) dataLine += line.slice(5).trim();
    }
    if (!dataLine) return null;
    const data = JSON.parse(dataLine);
    if (eventName === 'delta' && typeof data.text === 'string') onDelta(data.text);
    if (eventName === 'error') throw new Error(data.message || 'Error del proveedor.');
    if (eventName === 'cancelled') throw new Error(data.message || 'Respuesta cancelada.');
    return eventName === 'done' ? data : null;
  }
  async function sendMessage(raw) {
    const text = (raw || '').trim(); if (!text || currentController) return;
    if (!selectedProvider) { addMessage('assistant', 'Todavía no hay un proveedor de IA real configurado. Entrá a la consola principal, configurá Ollama u otro proveedor y volvé a intentar.'); return; }
    messageInput.value = ''; interimText.textContent = 'Procesando tu mensaje…';
    addMessage('user', text); history.push({ role: 'user', content: text });
    const answerNode = addMessage('assistant', 'Conectando…');
    const controller = new AbortController(); currentController = controller;
    const systemPrompt = [
      'Sos GUSTY AI CONTROL, una asistente mujer adulta argentina que habla español rioplatense natural, cálido, claro y directo.',
      'Tu función es coordinar y supervisar agentes para ayudar al usuario a administrar sus sistemas.',
      'No afirmes que ejecutaste acciones, accediste a la VPS, revisaste servicios o hablaste con agentes si esta solicitud no fue realizada por una herramienta real.',
      'En esta primera versión solo tenés acceso al chat del proveedor configurado; no tenés herramientas de ejecución de VPS ni conexión al agente Telegram.',
      'Cuando te pidan una operación sobre sistemas, explicá esta limitación con claridad y ayudá a preparar el siguiente paso sin inventar resultados.',
      'Priorizá respuestas breves, conversacionales y aptas para ser leídas en voz alta.'
    ].join('\n');
    let collected = '';
    try {
      const response = await fetch('/api/chat/completions', {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          providerId: selectedProvider.id, model: selectedProvider.defaultModel,
          personaName: 'GUSTY AI CONTROL', systemPrompt, contextNotes: 'Interfaz móvil GUSTY AI CONTROL. Voz prioritaria.',
          temperature: 0.65, maxTokens: 700, adultModeRequested: false,
          messages: history.slice(-16), stream: true
        }), signal: controller.signal
      });
      if (!response.ok || !response.body) { const data = await response.json().catch(() => ({})); throw new Error(data.error || 'No se pudo iniciar la conversación.'); }
      const reader = response.body.getReader(), decoder = new TextDecoder(); let buffer = '', meta = null;
      while (true) {
        const { value, done } = await reader.read(); if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split('\n\n'); buffer = blocks.pop() || '';
        for (const block of blocks) { const result = parseSseBlock(block, delta => { collected += delta; answerNode.textContent = collected; }); if (result) meta = result; }
      }
      if (!collected && meta && meta.content) collected = meta.content;
      if (!collected) throw new Error('El proveedor terminó sin devolver texto.');
      answerNode.textContent = collected; history.push({ role: 'assistant', content: collected });
      interimText.textContent = 'Respuesta recibida.';
      speak(collected);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error desconocido.';
      answerNode.textContent = 'No pude completar la respuesta: ' + message;
      if (history[history.length - 1]?.role === 'user') history.pop();
      setVoiceState('idle', 'NO SE PUDO COMPLETAR · REINTENTÁ');
    } finally { currentController = null; }
  }
  async function boot() {
    try {
      const status = await fetch('/api/auth/status').then(r => r.json());
      if (status.needsFirstRunSetup) { showAuth(true); setConnection(false, 'CONFIGURAR'); }
      else { showAuth(false); setConnection(false, 'INICIAR SESIÓN'); }
    } catch (error) { showAuth(false); authError.textContent = 'No se pudo contactar el servidor de la consola. Abrí esta app desde el mismo dominio del backend.'; setConnection(false, 'SIN SERVIDOR'); }
  }
  authForm.addEventListener('submit', async event => {
    event.preventDefault(); authError.textContent = ''; authSubmit.disabled = true;
    try {
      const endpoint = authForm.dataset.mode === 'setup' ? '/api/auth/setup' : '/api/auth/login';
      const result = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: passwordInput.value }) }).then(async r => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'No se pudo autenticar.'); return d; });
      token = result.token; passwordInput.value = ''; authPanel.classList.add('hidden'); appPanel.classList.remove('hidden'); setConnection(true, 'CONECTADO');
      await loadProviders(); setupRecognition();
    } catch (error) { authError.textContent = error instanceof Error ? error.message : 'Error de acceso.'; }
    finally { authSubmit.disabled = false; }
  });
  providerSelect.addEventListener('change', () => { selectedProvider = providers.find(p => p.id === providerSelect.value) || null; });
  messageForm.addEventListener('submit', event => { event.preventDefault(); void sendMessage(messageInput.value); });
  micButton.addEventListener('click', () => {
    if (listening) { stopListening(); return; }
    if (!recognition && !setupRecognition()) { messageInput.focus(); return; }
    try { interimText.textContent = 'Preparando micrófono…'; recognition.start(); } catch { setVoiceState('idle', 'ESPERÁ UN MOMENTO Y VOLVÉ A INTENTAR'); }
  });
  stopButton.addEventListener('click', stopListening);
  muteButton.addEventListener('click', () => { speakingEnabled = !speakingEnabled; muteButton.textContent = speakingEnabled ? 'Voz activada' : 'Voz silenciada'; if (!speakingEnabled && 'speechSynthesis' in window) window.speechSynthesis.cancel(); });
  $('clearButton').addEventListener('click', () => { history = []; messagesEl.innerHTML = '<div class="empty-state"><div class="empty-icon">✦</div><strong>Canal limpio</strong><span>Cuando quieras, seguimos.</span></div>'; });
  $('logoutButton').addEventListener('click', () => { token = null; history = []; providers = []; selectedProvider = null; if ('speechSynthesis' in window) speechSynthesis.cancel(); showAuth(false); setConnection(false, 'DESCONECTADO'); });
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; $('installButton').classList.remove('hidden'); });
  $('installButton').addEventListener('click', async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; $('installButton').classList.add('hidden'); });
  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  if ('speechSynthesis' in window) window.speechSynthesis.getVoices();
  boot();
})();