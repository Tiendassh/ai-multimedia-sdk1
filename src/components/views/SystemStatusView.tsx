import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { apiClient } from '../../api/client.ts';
import type { ConfigResponse, ConsentStatus, HealthResponse } from '../../types.ts';

interface SystemStatusViewProps {
  health: HealthResponse | null;
  configData: ConfigResponse | null;
  onRefresh: () => Promise<void>;
}

export function SystemStatusView({ health, configData, onRefresh }: SystemStatusViewProps) {
  const [consent, setConsent] = useState<ConsentStatus | null>(null);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [policyAccepted, setPolicyAccepted] = useState(false);
  const [adultMode, setAdultMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    void apiClient.getConsent().then((res) => {
      setConsent(res);
      setAgeConfirmed(res.ageConfirmed18Plus);
      setPolicyAccepted(res.consentPolicyAccepted);
      setAdultMode(res.adultModeEnabled);
    }).catch(() => {});
  }, []);

  async function handleSaveConsent() {
    setSaving(true);
    setNotice('');
    try {
      const updated = await apiClient.updateConsent({
        ageConfirmed18Plus: ageConfirmed,
        consentPolicyAccepted: policyAccepted,
        adultModeEnabled: adultMode,
      });
      setConsent(updated);
      setNotice(
        updated.adultModeEnabled
          ? 'Verificación 18+ y consentimiento registrados en esta sesión.'
          : 'Preferencias de seguridad guardadas. Modo adulto desactivado.'
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'No se pudo actualizar el consentimiento.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Estado del sistema y controles de seguridad</h2>
          <p className="text-sm text-slate-600 mt-1">
            Supervisión básica del servidor, repositorios preparados para Supabase y verificación de mayoría de edad.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onRefresh()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Actualizar estado</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Salud de la API</div>
          <div className="mt-2 text-lg font-semibold text-slate-900">
            {health?.status === 'ok' ? 'Operativa' : 'Sin respuesta'}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Uptime: {health?.uptimeSeconds ?? 0}s
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Persistencia actual</div>
          <div className="mt-2 text-lg font-semibold text-slate-900">Memoria temporal</div>
          <div className="mt-1 text-xs text-slate-500">
            Supabase stub listo · Sin conexión activa
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Sesiones activas</div>
          <div className="mt-2 text-lg font-semibold text-slate-900 tabular-nums">
            {configData?.auth.activeSessions ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {configData?.auth.envConfigured ? 'Clave definida por entorno' : 'Clave de primer uso'}
          </div>
        </div>
      </div>

      {/* Supabase readiness checklist */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Contratos preparados para Supabase</h3>
        <p className="text-xs text-slate-600">
          La persistencia está desacoplada mediante interfaces para migrar sin reescribir rutas ni interfaz:
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs font-mono text-slate-700">
          {[
            'UsersRepository',
            'ConversationsRepository',
            'MessagesRepository',
            'PromptsRepository',
            'MediaJobsRepository',
          ].map((repo) => (
            <div key={repo} className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg truncate">
              {repo}
            </div>
          ))}
        </div>
      </div>

      {/* Age verification & safety controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Política de seguridad y verificación de mayoría de edad (18+)
          </h3>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            El servidor bloquea de forma estricta cualquier generación sexual que involucre menores de edad o personas reales sin consentimiento verificable. Para habilitar pruebas ficticias marcadas para adultos es obligatorio confirmar mayoría de edad y aceptar la política.
          </p>
        </div>

        <div className="space-y-2.5 text-sm text-slate-700">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={ageConfirmed}
              onChange={(e) => setAgeConfirmed(e.target.checked)}
              className="mt-1 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
            />
            <span className="text-xs leading-relaxed">
              Declaro bajo mi responsabilidad que soy mayor de 18 años.
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={policyAccepted}
              onChange={(e) => setPolicyAccepted(e.target.checked)}
              className="mt-1 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
            />
            <span className="text-xs leading-relaxed">
              Acepto que no se permite generación sexual de menores ni de personas reales sin consentimiento verificable.
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={adultMode}
              onChange={(e) => setAdultMode(e.target.checked)}
              className="mt-1 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
            />
            <span className="text-xs leading-relaxed">
              Habilitar bandera de pruebas ficticias para adultos en esta sesión.
            </span>
          </label>
        </div>

        {notice && (
          <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            {notice}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="text-xs text-slate-500">
            Estado actual:{' '}
            <span className="font-medium text-slate-800">
              {consent?.adultModeEnabled ? 'Habilitado (18+ confirmado)' : 'Desactivado'}
            </span>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveConsent()}
            className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-50"
          >
            {saving ? 'Guardando...' : 'Guardar preferencias de seguridad'}
          </button>
        </div>
      </div>
    </div>
  );
}
