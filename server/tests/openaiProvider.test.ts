import assert from 'node:assert/strict';
import test from 'node:test';
import { OpenAiCompatibleChatProvider } from '../providers/chat/openaiCompatible.ts';
import type { ChatCompletionRequest } from '../providers/chat/types.ts';

const request: ChatCompletionRequest = {
  messages: [{ role: 'user', content: 'Hola Cami' }],
  temperature: 0.2,
  maxTokens: 64,
  stream: false,
};

function makeProvider(includeUsageInStream = false) {
  return new OpenAiCompatibleChatProvider({
    id: 'openai-test',
    name: 'OpenAI test',
    kind: 'openai-compatible',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: 'test-key-not-real',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini'],
    description: 'Provider test',
    includeUsageInStream,
  });
}

test('non-streaming completion returns authoritative token usage when supplied', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        model: 'gpt-4o-mini-2026-01-01',
        choices: [{ message: { content: 'Hola, Gusti.' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 12, completion_tokens: 5, total_tokens: 17 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )) as typeof fetch;

  try {
    const result = await makeProvider().complete(request);
    assert.equal(result.content, 'Hola, Gusti.');
    assert.equal(result.model, 'gpt-4o-mini-2026-01-01');
    assert.equal(result.inputTokens, 12);
    assert.equal(result.outputTokens, 5);
    assert.equal(result.totalTokens, 17);
    assert.equal(result.tokenEstimate, 17);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('streaming completion captures usage from the final usage event', async () => {
  const originalFetch = globalThis.fetch;
  const chunks = [
    'data: {"model":"gpt-4o-mini","choices":[{"delta":{"content":"Hola"}}]}\n\n',
    'data: {"model":"gpt-4o-mini","choices":[{"delta":{"content":"!"}}]}\n\n',
    'data: {"model":"gpt-4o-mini","choices":[],"usage":{"prompt_tokens":9,"completion_tokens":2,"total_tokens":11}}\n\n',
    'data: [DONE]\n\n',
  ].join('');
  globalThis.fetch = (async () =>
    new Response(chunks, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })) as typeof fetch;

  try {
    const deltas: string[] = [];
    const result = await makeProvider(true).streamComplete(request, (delta) => deltas.push(delta));
    assert.equal(deltas.join(''), 'Hola!');
    assert.equal(result.content, 'Hola!');
    assert.equal(result.inputTokens, 9);
    assert.equal(result.outputTokens, 2);
    assert.equal(result.totalTokens, 11);
    assert.equal(result.tokenEstimate, 11);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
