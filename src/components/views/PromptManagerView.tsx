import { useMemo, useState, type FormEvent } from 'react';
import { Check, Copy, Play, Plus, Trash2 } from 'lucide-react';
import { apiClient } from '../../api/client.ts';
import type { PromptTemplateItem } from '../../types.ts';

interface PromptManagerViewProps {
  prompts: PromptTemplateItem[];
  onRefresh: () => Promise<void>;
  onTestInChat: (draft: {
    title: string;
    personaName: string;
    systemPrompt: string;
    userMessage: string;
  }) => void;
}

const EMPTY_FORM = {
  id: '',
  name: '',
  category: 'General',
  description: '',
  personaName: 'Asistente',
  systemPrompt: '',
  userTemplate: '',
};

export function PromptManagerView({
  prompts,
  onRefresh,
  onTestInChat,
}: PromptManagerViewProps) {
  const [selectedCategory, setSelectedCategory] = useState('Todas');
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [varValues, setVarValues] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const categories = useMemo(() => {
    const set = new Set<string>(['Todas']);
    prompts.forEach((p) => set.add(p.category));
    return Array.from(set);
  }, [prompts]);

  const filtered = useMemo(() => {
    return prompts.filter((p) => {
      const catOk = selectedCategory === 'Todas' || p.category === selectedCategory;
      const q = search.trim().toLowerCase();
      const qOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [prompts, selectedCategory, search]);

  const detectedVars = useMemo(() => {
    const set = new Set<string>();
    const re = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
    const text = `${form.systemPrompt}\n${form.userTemplate}`;
    let match = re.exec(text);
    while (match) {
      set.add(match[1]);
      match = re.exec(text);
    }
    return Array.from(set);
  }, [form.systemPrompt, form.userTemplate]);

  function applyVariables(text: string): string {
    return text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_all, key: string) => {
      return varValues[key]?.trim() || `{{${key}}}`;
    });
  }

  function loadPromptToEditor(p: PromptTemplateItem) {
    setForm({
      id: p.id,
      name: p.name,
      category: p.category,
      description: p.description,
      personaName: p.personaName,
      systemPrompt: p.systemPrompt,
      userTemplate: p.userTemplate,
    });
    setVarValues({});
    setError('');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category.trim(),
        description: form.description.trim(),
        personaName: form.personaName.trim() || 'Asistente',
        systemPrompt: form.systemPrompt.trim(),
        userTemplate: form.userTemplate.trim(),
      };
      if (form.id) {
        await apiClient.updatePrompt(form.id, payload);
      } else {
        await apiClient.createPrompt(payload);
      }
      await onRefresh();
      setForm(EMPTY_FORM);
      setVarValues({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el prompt.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiClient.deletePrompt(id);
      if (form.id === id) setForm(EMPTY_FORM);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar.');
    }
  }

  async function handleCopy(p: PromptTemplateItem) {
    const content = `Sistema:\n${p.systemPrompt}\n\nPlantilla:\n${p.userTemplate}`;
    await navigator.clipboard.writeText(content).catch(() => {});
    setCopiedId(p.id);
    setTimeout(() => setCopiedId(''), 1500);
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Prompt list */}
      <div className="xl:col-span-7 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === cat
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar prompt..."
            className="h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 sm:w-56"
          />
        </div>

        <div className="space-y-3">
          {filtered.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              No hay plantillas que coincidan con el filtro actual.
            </div>
          ) : (
            filtered.map((p) => (
              <div key={p.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500">
                      {p.category} · Personaje: {p.personaName}
                      {p.variables.length > 0 ? ` · Variables: ${p.variables.join(', ')}` : ''}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 mt-0.5">{p.name}</h3>
                    {p.description && (
                      <p className="text-xs text-slate-600 mt-1">{p.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDelete(p.id)}
                    aria-label="Eliminar prompt"
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3 font-mono whitespace-pre-wrap">
                  {p.systemPrompt}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => loadPromptToEditor(p)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy(p)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                  >
                    {copiedId === p.id ? <Check className="w-3.5 h-3.5 text-teal-700" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === p.id ? 'Copiado' : 'Copiar'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onTestInChat({
                        title: p.name,
                        personaName: p.personaName,
                        systemPrompt: p.systemPrompt,
                        userMessage: p.userTemplate,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Probar en chat</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Right: Editor & dynamic variables tester */}
      <form
        onSubmit={handleSubmit}
        className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            {form.id ? 'Editar prompt' : 'Nuevo prompt'}
          </h3>
          {form.id && (
            <button
              type="button"
              onClick={() => setForm(EMPTY_FORM)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Crear nuevo</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nombre</label>
            <input
              required
              type="text"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Ej: Guía técnica"
              className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Categoría</label>
            <input
              required
              type="text"
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              placeholder="Ingeniería, Audio..."
              className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Personaje</label>
            <input
              type="text"
              value={form.personaName}
              onChange={(e) => setForm((f) => ({ ...f, personaName: e.target.value }))}
              className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Descripción breve</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Prompt de sistema</label>
          <textarea
            required
            rows={4}
            value={form.systemPrompt}
            onChange={(e) => setForm((f) => ({ ...f, systemPrompt: e.target.value }))}
            placeholder="Definí el rol, estilo y restricciones del modelo..."
            className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Plantilla de usuario (usá {'{{variable}}'})
          </label>
          <textarea
            rows={3}
            value={form.userTemplate}
            onChange={(e) => setForm((f) => ({ ...f, userTemplate: e.target.value }))}
            placeholder="Ejemplo: Analizá {{tema}} con foco en {{audiencia}}."
            className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900"
          />
        </div>

        {detectedVars.length > 0 && (
          <div className="pt-2 border-t border-slate-200 space-y-2.5">
            <div className="text-xs font-medium text-slate-700">
              Prueba rápida de variables dinámicas
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {detectedVars.map((v) => (
                <input
                  key={v}
                  type="text"
                  value={varValues[v] ?? ''}
                  onChange={(e) => setVarValues((prev) => ({ ...prev, [v]: e.target.value }))}
                  placeholder={`Valor para ${v}`}
                  className="h-8 px-2.5 text-xs bg-slate-50 border border-slate-300 rounded-md"
                />
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="submit"
            disabled={saving}
            className="flex-1 h-10 px-4 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap"
          >
            {saving ? 'Guardando...' : form.id ? 'Actualizar prompt' : 'Guardar prompt'}
          </button>
          <button
            type="button"
            disabled={!form.systemPrompt.trim()}
            onClick={() =>
              onTestInChat({
                title: form.name || 'Prueba de prompt',
                personaName: form.personaName || 'Asistente',
                systemPrompt: applyVariables(form.systemPrompt),
                userMessage: applyVariables(form.userTemplate),
              })
            }
            className="h-10 px-4 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            Probar borrador
          </button>
        </div>
      </form>
    </div>
  );
}
