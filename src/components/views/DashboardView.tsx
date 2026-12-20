import { ArrowRight } from 'lucide-react';
import type {
  ChatProviderInfo,
  HealthResponse,
  MediaJobItem,
  MediaProviderInfo,
  NavSection,
  PromptTemplateItem,
} from '../../types.ts';

interface DashboardViewProps {
  health: HealthResponse | null;
  chatProviders: ChatProviderInfo[];
  mediaProviders: MediaProviderInfo[];
  prompts: PromptTemplateItem[];
  jobs: MediaJobItem[];
  onNavigate: (section: NavSection) => void;
}

const STATUS_LABEL: Record<string, string> = {
  ready: 'Disponible',
  not_configured: 'Sin configurar',
  error: 'Error de conexión',
  pending: 'En cola',
  processing: 'Procesando',
  completed: 'Completado',
  failed: 'Fallido',
  cancelled: 'Cancelado',
};

export function DashboardView({
  health,
  chatProviders,
  mediaProviders,
  prompts,
  jobs,
  onNavigate,
}: DashboardViewProps) {
  const readyChatCount = chatProviders.filter((p) => p.configured).length;
  const readyExternalMediaCount = mediaProviders.filter((p) => !p.isMock && p.status === 'ready').length;
  const completedJobs = jobs.filter((j) => j.status === 'completed').length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="text-2xl lg:text-3xl font-semibold text-slate-900 tracking-tight">
            Plataforma independiente de pruebas IA y multimedia
          </h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Probá prompts, conversaciones con streaming y colas asíncronas de imagen, video y audio sin depender todavía de Supabase ni servidores GPU.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('chat')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-teal-700 text-white text-sm font-medium rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 self-start lg:self-auto"
        >
          <span>Abrir Chat Playground</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Summary metrics strip - single elevation, hairline borders */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Proveedores de chat activos</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {readyChatCount} <span className="text-sm font-normal text-slate-400">/ {chatProviders.length}</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">MOCK local listo sin claves</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Motores GPU externos</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {readyExternalMediaCount}{' '}
            <span className="text-sm font-normal text-slate-400">/ 3</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {readyExternalMediaCount === 0 ? 'Operando en modo MOCK' : 'Externos conectados'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Plantillas de prompts</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {prompts.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Almacenamiento en memoria</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Trabajos multimedia</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {completedJobs} <span className="text-sm font-normal text-slate-400">/ {jobs.length}</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {health?.persistence.supabaseActive ? 'Supabase activo' : 'Supabase reservado'}
          </div>
        </div>
      </div>

      {/* Quick actions row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('image')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors"
        >
          <div className="text-sm font-semibold text-slate-900">Generador de Imagen</div>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed">
            Prompt positivo/negativo, dimensiones, cantidad, seed y ficha SVG en modo MOCK.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('video')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors"
        >
          <div className="text-sm font-semibold text-slate-900">Generador de Video</div>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed">
            Cola asíncrona con progreso real, cancelación y conector listo para Colab/Kaggle.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('audio')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors"
        >
          <div className="text-sm font-semibold text-slate-900">Generador de Audio</div>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed">
            Selección de voz, idioma y velocidad con reproductor WAV de prueba en modo MOCK.
          </p>
        </button>
      </div>

      {/* Providers overview table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h3 className="text-sm font-semibold text-slate-900">Estado de conectores</h3>
          <button
            type="button"
            onClick={() => onNavigate('gpu')}
            className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
          >
            Configurar motores GPU
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs font-medium text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3">Conector</th>
                <th className="px-5 py-3">Tipo</th>
                <th className="px-5 py-3">Origen</th>
                <th className="px-5 py-3 text-right">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {chatProviders.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-medium text-slate-900">{p.name}</td>
                  <td className="px-5 py-3 text-slate-600">Chat · {p.kind}</td>
                  <td className="px-5 py-3 text-slate-500 font-mono text-xs">
                    {p.isMock ? 'local-mock' : p.defaultModel}
                  </td>
                  <td className="px-5 py-3 text-right text-xs font-medium">
                    <span className={p.configured ? 'text-teal-700' : 'text-slate-500'}>
                      {STATUS_LABEL[p.status]}
                    </span>
                  </td>
                </tr>
              ))}
              {mediaProviders
                .filter((p) => !p.isMock)
                .map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-medium text-slate-900">{p.name}</td>
                    <td className="px-5 py-3 text-slate-600">Multimedia · {p.mediaType}</td>
                    <td className="px-5 py-3 text-slate-500 font-mono text-xs">
                      {p.baseUrlConfigured ? p.baseUrlPreview : 'No configurada'}
                    </td>
                    <td className="px-5 py-3 text-right text-xs font-medium">
                      <span
                        className={
                          p.status === 'ready'
                            ? 'text-teal-700'
                            : p.status === 'error'
                              ? 'text-red-700'
                              : 'text-slate-500'
                        }
                      >
                        {STATUS_LABEL[p.status]}
                      </span>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent jobs */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Actividad reciente de trabajos multimedia</h3>
        </div>
        {jobs.length === 0 ? (
          <div className="px-5 py-8 text-sm text-slate-500 text-center">
            Todavía no se ejecutaron trabajos en esta sesión. Probá un trabajo MOCK desde Imagen, Video o Audio.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs font-medium text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">ID</th>
                  <th className="px-5 py-3">Tipo</th>
                  <th className="px-5 py-3">Motor</th>
                  <th className="px-5 py-3 text-right">Progreso</th>
                  <th className="px-5 py-3 text-right">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {jobs.slice(0, 6).map((job) => (
                  <tr key={job.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-xs text-slate-600">{job.id}</td>
                    <td className="px-5 py-3 text-slate-700 capitalize">{job.type}</td>
                    <td className="px-5 py-3 text-slate-600">{job.providerName}</td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {job.progress}%
                    </td>
                    <td className="px-5 py-3 text-right text-xs font-medium">
                      <span
                        className={
                          job.status === 'completed'
                            ? 'text-teal-700'
                            : job.status === 'failed'
                              ? 'text-red-700'
                              : job.status === 'cancelled'
                                ? 'text-amber-700'
                                : 'text-slate-600'
                        }
                      >
                        {STATUS_LABEL[job.status]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
