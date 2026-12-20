import { useEffect, useState, type FormEvent } from 'react';
import { Square } from 'lucide-react';
import { apiClient } from '../../api/client.ts';
import type { MediaJobItem, MediaProviderInfo, MediaType } from '../../types.ts';

interface MediaGeneratorViewProps {
  mediaType: MediaType;
  providers: MediaProviderInfo[];
  jobs: MediaJobItem[];
  onJobsChanged: () => Promise<void>;
}

const TITLE_MAP: Record<MediaType, { title: string; subtitle: string }> = {
  image: {
    title: 'Generación de imágenes',
    subtitle: 'Enviá solicitudes de imagen al motor MOCK o a tu adaptador GPU externo (Colab, Kaggle o API REST).',
  },
  video: {
    title: 'Generación de video',
    subtitle: 'Seguí el progreso asíncrono, cancelá trabajos en curso y conectá motores externos fuera de Render.',
  },
  audio: {
    title: 'Generación de audio / TTS',
    subtitle: 'Probá parámetros de voz, idioma y velocidad. El proveedor MOCK entrega un WAV de tonos para validar el reproductor.',
  },
};

const STATUS_TEXT: Record<string, string> = {
  pending: 'En cola (pending)',
  processing: 'Procesando (processing)',
  completed: 'Completado (completed)',
  failed: 'Fallido (failed)',
  cancelled: 'Cancelado (cancelled)',
};

export function MediaGeneratorView({
  mediaType,
  providers,
  jobs,
  onJobsChanged,
}: MediaGeneratorViewProps) {
  const availableProviders = providers.filter((p) => p.mediaType === mediaType);
  const typeJobs = jobs.filter((j) => j.type === mediaType);

  const [providerId, setProviderId] = useState(availableProviders[0]?.id ?? `mock-${mediaType}`);
  const [adultModeRequested, setAdultModeRequested] = useState(false);

  // Image params
  const [imgPrompt, setImgPrompt] = useState('Estudio fotográfico minimalista con iluminación natural lateral');
  const [negativePrompt, setNegativePrompt] = useState('borroso, baja resolución, texto superpuesto');
  const [width, setWidth] = useState(768);
  const [height, setHeight] = useState(512);
  const [count, setCount] = useState(1);
  const [seed, setSeed] = useState('');
  const [extraParamsText, setExtraParamsText] = useState('');

  // Video params
  const [videoPrompt, setVideoPrompt] = useState('Toma aérea suave de costa marítima al atardecer');
  const [referenceImageUrl, setReferenceImageUrl] = useState('');
  const [durationSeconds, setDurationSeconds] = useState(4);
  const [resolution, setResolution] = useState<'480p' | '720p' | '1080p'>('720p');

  // Audio params
  const [audioText, setAudioText] = useState('Hola, esta es una prueba técnica de audio en AI Multimedia SDK.');
  const [voice, setVoice] = useState('femenina-argentina-calida');
  const [language, setLanguage] = useState('es-AR');
  const [speed, setSpeed] = useState(1.0);

  const [activeJobId, setActiveJobId] = useState<string>('');
  const [artifactBlobUrl, setArtifactBlobUrl] = useState<string>('');
  const [artifactMime, setArtifactMime] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const first = providers.find((p) => p.mediaType === mediaType);
    if (first) setProviderId(first.id);
    setActiveJobId('');
    setArtifactBlobUrl('');
    setArtifactMime('');
    setError('');
  }, [mediaType, providers]);

  const activeJob = typeJobs.find((j) => j.id === activeJobId) ?? typeJobs[0] ?? null;

  // Poll active job while pending/processing
  useEffect(() => {
    if (!activeJob || (activeJob.status !== 'pending' && activeJob.status !== 'processing')) {
      return;
    }
    const timer = setInterval(() => {
      void onJobsChanged();
    }, 550);
    return () => clearInterval(timer);
  }, [activeJob, onJobsChanged]);

  // Fetch authenticated artifact blob when completed
  useEffect(() => {
    let revoked = false;
    let objectUrl = '';

    async function loadArtifact() {
      if (!activeJob || activeJob.status !== 'completed' || !activeJob.result?.artifactUrl) {
        setArtifactBlobUrl('');
        setArtifactMime('');
        return;
      }

      if (activeJob.result.artifactUrl.startsWith('/api/media/jobs/')) {
        try {
          objectUrl = await apiClient.fetchArtifactBlobUrl(activeJob.id);
          if (!revoked) {
            setArtifactBlobUrl(objectUrl);
            setArtifactMime(activeJob.result.mimeType);
          }
        } catch {
          if (!revoked) setArtifactBlobUrl('');
        }
      } else {
        setArtifactBlobUrl(activeJob.result.artifactUrl);
        setArtifactMime(activeJob.result.mimeType);
      }
    }

    void loadArtifact();
    return () => {
      revoked = true;
      if (objectUrl && objectUrl.startsWith('blob:')) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [activeJob?.id, activeJob?.status, activeJob?.result?.artifactUrl, activeJob?.result?.mimeType]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    let parsedExtra: Record<string, unknown> | undefined;
    if (extraParamsText.trim()) {
      try {
        parsedExtra = JSON.parse(extraParamsText) as Record<string, unknown>;
      } catch {
        setError('Los parámetros adicionales deben ser un JSON válido.');
        return;
      }
    }

    setSubmitting(true);
    try {
      let body: Record<string, unknown>;
      if (mediaType === 'image') {
        body = {
          type: 'image',
          providerId,
          adultModeRequested,
          payload: {
            prompt: imgPrompt,
            negativePrompt: negativePrompt || undefined,
            width,
            height,
            count,
            seed: seed.trim() ? Number(seed) : undefined,
            extraParams: parsedExtra,
          },
        };
      } else if (mediaType === 'video') {
        body = {
          type: 'video',
          providerId,
          adultModeRequested,
          payload: {
            prompt: videoPrompt,
            referenceImageUrl: referenceImageUrl.trim() || undefined,
            durationSeconds,
            resolution,
            extraParams: parsedExtra,
          },
        };
      } else {
        body = {
          type: 'audio',
          providerId,
          adultModeRequested,
          payload: {
            text: audioText,
            voice,
            language,
            speed,
            extraParams: parsedExtra,
          },
        };
      }

      const created = await apiClient.createMediaJob(body);
      setActiveJobId(created.id);
      await onJobsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar el trabajo.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelJob(jobId: string) {
    try {
      await apiClient.cancelMediaJob(jobId);
      await onJobsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cancelar el trabajo.');
    }
  }

  const info = TITLE_MAP[mediaType];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">{info.title}</h2>
        <p className="text-sm text-slate-600 mt-1">{info.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Form column */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Motor de ejecución</label>
            <select
              value={providerId}
              onChange={(e) => setProviderId(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
            >
              {availableProviders.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.status === 'ready' ? 'Disponible' : 'Sin configurar'}
                </option>
              ))}
            </select>
          </div>

          {mediaType === 'image' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Prompt positivo</label>
                <textarea
                  required
                  rows={3}
                  value={imgPrompt}
                  onChange={(e) => setImgPrompt(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Prompt negativo</label>
                <textarea
                  rows={2}
                  value={negativePrompt}
                  onChange={(e) => setNegativePrompt(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Ancho (px)</label>
                  <input
                    type="number"
                    min={256}
                    max={2048}
                    step={64}
                    value={width}
                    onChange={(e) => setWidth(Number(e.target.value))}
                    className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Alto (px)</label>
                  <input
                    type="number"
                    min={256}
                    max={2048}
                    step={64}
                    value={height}
                    onChange={(e) => setHeight(Number(e.target.value))}
                    className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Cantidad</label>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={count}
                    onChange={(e) => setCount(Number(e.target.value))}
                    className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Seed (opcional)</label>
                <input
                  type="number"
                  min={0}
                  value={seed}
                  onChange={(e) => setSeed(e.target.value)}
                  placeholder="Aleatorio si se deja vacío"
                  className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
            </>
          )}

          {mediaType === 'video' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Prompt de video</label>
                <textarea
                  required
                  rows={3}
                  value={videoPrompt}
                  onChange={(e) => setVideoPrompt(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  URL de imagen de referencia (opcional)
                </label>
                <input
                  type="url"
                  value={referenceImageUrl}
                  onChange={(e) => setReferenceImageUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Duración (seg)</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={durationSeconds}
                    onChange={(e) => setDurationSeconds(Number(e.target.value))}
                    className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Resolución</label>
                  <select
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value as '480p' | '720p' | '1080p')}
                    className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="480p">480p</option>
                    <option value="720p">720p</option>
                    <option value="1080p">1080p</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {mediaType === 'audio' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Texto para voz (TTS)</label>
                <textarea
                  required
                  rows={4}
                  value={audioText}
                  onChange={(e) => setAudioText(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Perfil de voz</label>
                  <select
                    value={voice}
                    onChange={(e) => setVoice(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="femenina-argentina-calida">Femenina Argentina (cálida)</option>
                    <option value="femenina-colombiana-medellin">Femenina Colombia (Medellín)</option>
                    <option value="masculina-argentino">Masculina Argentina</option>
                    <option value="masculina-centroamerica">Masculina Centroamérica</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Idioma</label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="es-AR">Español (AR)</option>
                    <option value="es-CO">Español (CO)</option>
                    <option value="es-MX">Español (MX)</option>
                    <option value="es-ES">Español (ES)</option>
                    <option value="en-US">English (US)</option>
                  </select>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label className="font-medium text-slate-700">Velocidad</label>
                  <span className="font-mono text-slate-600 tabular-nums">{speed.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2}
                  step={0.1}
                  value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                  className="w-full accent-teal-700"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Parámetros adicionales (JSON opcional)
            </label>
            <input
              type="text"
              value={extraParamsText}
              onChange={(e) => setExtraParamsText(e.target.value)}
              placeholder='{"steps": 24, "guidance": 7}'
              className="w-full h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg"
            />
          </div>

          <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={adultModeRequested}
              onChange={(e) => setAdultModeRequested(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
            />
            <span>Marcar prueba con modo adulto (requiere verificación 18+ en System Status)</span>
          </label>

          {error && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-10 bg-teal-700 text-white text-sm font-medium rounded-lg hover:bg-teal-800 disabled:opacity-50"
          >
            {submitting ? 'Enviando trabajo...' : 'Crear trabajo asíncrono'}
          </button>
        </form>

        {/* Output / job preview column */}
        <div className="xl:col-span-7 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {activeJob ? `Trabajo ${activeJob.id}` : 'Resultado del trabajo'}
                </h3>
                {activeJob && (
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activeJob.providerName} · {STATUS_TEXT[activeJob.status]}
                  </p>
                )}
              </div>
              {activeJob && (activeJob.status === 'pending' || activeJob.status === 'processing') && (
                <button
                  type="button"
                  onClick={() => void handleCancelJob(activeJob.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-red-600 text-white rounded-lg hover:bg-red-700"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Cancelar</span>
                </button>
              )}
            </div>

            {!activeJob ? (
              <div className="h-56 bg-slate-50 border border-dashed border-slate-300 rounded-lg flex items-center justify-center text-sm text-slate-500 px-6 text-center">
                Enviá una solicitud desde el formulario para ver el progreso asíncrono y la vista previa.
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
                    <span>Progreso</span>
                    <span className="font-mono tabular-nums">{activeJob.progress}%</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${
                        activeJob.status === 'failed'
                          ? 'bg-red-600'
                          : activeJob.status === 'cancelled'
                            ? 'bg-amber-500'
                            : 'bg-teal-700'
                      }`}
                      style={{ width: `${activeJob.progress}%` }}
                    />
                  </div>
                </div>

                {activeJob.error && (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5">
                    {activeJob.error}
                  </div>
                )}

                {activeJob.status === 'completed' && activeJob.result && (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      {activeJob.result.summary}
                    </p>

                    {artifactBlobUrl && artifactMime.startsWith('image/') && (
                      <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
                        <img
                          src={artifactBlobUrl}
                          alt={`Resultado ${activeJob.id}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-auto max-h-[420px] object-contain"
                        />
                      </div>
                    )}

                    {artifactBlobUrl && artifactMime.startsWith('audio/') && (
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                        <div className="text-xs font-medium text-slate-700">
                          Reproductor de audio ({activeJob.isMock ? 'señal WAV de prueba MOCK' : artifactMime})
                        </div>
                        <audio controls src={artifactBlobUrl} className="w-full" />
                      </div>
                    )}

                    <pre className="text-xs font-mono bg-slate-900 text-slate-100 rounded-lg p-3 overflow-x-auto">
                      {JSON.stringify(activeJob.result.metadata, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>

          {typeJobs.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 text-xs font-semibold text-slate-700">
                Historial de esta herramienta ({typeJobs.length})
              </div>
              <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                {typeJobs.map((job) => (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => setActiveJobId(job.id)}
                    className={`w-full px-5 py-2.5 flex items-center justify-between text-left text-xs hover:bg-slate-50 ${
                      activeJob?.id === job.id ? 'bg-teal-50/70' : ''
                    }`}
                  >
                    <span className="font-mono text-slate-700">{job.id}</span>
                    <span className="text-slate-500">{STATUS_TEXT[job.status]}</span>
                    <span className="font-mono text-slate-600 tabular-nums">{job.progress}%</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
