import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, CalendarDays, ChevronLeft, ChevronRight, FileText, ListChecks, Pause, Play, Search } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { ResourceCard } from '@/components/ResourceCard';
import { Button } from '@/components/ui/Button';
import { catalogService, type CatalogResource } from '@/services/catalog';

function LiveCatalogue({ items, loading }: { items: CatalogResource[]; loading: boolean }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(!document.hidden);
  const [reduceMotion, setReduceMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const activeIndex = items.length ? index % items.length : 0;

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotion = () => setReduceMotion(preference.matches);
    const updateVisibility = () => setVisible(!document.hidden);
    preference.addEventListener('change', updateMotion);
    document.addEventListener('visibilitychange', updateVisibility);
    return () => {
      preference.removeEventListener('change', updateMotion);
      document.removeEventListener('visibilitychange', updateVisibility);
    };
  }, []);

  useEffect(() => {
    if (items.length < 2 || paused || hovered || focused || !visible || reduceMotion) return;
    const interval = window.setInterval(() => setIndex((current) => (current + 1) % items.length), 5500);
    return () => window.clearInterval(interval);
  }, [items.length, paused, hovered, focused, visible, reduceMotion]);

  function move(direction: number) {
    setIndex((current) => (current + direction + items.length) % items.length);
  }

  return (
    <section aria-labelledby="live-catalogue" className="min-w-0 overflow-hidden rounded-[1.75rem] border border-teal-900/10 bg-white shadow-card"
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => setFocused(event.currentTarget.contains(event.relatedTarget as Node | null))}>
      <img src="/images/study-hub-library-small.webp" alt="" width={768} height={513}
        className="h-44 w-full object-cover object-[50%_60%] sm:h-52" />
      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="live-catalogue" className="font-display text-lg font-bold text-ink-950">Live catalogue</h2>
          {items.length > 1 && (
            <div className="flex items-center gap-1">
              <Button type="button" variant="ghost" size="sm" className="px-2"
                aria-label="Previous material" onClick={() => move(-1)}><ChevronLeft className="h-4 w-4" /></Button>
              {!reduceMotion && (
                <Button type="button" variant="ghost" size="sm" className="px-2"
                  aria-label={paused ? 'Play rotation' : 'Pause rotation'} onClick={() => setPaused((value) => !value)}>
                  {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                </Button>
              )}
              <Button type="button" variant="ghost" size="sm" className="px-2"
                aria-label="Next material" onClick={() => move(1)}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          )}
        </div>
        {items.length === 0 ? (
          <p role={loading ? 'status' : undefined} className="mt-3 rounded-xl border border-ink-100 bg-ink-50 p-4 text-sm text-ink-600">
            {loading ? 'Loading catalogue…' : 'Explore published items in the materials library.'}
          </p>
        ) : (
          <div className="relative mt-2 grid overflow-hidden rounded-xl" aria-live={paused || focused || reduceMotion ? 'polite' : 'off'}>
            {items.map((item, slide) => {
              const active = slide === activeIndex;
              return (
                <Link key={item.id} to={`/materials/${item.id}`} aria-hidden={!active} tabIndex={active ? undefined : -1}
                  className={`[grid-area:1/1] flex min-h-24 min-w-0 items-start gap-3 rounded-xl border border-ink-100 bg-ink-50 p-3.5 transition-[transform,opacity] duration-500 ease-out hover:border-teal-200 motion-reduce:transform-none motion-reduce:transition-none ${active ? 'z-10 translate-y-0 opacity-100' : 'pointer-events-none translate-y-2 opacity-0'}`}>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-teal-800"><FileText className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-teal-800">{item.type}{item.session && ` · ${item.session}`}</span>
                    <span className="mt-1 block line-clamp-2 text-sm font-semibold leading-snug text-ink-950">{item.title}</span>
                  </span>
                  <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-teal-700" />
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

export function HomePage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [materials, setMaterials] = useState<CatalogResource[] | null>(null);
  const [catalogueError, setCatalogueError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setCatalogueError(false);
    catalogService.queryResources({ sort: 'newest', pageSize: 9 })
      .then((page) => { if (active) setMaterials(page.items); })
      .catch(() => {
        if (active) {
          setMaterials([]);
          setCatalogueError(true);
        }
      });
    return () => { active = false; };
  }, [retry]);

  const dashboardPath = isAuthenticated ? '/dashboard' : '/login?redirect=%2Fdashboard';
  function search(event: FormEvent) {
    event.preventDefault();
    navigate(query.trim() ? `/materials?q=${encodeURIComponent(query.trim())}` : '/materials');
  }

  return (
    <div>
      <section className="border-b border-teal-900/10 bg-gradient-to-br from-[#f4f7ef] via-white to-teal-50/75">
        <div className="container-page grid items-center gap-8 py-10 sm:py-14 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14 lg:py-16">
          <div className="min-w-0">
            <h1 className="max-w-2xl text-pretty font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-ink-950 sm:text-5xl lg:text-[3.5rem]">
              Find the right material for what you’re studying.
            </h1>
            <p className="mt-4 max-w-lg text-base leading-relaxed text-ink-700 sm:text-lg">
              Browse past tests, exams, and handouts by course and year. Practise with linked tests and use your results to plan what to study next.
            </p>
            <form onSubmit={search} className="mt-6 flex gap-2 rounded-xl border border-ink-200 bg-white p-1.5 shadow-soft">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-500" />
                <input type="search" aria-label="Search course codes or material titles" value={query} onChange={(event) => setQuery(event.target.value)}
                  maxLength={200} placeholder="Course code or material title"
                  className="h-11 w-full rounded-lg bg-white pl-9 pr-2 text-sm text-ink-900 focus-visible:outline-teal-600" />
              </div>
              <Button type="submit">Search</Button>
            </form>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
              <Link to="/materials" className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-800 hover:underline">
                <BookOpen className="h-4 w-4" /> Browse materials
              </Link>
              <Link to="/courses" className="text-sm font-semibold text-ink-700 hover:text-teal-800 hover:underline">Course catalogue</Link>
            </div>
          </div>

          <LiveCatalogue items={materials ?? []} loading={materials === null} />
        </div>
      </section>

      <section aria-label="Study tools" className="container-page grid gap-3 py-7 sm:grid-cols-3 sm:py-9">
        {[
          { icon: BookOpen, title: 'Materials', text: 'Find a handout or past paper by its original academic session.', link: '/materials' },
          { icon: ListChecks, title: 'Practice', text: 'Take timed tests and use the explanations to review what you missed.', link: '/practice' },
          { icon: CalendarDays, title: 'Study plan', text: 'Schedule revision and get suggestions based on your practice results.', link: dashboardPath },
        ].map(({ icon: Icon, title, text, link }) => (
          <Link key={title} to={link} className="group rounded-2xl border border-ink-200 bg-white p-4 hover:border-teal-300 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-teal-50 text-teal-800"><Icon className="h-4 w-4" /></span>
              <ArrowRight className="mt-1 h-4 w-4 text-teal-800 transition-transform group-hover:translate-x-1 motion-reduce:transform-none" />
            </div>
            <h2 className="mt-3 font-display text-lg font-bold text-ink-950">{title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-ink-600">{text}</p>
          </Link>
        ))}
      </section>

      <section aria-labelledby="recent-materials" className="container-page pb-10 sm:pb-14">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 id="recent-materials" className="font-display text-xl font-bold text-ink-950 sm:text-2xl">Recently published</h2>
          <Link to="/materials" className="inline-flex items-center gap-1 text-sm font-semibold text-teal-800 hover:underline">All materials <ArrowRight className="h-4 w-4" /></Link>
        </div>
        {materials === null && <p role="status" className="rounded-xl border border-ink-100 bg-white p-5 text-sm text-ink-600">Loading materials…</p>}
        {materials?.length === 0 && (
          <div className="rounded-xl border border-dashed border-ink-200 bg-white p-5 text-sm text-ink-600">
            {catalogueError ? (
              <>The catalogue is temporarily unavailable. <button type="button" className="font-semibold text-teal-800 underline" onClick={() => {
                setMaterials(null);
                setRetry((value) => value + 1);
              }}>Retry</button></>
            ) : 'New materials appear here as they’re published.'}
          </div>
        )}
        {!!materials?.length && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {materials.slice(0, 6).map((item) => <ResourceCard key={item.id} course={item.course} resource={item} />)}
          </div>
        )}
      </section>

      <section className="border-t border-ink-100 bg-white">
        <div className="container-page flex flex-wrap items-center justify-between gap-4 py-7 sm:py-9">
          <div className="max-w-xl">
            <h2 className="font-display text-lg font-bold text-ink-950 sm:text-xl">About SAZU Study Hub</h2>
            <p className="mt-1 text-sm text-ink-600">We help SAZU students find resources, build steady study habits, and prepare for the next stage of university.</p>
          </div>
          <Link to="/about" className="inline-flex items-center gap-1 text-sm font-semibold text-teal-800 hover:underline">Read about our mission <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>
    </div>
  );
}
