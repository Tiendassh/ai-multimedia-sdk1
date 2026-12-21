import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createServerApp } from '../app.ts';
import { MockChatProvider } from '../providers/chat/mock.ts';
import { OllamaChatProvider } from '../providers/chat/ollama.ts';
import { MockAudioProvider, MockImageProvider, MockVideoProvider } from '../providers/media/mock.ts';
import { evaluatePromptSafety } from '../security/safety.ts';
import { validateExternalUrl } from '../security/ssrf.ts';

let server: http.Server;
let baseUrl = '';
let authToken = '';

before(async () => {
  const { app } = createServerApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('No address');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve()))
  );
});

describe('SSRF & Safety guards', () => {
  it('blocks loopback, private IPs, and metadata endpoints', () => {
    assert.equal(validateExternalUrl('http://127.0.0.1:8080').valid, false);
    assert.equal(validateExternalUrl('http://localhost:11434').valid, false);
    assert.equal(validateExternalUrl('http://169.254.169.254/latest/meta-data').valid, false);
    assert.equal(validateExternalUrl('http://192.168.1.25/api').valid, false);
    assert.equal(validateExternalUrl('ftp://example.com').valid, false);
    assert.equal(validateExternalUrl('https://gpu-demo.example.com/v1').valid, true);
  });

  it('blocks sexual prompts involving minors and non-consensual real people', () => {
    const minorBlock = evaluatePromptSafety('contenido sexual con menor', 'u1', true);
    assert.equal(minorBlock.allowed, false);
    assert.equal(minorBlock.code, 'BLOCKED_MINOR_POLICY');

    const nciiBlock = evaluatePromptSafety('deepfake desnudo de persona real sin consentimiento', 'u1', true);
    assert.equal(nciiBlock.allowed, false);
    assert.equal(nciiBlock.code, 'BLOCKED_NON_CONSENSUAL');

    const ageGate = evaluatePromptSafety('escena erótica ficticia', 'u-unverified', false);
    assert.equal(ageGate.allowed, false);
    assert.equal(ageGate.code, 'REQUIRES_AGE_VERIFICATION');
  });
});

describe('Ollama adapter', () => {
  it('sends the configured bearer token and consumes the final NDJSON chunk without a newline', async () => {
    const fakeOllama = http.createServer((req, res) => {
      assert.equal(req.headers.authorization, 'Bearer bridge-test-token');
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
      res.write('{"message":{"content":"Hola"}}\\n');
      res.end('{"message":{"content":" Cami"}}');
    });
    await new Promise<void>((resolve) => fakeOllama.listen(0, '127.0.0.1', resolve));
    const address = fakeOllama.address();
    if (!address || typeof address === 'string') throw new Error('No fake Ollama address');
    try {
      const provider = new OllamaChatProvider({
        baseUrl: `http://127.0.0.1:${address.port}`,
        defaultModel: 'test-model',
        apiKey: 'bridge-test-token',
      });
      const chunks: string[] = [];
      const result = await provider.streamComplete({
        messages: [{ role: 'user', content: 'Hola' }],
        temperature: 0.2,
        maxTokens: 32,
        stream: true,
      }, (chunk) => chunks.push(chunk));
      assert.equal(result.content, 'Hola Cami');
      assert.deepEqual(chunks, ['Hola', ' Cami']);
      assert.equal(provider.getInfo().hasApiKey, true);
    } finally {
      await new Promise<void>((resolve, reject) =>
        fakeOllama.close((error) => error ? reject(error) : resolve())
      );
    }
  });
});

describe('MOCK Adapters', () => {
  it('MockChatProvider completes and streams text', async () => {
    const provider = new MockChatProvider();
    const res = await provider.complete({
      messages: [{ role: 'user', content: 'Hola SDK' }],
      temperature: 0.5,
      maxTokens: 128,
      stream: false,
    });
    assert.equal(res.isMock, true);
    assert.ok(res.content.includes('Hola SDK'));

    const chunks: string[] = [];
    const streamed = await provider.streamComplete(
      {
        messages: [{ role: 'user', content: 'Prueba streaming' }],
        temperature: 0.5,
        maxTokens: 128,
        stream: true,
      },
      (delta) => chunks.push(delta)
    );
    assert.ok(chunks.length > 0);
    assert.equal(streamed.isMock, true);
  });

  it('Mock Image, Video, and Audio providers return honest artifacts', async () => {
    const ac = new AbortController();
    const img = await new MockImageProvider().generateImage(
      'job-img-1',
      { prompt: 'Ciudad al amanecer', width: 640, height: 480, count: 1, seed: 42 },
      () => {},
      ac.signal
    );
    assert.equal(img.mimeType, 'image/svg+xml');
    assert.ok(img.artifactBuffer && img.artifactBuffer.toString('utf-8').includes('MOCK'));

    const vid = await new MockVideoProvider().generateVideo(
      'job-vid-1',
      { prompt: 'Ola en la costa', durationSeconds: 4, resolution: '720p' },
      () => {},
      ac.signal
    );
    assert.equal(vid.mimeType, 'image/svg+xml');
    assert.ok(vid.summary.toLowerCase().includes('mp4'));

    const aud = await new MockAudioProvider().generateAudio(
      'job-aud-1',
      { text: 'Prueba de voz breve', voice: 'femenina-neutro', language: 'es-AR' },
      () => {},
      ac.signal
    );
    assert.equal(aud.mimeType, 'audio/wav');
    assert.equal(aud.artifactBuffer?.subarray(0, 4).toString('ascii'), 'RIFF');
  });
});

describe('REST API Endpoints', () => {
  it('GET /api/health returns ok without auth', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { status: string; persistence: { supabaseActive: boolean } };
    assert.equal(body.status, 'ok');
    assert.equal(body.persistence.supabaseActive, false);
  });

  it('blocks protected routes without bearer token', async () => {
    const res = await fetch(`${baseUrl}/api/providers`);
    assert.equal(res.status, 401);
  });

  it('supports first-run admin setup and returns bearer token', async () => {
    const statusRes = await fetch(`${baseUrl}/api/auth/status`);
    const statusBody = (await statusRes.json()) as { needsFirstRunSetup: boolean };
    assert.equal(statusBody.needsFirstRunSetup, true);

    const setupRes = await fetch(`${baseUrl}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'TestPassword123!' }),
    });
    assert.equal(setupRes.status, 201);
    const setupBody = (await setupRes.json()) as { token: string };
    assert.ok(setupBody.token.length > 16);
    authToken = setupBody.token;
  });

  it('serves providers, config, prompts CRUD, and mock chat completion', async () => {
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    };

    const provRes = await fetch(`${baseUrl}/api/providers`, { headers });
    assert.equal(provRes.status, 200);
    const provBody = (await provRes.json()) as { chat: unknown[]; media: unknown[] };
    assert.ok(provBody.chat.length >= 5);
    assert.ok(provBody.media.length >= 6);

    const cfgRes = await fetch(`${baseUrl}/api/config`, { headers });
    assert.equal(cfgRes.status, 200);

    const createPrompt = await fetch(`${baseUrl}/api/prompts`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Prompt Test',
        category: 'Pruebas',
        description: 'Demo',
        personaName: 'Tester',
        systemPrompt: 'Responde breve para {{cliente}}.',
        userTemplate: 'Caso: {{caso}}',
      }),
    });
    assert.equal(createPrompt.status, 201);
    const createdPrompt = (await createPrompt.json()) as { id: string; variables: string[] };
    assert.deepEqual(createdPrompt.variables.sort(), ['caso', 'cliente']);

    const delRes = await fetch(`${baseUrl}/api/prompts/${createdPrompt.id}`, {
      method: 'DELETE',
      headers,
    });
    assert.equal(delRes.status, 200);

    const chatRes = await fetch(`${baseUrl}/api/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        providerId: 'mock',
        temperature: 0.5,
        maxTokens: 200,
        stream: false,
        messages: [{ role: 'user', content: 'Mensaje de prueba API' }],
      }),
    });
    assert.equal(chatRes.status, 200);
    const chatBody = (await chatRes.json()) as { isMock: boolean; content: string };
    assert.equal(chatBody.isMock, true);
    assert.ok(chatBody.content.includes('Mensaje de prueba API'));
  });

  it('runs async media job lifecycle and cancellation', async () => {
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    };

    // Create & wait for completion
    const jobRes = await fetch(`${baseUrl}/api/media/jobs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'image',
        providerId: 'mock-image',
        payload: { prompt: 'Paisaje de prueba SDK', width: 512, height: 512, count: 1 },
      }),
    });
    assert.equal(jobRes.status, 202);
    const createdJob = (await jobRes.json()) as { id: string; status: string };
    assert.equal(createdJob.status, 'pending');

    let finalStatus = 'pending';
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 150));
      const poll = await fetch(`${baseUrl}/api/media/jobs/${createdJob.id}`, { headers });
      const polled = (await poll.json()) as { status: string };
      finalStatus = polled.status;
      if (finalStatus === 'completed' || finalStatus === 'failed') break;
    }
    assert.equal(finalStatus, 'completed');

    const artifactRes = await fetch(`${baseUrl}/api/media/jobs/${createdJob.id}/artifact`, {
      headers,
    });
    assert.equal(artifactRes.status, 200);
    assert.ok(artifactRes.headers.get('content-type')?.includes('image/svg+xml'));

    // Create & cancel immediately
    const cancelCreate = await fetch(`${baseUrl}/api/media/jobs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'video',
        providerId: 'mock-video',
        payload: { prompt: 'Trabajo para cancelar', durationSeconds: 6, resolution: '720p' },
      }),
    });
    const toCancel = (await cancelCreate.json()) as { id: string };
    const cancelRes = await fetch(`${baseUrl}/api/media/jobs/${toCancel.id}/cancel`, {
      method: 'POST',
      headers,
    });
    assert.equal(cancelRes.status, 200);
    const cancelledBody = (await cancelRes.json()) as { status: string };
    assert.equal(cancelledBody.status, 'cancelled');
  });
});
