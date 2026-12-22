import { useMemo, useState } from 'react';
import {
  Activity, ArrowRight, Bell, Bookmark, Check, ChevronDown, Compass, Crown,
  Heart, Lock, Menu, MessageCircle, MessageSquare, Plus, Search, Shield,
  ShieldCheck, Sparkles, Users, X, Zap,
} from 'lucide-react';

type Category = { name: string; count: string; description: string; icon: string; tone: string };

const categories: Category[] = [
  { name: 'Parejas y complicidad', count: '128 miembros', description: 'Comunicación, confianza y experiencias compartidas.', icon: '♡', tone: 'rose' },
  { name: 'Conexiones', count: '86 miembros', description: 'Personas y parejas que buscan afinidad y respeto.', icon: '✳', tone: 'violet' },
  { name: 'Conversaciones', count: '214 miembros', description: 'Ideas, preguntas y debates sin prejuicios.', icon: '◌', tone: 'blue' },
  { name: 'Fantasía y creatividad', count: '73 miembros', description: 'Imaginación, personajes IA y experiencias virtuales.', icon: '✦', tone: 'amber' },
  { name: 'Bienestar y acuerdos', count: '59 miembros', description: 'Límites, consentimiento y acuerdos de pareja.', icon: '◇', tone: 'emerald' },
  { name: 'Comunidad local', count: '42 miembros', description: 'Grupos privados por intereses y cercanía.', icon: '⌖', tone: 'cyan' },
];

const posts = [
  { initials: 'LM', name: 'Lucía y Marcos', group: 'Parejas y complicidad', time: 'hace 18 min', title: '¿Cómo se construye la confianza para hablar de lo que uno desea?', body: 'Abrimos esta conversación porque creemos que la complicidad empieza cuando se puede hablar con honestidad, sin presiones y escuchando al otro.', replies: 24, likes: 38, tag: 'Conversación destacada' },
  { initials: 'AR', name: 'Andrés R.', group: 'Bienestar y acuerdos', time: 'hace 1 h', title: 'Los acuerdos también pueden cambiar con el tiempo', body: 'Una idea para debatir: revisar los acuerdos no significa que antes estuvieran mal. Significa que seguimos conversando.', replies: 12, likes: 19, tag: 'Nuevo debate' },
  { initials: 'CV', name: 'Círculo Virtual', group: 'Fantasía y creatividad', time: 'hace 3 h', title: '¿Qué hace que un personaje virtual se sienta auténtico?', body: 'Personalidad, continuidad, iniciativa y una conversación que se adapte al momento. ¿Qué sumarían?', replies: 31, likes: 44, tag: 'Tema de la semana' },
];

const toneClasses: Record<string, string> = {
  rose: 'bg-rose-50 text-rose-600 ring-rose-100',
  violet: 'bg-violet-50 text-violet-600 ring-violet-100',
  blue: 'bg-blue-50 text-blue-600 ring-blue-100',
  amber: 'bg-amber-50 text-amber-700 ring-amber-100',
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  cyan: 'bg-cyan-50 text-cyan-700 ring-cyan-100',
};

export function CommunityPreviewView() {
  const [active, setActive] = useState('Inicio');
  const [selectedCategory, setSelectedCategory] = useState('Todas');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [showRules, setShowRules] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [joined, setJoined] = useState<string[]>([]);

  const filteredPosts = useMemo(() => posts.filter((post) =>
    (selectedCategory === 'Todas' || post.group === selectedCategory) &&
    (post.title + post.body + post.group).toLowerCase().includes(query.toLowerCase())
  ), [selectedCategory, query]);

  const nav = [
    { label: 'Inicio', icon: Compass },
    { label: 'Grupos', icon: Users },
    { label: 'Foros', icon: MessageSquare },
    { label: 'Conexiones', icon: Heart },
    { label: 'Mensajes', icon: MessageCircle },
  ];

  function requestJoin(name: string) {
    if (joined.includes(name)) return;
    setJoined((current) => [...current, name]);
    setNotice('Solicitud de ingreso enviada. En una comunidad real, el equipo la revisaría antes de aprobarla.');
  }

  return (
    <div className="min-h-screen bg-[#f7f7fb] text-slate-800">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Abrir menú"><Menu size={20}/></button>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-500 text-lg font-bold text-white">C</div>
            <div><div className="text-[15px] font-extrabold tracking-tight">CÍRCULO</div><div className="text-[10px] font-semibold uppercase tracking-[.2em] text-slate-400">Comunidad privada</div></div>
          </div>
          <div className="hidden items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 sm:flex"><Lock size={13}/> Acceso por invitación</div>
          <div className="flex items-center gap-2">
            <button className="relative rounded-xl p-2 text-slate-500 hover:bg-slate-100" onClick={() => setNotice('No tenés notificaciones nuevas en esta demo.')} aria-label="Notificaciones"><Bell size={19}/><span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-fuchsia-500 ring-2 ring-white"/></button>
            <div className="hidden h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white sm:flex">GA</div>
            <span className="hidden text-sm font-semibold sm:block">Invitado demo</span>
            <span className="rounded-full bg-violet-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-violet-700">Vista demo</span>
          </div>
        </div>
      </header>

      {mobileMenu && <div className="fixed inset-0 z-40 bg-slate-950/30 lg:hidden" onClick={() => setMobileMenu(false)}><aside className="h-full w-72 bg-white p-5" onClick={(e) => e.stopPropagation()}><div className="mb-5 flex justify-between font-bold">Menú <button onClick={() => setMobileMenu(false)}><X size={18}/></button></div>{nav.map(({label, icon: Icon}) => <button key={label} onClick={() => {setActive(label);setMobileMenu(false)}} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm hover:bg-violet-50"><Icon size={18}/>{label}</button>)}</aside></div>}

      <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)_280px] lg:py-8">
        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              <div className="px-3 pb-3 pt-2 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400">Tu comunidad</div>
              {nav.map(({label, icon: Icon}) => <button key={label} onClick={() => setActive(label)} className={`mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${active === label ? 'bg-violet-600 text-white shadow-md shadow-violet-200' : 'text-slate-600 hover:bg-slate-50'}`}><Icon size={17}/>{label}{label === 'Mensajes' && <span className="ml-auto h-2 w-2 rounded-full bg-fuchsia-400"/>}</button>)}
            </div>
            <div className="rounded-2xl bg-slate-900 p-4 text-white">
              <div className="mb-3 flex items-center gap-2 text-violet-300"><ShieldCheck size={17}/><span className="text-xs font-bold uppercase tracking-wider">Espacio cuidado</span></div>
              <p className="text-sm font-semibold leading-6">La confianza se construye entre todos.</p>
              <p className="mt-2 text-xs leading-5 text-slate-400">Reglas claras, consentimiento y respeto en cada grupo.</p>
              <button onClick={() => setShowRules(true)} className="mt-4 text-xs font-bold text-violet-300 hover:text-white">Ver principios <ArrowRight className="ml-1 inline" size={13}/></button>
            </div>
          </div>
        </aside>

        <main className="min-w-0 space-y-6">
          <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#24133f] via-[#48256f] to-[#7d3c8f] p-6 text-white shadow-xl shadow-violet-200/60 sm:p-9">
            <div className="absolute -right-12 -top-20 h-64 w-64 rounded-full border-[36px] border-white/5"/><div className="absolute -bottom-24 right-28 h-56 w-56 rounded-full bg-fuchsia-400/10 blur-2xl"/>
            <div className="relative max-w-2xl">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[.16em] text-violet-100"><Sparkles size={13}/> Un espacio para encontrarnos</div>
              <h1 className="max-w-xl text-3xl font-extrabold leading-tight tracking-tight sm:text-[42px]">Libertad para ser.<br/><span className="text-fuchsia-200">Complicidad para compartir.</span></h1>
              <p className="mt-4 max-w-lg text-sm leading-6 text-violet-100 sm:text-base">Una comunidad privada para personas y parejas que valoran la honestidad, la curiosidad, el respeto y los acuerdos propios.</p>
              <div className="mt-6 flex flex-wrap gap-3"><button onClick={() => setActive('Grupos')} className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-violet-800 shadow-lg transition hover:-translate-y-0.5">Explorar grupos <ArrowRight className="ml-2 inline" size={16}/></button><button onClick={() => setShowRules(true)} className="rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-bold text-white hover:bg-white/15">Nuestra filosofía</button></div>
            </div>
            <div className="relative mt-8 flex flex-wrap gap-5 border-t border-white/15 pt-5 sm:absolute sm:bottom-8 sm:right-8 sm:mt-0 sm:border-0 sm:pt-0"><div><div className="text-2xl font-extrabold">18+</div><div className="text-[10px] uppercase tracking-wider text-violet-200">Solo adultos</div></div><div><div className="text-2xl font-extrabold">Privado</div><div className="text-[10px] uppercase tracking-wider text-violet-200">Por invitación</div></div><div><div className="text-2xl font-extrabold">Respeto</div><div className="text-[10px] uppercase tracking-wider text-violet-200">Regla común</div></div></div>
          </section>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div><div className="text-xs font-bold uppercase tracking-[.18em] text-violet-600">{active === 'Inicio' ? 'Tu espacio' : active}</div><h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">{active === 'Inicio' ? 'Lo que está pasando' : active === 'Grupos' ? 'Encontrá tu lugar' : active === 'Foros' ? 'Conversaciones abiertas' : active === 'Conexiones' ? 'Conexiones con sentido' : 'Mensajes privados'}</h2></div>
            <div className="relative w-full sm:max-w-xs"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar temas o grupos..." className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"/></div>
          </div>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {categories.filter((c) => (selectedCategory === 'Todas' || c.name === selectedCategory) && (c.name + c.description).toLowerCase().includes(query.toLowerCase())).map((cat) => <article key={cat.name} className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-1 hover:border-violet-200 hover:shadow-lg">
              <div className="flex items-start justify-between"><div className={`flex h-11 w-11 items-center justify-center rounded-2xl text-2xl ring-1 ${toneClasses[cat.tone]}`}>{cat.icon}</div><span className="text-[11px] font-semibold text-slate-400">{cat.count}</span></div>
              <h3 className="mt-4 font-bold text-slate-900">{cat.name}</h3><p className="mt-1 min-h-[40px] text-xs leading-5 text-slate-500">{cat.description}</p>
              <button onClick={() => requestJoin(cat.name)} className="mt-4 flex w-full items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 transition group-hover:bg-violet-50 group-hover:text-violet-700">{joined.includes(cat.name) ? 'Solicitud enviada' : 'Solicitar ingreso'}{joined.includes(cat.name) ? <Check size={15}/> : <ArrowRight size={15}/>}</button>
            </article>)}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-extrabold text-slate-900">Foro de la comunidad</h3><p className="mt-1 text-xs text-slate-500">Ideas y experiencias compartidas con respeto.</p></div><button onClick={() => setNotice('En la versión completa, publicar requiere una cuenta aprobada.')} className="rounded-xl bg-violet-600 px-3 py-2 text-xs font-bold text-white hover:bg-violet-700"><Plus className="mr-1 inline" size={14}/> Nueva publicación</button></div>
            <div className="mb-4 flex gap-2 overflow-x-auto pb-1">{['Todas', ...categories.map((c) => c.name)].map((c) => <button key={c} onClick={() => setSelectedCategory(c)} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-bold transition ${selectedCategory === c ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-500 hover:bg-violet-50 hover:text-violet-700'}`}>{c}</button>)}</div>
            <div className="space-y-3">{filteredPosts.map((post) => <article key={post.title} className="rounded-xl border border-slate-100 p-4 transition hover:border-violet-100 hover:bg-violet-50/20"><div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-violet-100 to-fuchsia-100 text-xs font-extrabold text-violet-700">{post.initials}</div><div className="min-w-0 flex-1"><div className="text-xs font-bold text-slate-800">{post.name}</div><div className="text-[11px] text-slate-400">{post.group} · {post.time}</div></div><span className="hidden rounded-full bg-violet-50 px-2.5 py-1 text-[10px] font-bold text-violet-600 sm:inline">{post.tag}</span></div><h4 className="mt-3 font-bold text-slate-900">{post.title}</h4><p className="mt-1 text-sm leading-6 text-slate-600">{post.body}</p><div className="mt-3 flex items-center gap-4 text-xs font-semibold text-slate-400"><span><MessageCircle className="mr-1 inline" size={14}/>{post.replies} respuestas</span><span><Heart className="mr-1 inline" size={14}/>{post.likes}</span><button onClick={() => setNotice('Guardado en tu lista de lectura de demostración.')} className="ml-auto hover:text-violet-600"><Bookmark className="mr-1 inline" size={14}/>Guardar</button></div></article>)}</div>
            {filteredPosts.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No encontramos publicaciones con ese filtro.</p>}
          </section>
        </main>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between"><h3 className="font-extrabold text-slate-900">La comunidad hoy</h3><Activity className="text-emerald-500" size={18}/></div>
            <div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-xl bg-violet-50 p-3"><div className="text-2xl font-extrabold text-violet-700">602</div><div className="text-[10px] font-semibold uppercase tracking-wide text-violet-500">Miembros demo</div></div><div className="rounded-xl bg-emerald-50 p-3"><div className="text-2xl font-extrabold text-emerald-700">18</div><div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-600">Grupos activos</div></div></div>
            <div className="mt-4 space-y-3"><div className="flex items-center justify-between text-xs"><span className="text-slate-500">Conversaciones</span><b className="text-slate-800">36 esta semana</b></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full w-[72%] rounded-full bg-violet-500"/></div><div className="flex items-center justify-between text-xs"><span className="text-slate-500">Participación</span><b className="text-slate-800">Buena</b></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full w-[64%] rounded-full bg-emerald-500"/></div></div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2"><ShieldCheck className="text-emerald-600" size={18}/><h3 className="font-extrabold text-slate-900">Cuidado de la comunidad</h3></div>
            <p className="mt-2 text-xs leading-5 text-slate-500">Un asistente automático ayuda a detectar spam, cuentas sospechosas e inactividad. Las sanciones importantes requieren revisión humana.</p>
            <div className="mt-4 space-y-3">{[{label:'Aviso de inactividad',desc:'Primero conversa, no expulsa.'},{label:'Moderación de reportes',desc:'Prioriza casos para el equipo.'},{label:'Privacidad por defecto',desc:'Perfiles y grupos con acceso controlado.'}].map((item) => <div key={item.label} className="flex gap-3"><div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600"><Check size={15}/></div><div><div className="text-xs font-bold text-slate-800">{item.label}</div><div className="text-[11px] text-slate-400">{item.desc}</div></div></div>)}</div>
          </section>

          <section className="rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-600 p-5 text-white shadow-lg shadow-violet-200">
            <Crown className="mb-3 text-amber-200" size={22}/><h3 className="font-extrabold">Un lugar que se construye</h3><p className="mt-2 text-xs leading-5 text-violet-100">No buscamos acumular usuarios. Queremos vínculos genuinos, participación y una cultura compartida.</p><button onClick={() => setShowRules(true)} className="mt-4 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold hover:bg-white/25">Leer los principios <ArrowRight className="ml-1 inline" size={13}/></button>
          </section>

          <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center"><Lock className="mx-auto mb-2 text-slate-400" size={18}/><p className="text-[11px] font-semibold text-slate-500">Contenido privado · Solo miembros aprobados</p><p className="mt-1 text-[10px] text-slate-400">Las cifras y perfiles de esta pantalla son ficticios.</p></div>
        </aside>
      </div>

      <footer className="border-t border-slate-200 bg-white px-4 py-6 text-center text-[11px] text-slate-400"><span className="font-bold tracking-[.15em] text-slate-500">CÍRCULO</span> · Comunidad privada · Prototipo de presentación · 18+</footer>

      {notice && <div className="fixed bottom-5 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 items-start gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-sm text-white shadow-2xl"><Zap className="mt-0.5 shrink-0 text-amber-300" size={17}/><p className="flex-1 leading-5">{notice}</p><button onClick={() => setNotice('')} aria-label="Cerrar"><X size={17}/></button></div>}

      {showRules && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" onClick={() => setShowRules(false)}><section className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}><div className="flex items-center justify-between"><div className="flex items-center gap-2 text-violet-700"><Shield size={20}/><span className="text-xs font-bold uppercase tracking-widest">Carta de principios</span></div><button onClick={() => setShowRules(false)} className="rounded-lg p-2 hover:bg-slate-100"><X size={18}/></button></div><h2 className="mt-4 text-2xl font-extrabold text-slate-900">Libertad con respeto.</h2><p className="mt-2 text-sm leading-6 text-slate-500">Una comunidad para adultos que eligen participar desde la honestidad y el cuidado mutuo.</p><div className="mt-5 space-y-4">{[{n:'01',t:'Libertad',d:'Cada persona y pareja define sus propios deseos y acuerdos.'},{n:'02',t:'Consentimiento',d:'Toda interacción requiere voluntad clara, sin presión ni insistencia.'},{n:'03',t:'Respeto',d:'No se permiten humillaciones, acoso, discriminación ni exposición ajena.'},{n:'04',t:'Privacidad',d:'No compartir fuera de la comunidad contenido o datos de otras personas.'},{n:'05',t:'Participación',d:'La pertenencia se construye aportando; la inactividad se gestiona con avisos y revisión.'},{n:'06',t:'Transparencia',d:'Los perfiles, contenidos y experiencias IA deben identificarse con claridad.'}].map((rule) => <div key={rule.n} className="flex gap-3"><div className="text-xs font-extrabold text-violet-500">{rule.n}</div><div><div className="text-sm font-bold text-slate-800">{rule.t}</div><div className="mt-0.5 text-xs leading-5 text-slate-500">{rule.d}</div></div></div>)}</div><button onClick={() => setShowRules(false)} className="mt-6 w-full rounded-xl bg-violet-600 py-3 text-sm font-bold text-white hover:bg-violet-700">Entendido</button></section></div>}
    </div>
  );
}
