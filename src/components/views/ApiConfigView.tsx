import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { ConfigResponse } from '../../types.ts';

interface ApiConfigViewProps {
  configData: ConfigResponse | null;
}

const CURL_CHAT = `curl -X POST http://localhost:3000/api/chat/completions \\
  -H "Authorization: Bearer <TOKEN>" \\
  -H "Content-Type: application/json" \\
  -d '{
    "providerId": "mock",
    "temperature": 0.7,
    "maxTokens": 300,
    "stream": false,
    "messages": [{ "role": "user", "content": "Hola SDK" }]
  }'`;

const CURL_MEDIA = `curl -X POST http://localhost:3000/api/media/jobs \\
  -H "Authorization: Bearer <TOKEN>" \\
  -H "Content-Type: application/json" \\
  -d '{
    "type": "image",
    "providerId": "mock-image",
    "payload": {
      "prompt": "Estudio minimalista con luz natural",
      "width": 768,
      "height": 512,
      "count": 1
    }
  }'`;

export function ApiConfigView({ configData }: ApiConfigViewProps) {
  const [copied, setCopied] = useState('');

  async function copyText(key: string, text: string) {
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopied(key);
    setTimeout(() => setCopied(''), 1500);
  }

  return (
    <div className="space-y-6">
      <div className="max-w-3xl">
        <h2 className="text-xl font-semibold text-slate-900">Configuración y catálogo de API REST</h2>
        <p className="text-sm text-slate-600 mt-1">
          Referencia viva de los endpoints expuestos por el backend y estado de las variables de entorno sin mostrar valores secretos.
        </p>
      </div>

      {/* Env readiness matrix */}
      {configData && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Entorno del servidor</h3>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">NODE_ENV</dt>
                <dd className="font-mono text-slate-900">{configData.env.nodeEnv}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Adaptador de persistencia</dt>
                <dd className="font-mono text-slate-900">{configData.env.persistenceAdapter}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Rate limit</dt>
                <dd className="font-mono text-slate-900 tabular-nums">
                  {configData.env.rateLimitMaxRequests} req / {configData.env.rateLimitWindowMs / 1000}s
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Expiración de sesión</dt>
                <dd className="font-mono text-slate-900 tabular-nums">
                  {configData.env.sessionTtlMinutes} min
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Contraseña por env</dt>
                <dd className="text-slate-900">
                  {configData.env.consoleAuthEnvConfigured ? 'Configurada' : 'No definida (setup inicial)'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Variables de proveedores</h3>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">OPENAI_COMPAT_*</dt>
                <dd className={configData.env.chatProvidersEnv.openaiCompatible ? 'text-teal-700 font-medium' : 'text-slate-500'}>
                  {configData.env.chatProvidersEnv.openaiCompatible ? 'Definidas' : 'Pendientes'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">OPENROUTER_API_KEY</dt>
                <dd className={configData.env.chatProvidersEnv.openrouter ? 'text-teal-700 font-medium' : 'text-slate-500'}>
                  {configData.env.chatProvidersEnv.openrouter ? 'Definida' : 'Pendiente'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">OLLAMA_BASE_URL</dt>
                <dd className={configData.env.chatProvidersEnv.ollama ? 'text-teal-700 font-medium' : 'text-slate-500'}>
                  {configData.env.chatProvidersEnv.ollama ? 'Definida' : 'Pendiente'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">IMAGE / VIDEO / AUDIO GPU</dt>
                <dd className="text-slate-700 font-mono text-[11px]">
                  {[
                    configData.env.mediaProvidersEnv.imageGpu ? 'IMG:ok' : 'IMG:mock',
                    configData.env.mediaProvidersEnv.videoGpu ? 'VID:ok' : 'VID:mock',
                    configData.env.mediaProvidersEnv.audioGpu ? 'AUD:ok' : 'AUD:mock',
                  ].join(' · ')}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Supabase</dt>
                <dd className="text-slate-500">Desactivado en esta versión</dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {/* Endpoints catalog */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Endpoints REST disponibles</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs font-medium text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3">Método</th>
                <th className="px-5 py-3">Ruta</th>
                <th className="px-5 py-3">Auth</th>
                <th className="px-5 py-3">Descripción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(configData?.endpoints ?? []).map((ep) => (
                <tr key={`${ep.method}-${ep.path}`} className="hover:bg-slate-50/70">
                  <td className="px-5 py-2.5 font-mono text-xs font-semibold text-teal-800 whitespace-nowrap">
                    {ep.method}
                  </td>
                  <td className="px-5 py-2.5 font-mono text-xs text-slate-900 whitespace-nowrap">
                    {ep.path}
                  </td>
                  <td className="px-5 py-2.5 text-xs text-slate-500 whitespace-nowrap">
                    {ep.auth ? 'Bearer' : 'Público'}
                  </td>
                  <td className="px-5 py-2.5 text-xs text-slate-600">{ep.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Copyable curl examples */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Ejemplo: Chat Completion</h3>
            <button
              type="button"
              onClick={() => void copyText('chat', CURL_CHAT)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              {copied === 'chat' ? <Check className="w-3.5 h-3.5 text-teal-700" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied === 'chat' ? 'Copiado' : 'Copiar'}</span>
            </button>
          </div>
          <pre className="text-xs font-mono bg-slate-900 text-slate-100 rounded-lg p-3.5 overflow-x-auto">
            {CURL_CHAT}
          </pre>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Ejemplo: Trabajo multimedia</h3>
            <button
              type="button"
              onClick={() => void copyText('media', CURL_MEDIA)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              {copied === 'media' ? <Check className="w-3.5 h-3.5 text-teal-700" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied === 'media' ? 'Copiado' : 'Copiar'}</span>
            </button>
          </div>
          <pre className="text-xs font-mono bg-slate-900 text-slate-100 rounded-lg p-3.5 overflow-x-auto">
            {CURL_MEDIA}
          </pre>
        </div>
      </div>
    </div>
  );
}
