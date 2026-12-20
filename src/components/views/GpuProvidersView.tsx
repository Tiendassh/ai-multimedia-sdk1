import { useState } from 'react';
import { apiClient } from '../../api/client.ts';
import type { EnginePlatform, MediaProviderInfo } from '../../types.ts';

interface GpuProvidersViewProps {
  providers: MediaProviderInfo[];
  onRefresh: () => Promise<void>;
}

const STATUS_LABEL: Record<string, string> = {
  ready: 'Disponible',
  not_configured: 'Sin configurar',
  error: 'Error de conexión',
};

export function GpuProvidersView({ providers, onRefresh }: GpuProvidersViewProps) {
  const [editingId, setEditingId] = useState<string>('');
  const [name, setName] = useState('');
  const [platform, setPlatform] = useState<EnginePlatform>('google-colab');
  const [baseUrl, setBaseUrl] = useState('');
  const [endpoint, setEndpoint] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [timeoutMs, setTimeoutMs] = useState(60000);
  const [feedback, setFeedback] = useState<{ id: string; ok: boolean; text: string } | null>(null);
  const [busyId, setBusyId] = useState('');

  function startEdit(p: MediaProviderInfo) {
    setEditingId(p.id);
    setName(p.name);
    setPlatform(p.platform === 'mock' ? 'custom-http' : p.platform);
    setBaseUrl('');
    setEndpoint(p.endpoint);
    setApiKey('');
    setTimeoutMs(p.timeoutMs);
    setFeedback(null);
  }

  async function handleSave(id: string) {
    setBusyId(id);
    setFeedback(null);
    try {
      await apiClient.updateMediaProvider(id, {
        name,
        platform,
        baseUrl: baseUrl.trim() ? baseUrl.trim() : undefined,
        endpoint,
        apiKey: apiKey.trim() ? apiKey.trim() : undefined,
        timeoutMs,
      });
      await onRefresh();
      setEditingId('');
      setApiKey('');
      setFeedback({
        id,
        ok: true,
        text: 'Configuración actualizada en memoria del servidor. Podés probar /health ahora.',
      });
    } catch (err) {
      setFeedback({
        id,
        ok: false,
        text: err instanceof Error ? err.message : 'No se pudo guardar el proveedor.',
      });
    } finally {
      setBusyId('');
    }
  }

  async function handleTest(id: string) {
    setBusyId(id);
    setFeedback(null);
    try {
      const result = await apiClient.testMediaProvider(id);
      await onRefresh();
      setFeedback({ id, ok: result.reachable, text: result.message });
    } catch (err) {
      setFeedback({
        id,
        ok: false,
        text: err instanceof Error ? err.message : 'Error al probar conexión.',
      });
    } finally {
      setBusyId('');
    }
  }

  return (
    <div className="space-y-6">
      <div className="max-w-3xl">
        <h2 className="text-xl font-semibold text-slate-900">Conectores para motores GPU externos</h2>
        <p className="text-sm text-slate-600 mt-1 leading-relaxed">
          Los motores multimedia se ejecutan fuera de Render (Google Colab, Kaggle Notebooks, servidores GPU o APIs HTTP personalizadas). Por seguridad, el backend bloquea URLs privadas o locales y nunca devuelve claves API al navegador.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {providers.map((p) => (
          <div key={p.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs text-slate-500">
                  {p.mediaType.toUpperCase()} · {p.platform}
                </div>
                <h3 className="text-base font-semibold text-slate-900 mt-0.5">{p.name}</h3>
                <p className="text-xs text-slate-600 mt-1">{p.description}</p>
              </div>
              <span
                className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                  p.status === 'ready'
                    ? 'text-teal-700'
                    : p.status === 'error'
                      ? 'text-red-700'
                      : 'text-slate-500'
                }`}
              >
                {STATUS_LABEL[p.status]}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs pt-2 border-t border-slate-100">
              <div>
                <span className="text-slate-500">URL base</span>
                <div className="font-mono text-slate-800 truncate">{p.baseUrlPreview}</div>
              </div>
              <div>
                <span className="text-slate-500">Endpoint</span>
                <div className="font-mono text-slate-800 truncate">{p.endpoint}</div>
              </div>
              <div>
                <span className="text-slate-500">Timeout</span>
                <div className="font-mono text-slate-800 tabular-nums">{p.timeoutMs} ms</div>
              </div>
              <div>
                <span className="text-slate-500">API Key</span>
                <div className="text-slate-800">{p.hasApiKey ? 'Configurada en servidor' : 'No configurada'}</div>
              </div>
            </div>

            <div className="text-xs text-slate-500">
              Capacidades: {p.capabilities.join(' · ')}
            </div>

            {feedback?.id === p.id && (
              <div
                className={`text-xs rounded-lg px-3 py-2 border ${
                  feedback.ok
                    ? 'bg-teal-50 text-teal-800 border-teal-200'
                    : 'bg-red-50 text-red-700 border-red-200'
                }`}
              >
                {feedback.text}
              </div>
            )}

            {editingId === p.id && !p.isMock ? (
              <div className="space-y-3 pt-3 border-t border-slate-200">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Nombre del motor</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Plataforma</label>
                    <select
                      value={platform}
                      onChange={(e) => setPlatform(e.target.value as EnginePlatform)}
                      className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="google-colab">Google Colab</option>
                      <option value="kaggle">Kaggle Notebooks</option>
                      <option value="external-gpu">Servidor GPU externo</option>
                      <option value="custom-http">API personalizada</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    URL base pública (HTTPS)
                  </label>
                  <input
                    type="url"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    placeholder="https://tu-tunel-colab.ejemplo.com"
                    className="w-full h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Endpoint</label>
                    <input
                      type="text"
                      value={endpoint}
                      onChange={(e) => setEndpoint(e.target.value)}
                      className="w-full h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Timeout (ms)</label>
                    <input
                      type="number"
                      min={1000}
                      max={600000}
                      value={timeoutMs}
                      onChange={(e) => setTimeoutMs(Number(e.target.value))}
                      className="w-full h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    API Key opcional (se guarda solo en el backend)
                  </label>
                  <input
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="Dejar vacío para no modificar"
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() => void handleSave(p.id)}
                    className="px-3.5 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-50"
                  >
                    Guardar cambios
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId('')}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={busyId === p.id}
                  onClick={() => void handleTest(p.id)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 disabled:opacity-50 whitespace-nowrap"
                >
                  {busyId === p.id ? 'Probando...' : 'Probar conexión'}
                </button>
                {!p.isMock && (
                  <button
                    type="button"
                    onClick={() => startEdit(p)}
                    className="px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 rounded-lg hover:bg-teal-100 whitespace-nowrap"
                  >
                    Configurar URL y endpoint
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
