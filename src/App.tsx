import { useCallback, useEffect, useState } from 'react';
import { apiClient, setAuthToken } from './api/client.ts';
import { AuthGate } from './components/AuthGate.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { TopBar } from './components/TopBar.tsx';
import { ApiConfigView } from './components/views/ApiConfigView.tsx';
import { ChatPlaygroundView } from './components/views/ChatPlaygroundView.tsx';
import { DashboardView } from './components/views/DashboardView.tsx';
import { GpuProvidersView } from './components/views/GpuProvidersView.tsx';
import { MediaGeneratorView } from './components/views/MediaGeneratorView.tsx';
import { PromptManagerView } from './components/views/PromptManagerView.tsx';
import { SystemStatusView } from './components/views/SystemStatusView.tsx';
import type {
  AuthStatus,
  ChatProviderInfo,
  ConfigResponse,
  HealthResponse,
  MediaJobItem,
  MediaProviderInfo,
  NavSection,
  PromptTemplateItem,
} from './types.ts';

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [bootError, setBootError] = useState('');

  const [section, setSection] = useState<NavSection>('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [configData, setConfigData] = useState<ConfigResponse | null>(null);
  const [chatProviders, setChatProviders] = useState<ChatProviderInfo[]>([]);
  const [mediaProviders, setMediaProviders] = useState<MediaProviderInfo[]>([]);
  const [prompts, setPrompts] = useState<PromptTemplateItem[]>([]);
  const [jobs, setJobs] = useState<MediaJobItem[]>([]);

  const [pendingPromptDraft, setPendingPromptDraft] = useState<{
    title: string;
    personaName: string;
    systemPrompt: string;
    userMessage: string;
  } | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [h, status] = await Promise.all([
          apiClient.getHealth(),
          apiClient.getAuthStatus(),
        ]);
        setHealth(h);
        setAuthStatus(status);
      } catch (err) {
        setBootError(err instanceof Error ? err.message : 'No se pudo conectar al servidor.');
      }
    })();
  }, []);

  const refreshAll = useCallback(async () => {
    const [h, cfg, provs, promptRes, jobRes] = await Promise.all([
      apiClient.getHealth(),
      apiClient.getConfig(),
      apiClient.getProviders(),
      apiClient.getPrompts(),
      apiClient.getMediaJobs(),
    ]);
    setHealth(h);
    setConfigData(cfg);
    setChatProviders(provs.chat);
    setMediaProviders(provs.media);
    setPrompts(promptRes.prompts);
    setJobs(jobRes.jobs);
  }, []);

  const refreshPrompts = useCallback(async () => {
    const res = await apiClient.getPrompts();
    setPrompts(res.prompts);
  }, []);

  const refreshJobs = useCallback(async () => {
    const res = await apiClient.getMediaJobs();
    setJobs(res.jobs);
  }, []);

  const refreshProviders = useCallback(async () => {
    const res = await apiClient.getProviders();
    setChatProviders(res.chat);
    setMediaProviders(res.media);
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    void refreshAll().catch((err) => {
      setBootError(err instanceof Error ? err.message : 'Error al cargar datos de la consola.');
    });
  }, [authenticated, refreshAll]);

  async function handleLogout() {
    await apiClient.logout().catch(() => {});
    setAuthToken(null);
    setAuthenticated(false);
    const status = await apiClient.getAuthStatus().catch(() => null);
    if (status) setAuthStatus(status);
  }

  if (bootError && !authenticated) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <h1 className="text-base font-semibold text-slate-900">Error de conexión</h1>
          <p className="text-sm text-slate-600">{bootError}</p>
        </div>
      </div>
    );
  }

  if (!authStatus) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        Iniciando AI Multimedia SDK...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <AuthGate
        authStatus={authStatus}
        onAuthenticated={() => {
          setBootError('');
          setAuthenticated(true);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <Sidebar
        active={section}
        onSelect={setSection}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          section={section}
          onOpenMobile={() => setMobileOpen(true)}
          onLogout={() => void handleLogout()}
        />

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {section === 'dashboard' && (
            <DashboardView
              health={health}
              chatProviders={chatProviders}
              mediaProviders={mediaProviders}
              prompts={prompts}
              jobs={jobs}
              onNavigate={setSection}
            />
          )}

          {section === 'chat' && (
            <ChatPlaygroundView
              providers={chatProviders}
              prompts={prompts}
              pendingPromptDraft={pendingPromptDraft}
              onConsumePromptDraft={() => setPendingPromptDraft(null)}
            />
          )}

          {section === 'prompts' && (
            <PromptManagerView
              prompts={prompts}
              onRefresh={refreshPrompts}
              onTestInChat={(draft) => {
                setPendingPromptDraft(draft);
                setSection('chat');
              }}
            />
          )}

          {(section === 'image' || section === 'video' || section === 'audio') && (
            <MediaGeneratorView
              mediaType={section}
              providers={mediaProviders}
              jobs={jobs}
              onJobsChanged={refreshJobs}
            />
          )}

          {section === 'gpu' && (
            <GpuProvidersView providers={mediaProviders} onRefresh={refreshProviders} />
          )}

          {section === 'api' && <ApiConfigView configData={configData} />}

          {section === 'status' && (
            <SystemStatusView health={health} configData={configData} onRefresh={refreshAll} />
          )}
        </main>
      </div>
    </div>
  );
}
