import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, BookOpen, Bookmark, CalendarDays, CircleHelp, CreditCard, FileText,
  Home, ListChecks, ShieldCheck, UserRound, LifeBuoy,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { StudyWorkspace } from '@/components/StudyWorkspace';
import { ChallengingCoursesTracker } from '@/components/ChallengingCoursesTracker';
import { ResourceCard } from '@/components/ResourceCard';
import { StudentTicketsSection } from '@/components/StudentTicketsSection';
import { useRecentlyViewed } from '@/hooks/useRecentlyViewed';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { apiRequest } from '@/services/api';
import { assessmentService, type AttemptSummary } from '@/services/assessments';
import { catalogService, type CatalogResource } from '@/services/catalog';
import { offlineStore, type OfflineItem } from '@/services/offline';
import { paymentService, type PaymentRecord } from '@/services/payments';
import { readingProgress } from '@/services/readingProgress';
import { formatDate, formatPrice } from '@/utils/format';

type DashboardSection = 'overview' | 'study' | 'materials' | 'account' | 'support';

const panelSurface = 'rounded-3xl border border-ink-100 bg-white shadow-soft';
const cardSurface = 'rounded-2xl border border-ink-200/80 bg-white shadow-sm';

interface DashboardResponse {
  academic_profile: { programme_name: string | null; department_name: string | null; verified_level_name: string | null } | null;
  verification: { status: string };
  subscription: { status: string; is_active: boolean; ends_at: string; plan?: { name: string } | null } | null;
}

export function DashboardPage() {
  const { profile, isLoading, token } = useAuth();
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [recentMaterials, setRecentMaterials] = useState<CatalogResource[]>([]);
  const [offlineMaterials, setOfflineMaterials] = useState<OfflineItem[]>([]);
  const [attempts, setAttempts] = useState<AttemptSummary[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [activeSection, setActiveSection] = useState<DashboardSection>('overview');
  const [offlineError, setOfflineError] = useState<string | null>(null);
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);
  const { ids: recentIds } = useRecentlyViewed();
  const studentId = profile?.id;

  useEffect(() => {
    setAvatarLoadFailed(false);
  }, [profile?.avatarUrl]);

  useEffect(() => {
    setDashboard(null);
    setAttempts([]);
    setPayments([]);
    if (!studentId || !token) return;
    let active = true;
    apiRequest<DashboardResponse>('/dashboard', {}, token)
      .then((data) => { if (active) setDashboard(data); }).catch(() => {});
    assessmentService.history().then((items) => { if (active) setAttempts(items); }).catch(() => {});
    paymentService.getPaymentHistory().then((items) => { if (active) setPayments(items); }).catch(() => {});
    return () => { active = false; };
  }, [studentId, token]);

  useEffect(() => {
    if (!studentId) {
      setRecentMaterials([]);
      setOfflineMaterials([]);
      return;
    }
    setOfflineError(null);
    let active = true;
    const userId = Number(studentId);
    void offlineStore.list(userId)
      .then((items) => { if (active) setOfflineMaterials(items); })
      .catch((cause) => {
        if (active) setOfflineError(cause instanceof Error ? cause.message : 'Unable to open your saved materials.');
      });
    void Promise.all(recentIds.slice(0, 6).map((id) => catalogService.getResource(id)))
      .then((items) => { if (active) setRecentMaterials(items.filter((item): item is CatalogResource => Boolean(item))); })
      .catch(() => { if (active) setRecentMaterials([]); });
    return () => { active = false; };
  }, [studentId, recentIds]);

  if (isLoading) return <p role="status" className="container-page py-16 text-sm text-ink-600">Opening your dashboard…</p>;
  if (!profile) {
    return (
      <div className="container-page max-w-lg space-y-4 py-14">
        <Alert tone="info" title="Your study dashboard">Sign in to see your plan and practice progress.</Alert>
        <Link to="/login?redirect=%2Fdashboard" className="inline-flex rounded-lg bg-teal-700 px-4 py-2.5 font-semibold text-white hover:bg-teal-800">Sign in</Link>
      </div>
    );
  }

  const studentName = profile.nickname?.trim() || profile.fullName.trim().split(/\s+/)[0] || 'Student';
  const academic = dashboard?.academic_profile;
  const academicDetails = [academic?.department_name ?? academic?.programme_name, academic?.verified_level_name].filter(Boolean).join(' · ');
  const reading = readingProgress(Number(profile.id))[0];
  const unfinished = attempts.find((entry) => entry.status === 'in_progress' && Date.parse(entry.expires_at) > Date.now());
  const latestResult = attempts.find((entry) => entry.score_percent !== null);
  const verification = dashboard?.verification.status ?? profile.verificationStatus;
  const verified = verification === 'verified' || verification === 'approved';
  const pendingVerification = verification === 'pending' || verification === 'needs_review';
  const hasSubscription = dashboard?.subscription?.is_active ?? profile.hasSubscription;
  const expires = dashboard?.subscription?.ends_at ?? profile.subscriptionExpiresAt;
  const latestPayment = payments[0];
  const navigation: Array<{ id: DashboardSection; label: string; icon: typeof Home }> = [
    { id: 'overview', label: 'Overview', icon: Home },
    { id: 'study', label: 'Study plan', icon: CalendarDays },
    { id: 'materials', label: 'My materials', icon: Bookmark },
    { id: 'account', label: 'Account & passes', icon: UserRound },
    { id: 'support', label: 'Support', icon: LifeBuoy },
  ];

  return (
    <div className="container-page py-5 sm:py-8">
      <header className={`${panelSurface} mb-6 flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-white to-teal-50/50 p-4 sm:p-6`}>
        <div className="flex min-w-0 items-center gap-4">
          <div className="relative grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-full border-[3px] border-white bg-gradient-to-br from-teal-50 to-ink-100 font-display text-xl font-bold text-teal-800 shadow-md ring-1 ring-teal-100 sm:h-20 sm:w-20">
            {profile.avatarUrl && !avatarLoadFailed ? (
              <img
                src={profile.avatarUrl}
                alt={`${studentName}'s profile`}
                className="absolute inset-0 h-full w-full rounded-full object-cover object-center"
                decoding="async"
                onError={() => setAvatarLoadFailed(true)}
              />
            ) : (
              <span aria-hidden="true">{studentName.charAt(0).toUpperCase()}</span>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-800">Student dashboard</p>
            <h1 className="mt-1 truncate font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-3xl">Welcome, {studentName}</h1>
            {academicDetails && <p className="mt-1 truncate text-sm text-ink-600">{academicDetails}</p>}
          </div>
        </div>
        <Link to="/profile" className="inline-flex items-center gap-2 rounded-xl border border-ink-200 px-3 py-2 text-sm font-semibold text-ink-800 transition hover:border-teal-300 hover:bg-teal-50">
          <UserRound className="h-4 w-4 text-teal-700" /> Edit profile
        </Link>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav aria-label="Dashboard sections" className={`${panelSurface} flex gap-2 overflow-x-auto p-2 lg:sticky lg:top-24 lg:flex-col lg:overflow-visible lg:p-3`}>
          {navigation.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" onClick={() => setActiveSection(id)} aria-current={activeSection === id ? 'page' : undefined}
              className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition lg:w-full ${activeSection === id ? 'bg-ink-950 text-white shadow-sm' : 'text-ink-700 hover:bg-ink-50'}`}>
              <Icon className={`h-4 w-4 ${activeSection === id ? 'text-teal-300' : 'text-teal-700'}`} aria-hidden="true" />
              {label}
            </button>
          ))}
          <Link to="/profile" className="flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-ink-700 hover:bg-ink-50 lg:w-full">
            <UserRound className="h-4 w-4 text-teal-700" aria-hidden="true" /> Edit profile
          </Link>
        </nav>

        <main className="min-w-0">
          {activeSection === 'overview' && (
            <div className="space-y-5">
              <section className={`${panelSurface} p-5 sm:p-6`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold text-ink-950">Your study at a glance</h2>
                    <p className="mt-1 text-sm text-ink-600">Pick up where you left off or jump to a dashboard section.</p>
                  </div>
                  <Badge tone={verified ? 'teal' : 'neutral'}>{verified ? 'Student verified' : pendingVerification ? 'Verification in review' : 'Verification needed'}</Badge>
                </div>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {reading && (
                    <Link to={`/materials/${reading.resourceId}/read`} className={`${cardSurface} p-4 transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-soft`}>
                      <span className="flex items-center gap-2 text-sm font-semibold text-teal-800"><BookOpen className="h-4 w-4" /> Continue reading</span>
                      <span className="mt-1 block truncate text-xs text-ink-600">{reading.title} · Page {reading.page}</span>
                    </Link>
                  )}
                  {unfinished && (
                    <Link to={`/practice/${unfinished.config_id}?attempt=${unfinished.attempt_id}`} className={`${cardSurface} p-4 transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-soft`}>
                      <span className="flex items-center gap-2 text-sm font-semibold text-teal-800"><ListChecks className="h-4 w-4" /> Resume test</span>
                      <span className="mt-1 block truncate text-xs text-ink-600">{unfinished.title}</span>
                    </Link>
                  )}
                  {latestResult && (
                    <Link to={`/practice/${latestResult.config_id}?attempt=${latestResult.attempt_id}`} className={`${cardSurface} p-4 transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-soft`}>
                      <span className="flex items-center gap-2 text-sm font-semibold text-teal-800"><ListChecks className="h-4 w-4" /> Latest result</span>
                      <span className="mt-1 block truncate text-xs text-ink-600">{latestResult.title} · {latestResult.score_percent}%</span>
                    </Link>
                  )}
                  {!reading && !unfinished && !latestResult && (
                    <Link to="/materials" className="flex items-center justify-between rounded-2xl border border-dashed border-ink-300 bg-white p-4 text-sm font-semibold text-teal-800 transition hover:border-teal-400 hover:bg-teal-50">
                      Browse course materials <ArrowRight className="h-4 w-4" />
                    </Link>
                  )}
                </div>
              </section>
              <section className="grid gap-3 sm:grid-cols-2">
                <article className={`${cardSurface} p-5`}>
                  <h3 className="flex items-center gap-2 font-display font-bold text-ink-950"><CreditCard className="h-4 w-4 text-teal-700" /> Current pass</h3>
                  <p className="mt-2 text-sm text-ink-600">{hasSubscription ? `${dashboard?.subscription?.plan?.name ?? 'Active subscription'}${expires ? ` · until ${formatDate(expires)}` : ''}` : 'No active semester subscription.'}</p>
                  <button type="button" onClick={() => setActiveSection('account')} className="mt-3 text-sm font-semibold text-teal-800 hover:underline">View passes and payments</button>
                </article>
                <article className={`${cardSurface} p-5`}>
                  <h3 className="flex items-center gap-2 font-display font-bold text-ink-950"><Bookmark className="h-4 w-4 text-teal-700" /> My materials</h3>
                  <p className="mt-2 text-sm text-ink-600">{offlineMaterials.length} saved offline · {recentMaterials.length} recently viewed</p>
                  <button type="button" onClick={() => setActiveSection('materials')} className="mt-3 text-sm font-semibold text-teal-800 hover:underline">Open my materials</button>
                </article>
              </section>
            </div>
          )}

          {activeSection === 'study' && (
            <div className="space-y-5">
              <StudyWorkspace key={profile.id} />
              <details className={`${panelSurface} p-5`}>
                <summary className="cursor-pointer font-semibold text-ink-800">Course notes and difficulty tracker</summary>
                <div className="mt-4"><ChallengingCoursesTracker /></div>
              </details>
            </div>
          )}

          {activeSection === 'materials' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div><h2 className="font-display text-xl font-bold text-ink-950">My materials</h2><p className="mt-1 text-sm text-ink-600">Your offline library and recently viewed resources.</p></div>
                <Link to="/offline" className="text-sm font-semibold text-teal-800 hover:underline">Open offline library</Link>
              </div>
              {offlineError && <Alert tone="error">{offlineError}</Alert>}
              <section aria-labelledby="offline-saved-title">
                <h3 id="offline-saved-title" className="mb-3 font-display font-bold text-ink-950">Saved for offline · {offlineMaterials.length}</h3>
                {offlineMaterials.length ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {offlineMaterials.map((item) => (
                      <Link key={item.id} to={`/materials/${item.resourceId}/read?offline=1`} className={`${cardSurface} p-4 transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-soft`}>
                        <span className="flex items-center gap-2 text-xs font-semibold text-teal-800"><Bookmark className="h-4 w-4" /> Offline copy</span>
                        <span className="mt-2 block font-display font-bold text-ink-950">{item.title}</span>
                        <span className="mt-1 block text-xs text-ink-600">Saved {formatDate(item.savedAt)} · expires {formatDate(item.expiresAt)}</span>
                      </Link>
                    ))}
                  </div>
                ) : <p className="rounded-xl border border-dashed border-ink-300 bg-white p-4 text-sm text-ink-600">No materials saved offline yet. Open a material and choose “Save for offline”.</p>}
              </section>
              <section aria-labelledby="recent-materials-title">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h3 id="recent-materials-title" className="font-display font-bold text-ink-950">Recently viewed · {recentMaterials.length}</h3>
                  <Link to="/materials" className="text-sm font-semibold text-teal-800 hover:underline">Browse materials</Link>
                </div>
                {recentMaterials.length ? (
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {recentMaterials.map((material) => <ResourceCard key={material.id} resource={material} course={material.course} />)}
                  </div>
                ) : <p className="rounded-xl border border-dashed border-ink-300 bg-white p-4 text-sm text-ink-600">Materials you open will appear here for quick access.</p>}
              </section>
            </div>
          )}

          {activeSection === 'account' && (
            <div className="space-y-4">
              <section className={`${panelSurface} p-5 sm:p-6`}>
                <h2 className="font-display text-xl font-bold text-ink-950">Account & passes</h2>
                <p className="mt-1 text-sm text-ink-600">Manage your profile, verification, access passes, and payment history.</p>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <article className="rounded-2xl border border-ink-200/70 bg-ink-50/70 p-4">
                    <h3 className="flex items-center gap-2 font-semibold text-ink-950"><ShieldCheck className="h-4 w-4 text-teal-700" /> Student verification</h3>
                    <p className="mt-2"><Badge tone={verified ? 'teal' : 'neutral'}>{verified ? 'Verified' : pendingVerification ? 'Under review' : 'Verification required'}</Badge></p>
                    {!verified && <Link to="/onboarding" className="mt-3 inline-block text-sm font-semibold text-teal-800">{pendingVerification ? 'View status' : 'Verify student account'}</Link>}
                  </article>
                  <article className="rounded-2xl border border-ink-200/70 bg-ink-50/70 p-4">
                    <h3 className="flex items-center gap-2 font-semibold text-ink-950"><CreditCard className="h-4 w-4 text-teal-700" /> Passes & payments</h3>
                    <p className="mt-2 text-sm text-ink-600">{hasSubscription ? `${dashboard?.subscription?.plan?.name ?? 'Active pass'}${expires ? ` · until ${formatDate(expires)}` : ''}` : 'No active semester subscription.'}</p>
                    {latestPayment && <p className="mt-2 text-xs text-ink-500">Latest payment · {formatPrice(latestPayment.amount_minor, latestPayment.currency)} · {formatDate(latestPayment.created_at)}</p>}
                    <div className="mt-3 flex flex-wrap gap-4 text-sm">
                      <Link to="/pricing" className="font-semibold text-teal-800">View passes</Link>
                      <Link to="/payments" className="font-semibold text-teal-800">Payment history</Link>
                    </div>
                  </article>
                </div>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Link to="/profile" className="inline-flex items-center gap-2 rounded-xl bg-ink-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-ink-800"><UserRound className="h-4 w-4" /> Edit profile details</Link>
                  <Link to="/courses" className="inline-flex items-center gap-2 rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-800 hover:bg-ink-50"><FileText className="h-4 w-4" /> Course catalogue</Link>
                  <Link to="/help" className="inline-flex items-center gap-2 rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-800 hover:bg-ink-50"><CircleHelp className="h-4 w-4" /> Help center</Link>
                </div>
              </section>
            </div>
          )}

          {activeSection === 'support' && (
            <section className={`${panelSurface} p-5 sm:p-6`}>
              <h2 className="mb-4 font-display text-xl font-bold text-ink-950">Student support</h2>
              <StudentTicketsSection />
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
