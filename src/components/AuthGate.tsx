import { useState, type FormEvent } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { apiClient, setAuthToken } from '../api/client.ts';
import type { AuthStatus } from '../types.ts';

interface AuthGateProps {
  authStatus: AuthStatus;
  onAuthenticated: () => void;
}

export function AuthGate({ authStatus, onAuthenticated }: AuthGateProps) {
  const isSetup = authStatus.needsFirstRunSetup;
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (isSetup) {
      if (password.length < 8) {
        setError('La contraseña inicial debe tener al menos 8 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Las contraseñas no coinciden.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const result = isSetup
        ? await apiClient.setupAdmin(password)
        : await apiClient.login(password);
      setAuthToken(result.token);
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
            {isSetup ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <div>
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
              AI Multimedia SDK
            </h1>
            <p className="text-xs text-slate-500">
              {isSetup ? 'Configuración inicial de acceso' : 'Consola de pruebas protegida'}
            </p>
          </div>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed mb-6">
          {isSetup
            ? 'No hay una contraseña definida en variables de entorno. Creá una clave de operador para proteger los endpoints de esta sesión (en Render podés fijar CONSOLE_ADMIN_PASSWORD).'
            : 'Ingresá la contraseña de consola para acceder al entorno de pruebas, proveedores y trabajos multimedia.'}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="console-password" className="block text-sm font-medium text-slate-700 mb-1.5">
              {isSetup ? 'Nueva contraseña de consola' : 'Contraseña'}
            </label>
            <input
              id="console-password"
              type="password"
              required
              autoFocus
              autoComplete={isSetup ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isSetup ? 'Mínimo 8 caracteres' : 'Ingresá tu contraseña'}
              className="w-full h-11 px-3.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>

          {isSetup && (
            <div>
              <label htmlFor="confirm-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                Confirmar contraseña
              </label>
              <input
                id="confirm-password"
                type="password"
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repetí la contraseña"
                className="w-full h-11 px-3.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
          )}

          {error && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            {submitting
              ? 'Verificando...'
              : isSetup
                ? 'Configurar acceso y entrar'
                : 'Entrar a la consola'}
          </button>
        </form>

        <p className="mt-6 pt-5 border-t border-slate-200 text-xs text-slate-500 leading-relaxed">
          La sesión se mantiene únicamente en memoria de esta pestaña. Las claves API de modelos permanecen siempre en el backend.
        </p>
      </div>
    </div>
  );
}
