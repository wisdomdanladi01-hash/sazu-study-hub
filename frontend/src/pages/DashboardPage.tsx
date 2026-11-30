import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CalendarDays, CircleHelp, CreditCard, ListChecks, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { StudyWorkspace } from '@/components/StudyWorkspace';
import { ChallengingCoursesTracker } from '@/components/ChallengingCoursesTracker';
import { ResourceCard } from '@/components/ResourceCard';
import { StudentTicketsSection } from '@/components/StudentTicketsSection';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { apiRequest } from '@/services/api';
import { assessmentService, type AttemptSummary } from '@/services/assessments';
import { catalogService, type CatalogResource } from '@/services/catalog';
import { paymentService, type PaymentRecord } from '@/services/payments';
import { readingProgress } from '@/services/readingProgress';
import { formatDate, formatPrice } from '@/utils/format';

interface DashboardResponse {
  academic_profile: { programme_name: string | null; department_name: string | null; verified_level_name: string | null } | null;
  verification: { status: string };
  subscription: { status: string; is_active: boolean; ends_at: string; plan?: { name: string } | null } | null;
}

export function DashboardPage() {
  const { profile, isLoading, token } = useAuth();
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [materials, setMaterials] = useState<CatalogResource[]>([]);
  const [attempts, setAttempts] = useState<AttemptSummary[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const studentId = profile?.id;

  useEffect(() => {
    setDashboard(null);
    setMaterials([]);
    setAttempts([]);
    setPayments([]);
    if (!studentId || !token) return;
    let active = true;
    apiRequest<DashboardResponse>('/dashboard', {}, token)
      .then((data) => { if (active) setDashboard(data); }).catch(() => {});
    catalogService.featuredResources(3).then((items) => { if (active) setMaterials(items); }).catch(() => {});
    assessmentService.history().then((items) => { if (active) setAttempts(items); }).catch(() => {});
    paymentService.getPaymentHistory().then((items) => { if (active) setPayments(items); }).catch(() => {});
    return () => { active = false; };
  }, [studentId, token]);

  if (isLoading) return <p role="status" className="container-page py-16 text-sm text-ink-600">Opening your dashboard…</p>;
  if (!profile) {
    return (
      <div className="container-page max-w-lg space-y-4 py-14">
        <Alert tone="info" title="Your study dashboard">Sign in to see your plan and practice progress.</Alert>
        <Link to="/login?redirect=%2Fdashboard" className="inline-flex rounded-lg bg-teal-700 px-4 py-2.5 font-semibold text-white hover:bg-teal-800">Sign in</Link>
      </div>
    );
  }

  const studentName = profile.nickname || profile.fullName.split(' ')[0];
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

  return (
    <div className="container-page space-y-6 py-6 sm:space-y-8 sm:py-10">
      <section className="overflow-hidden rounded-[1.75rem] bg-ink-950 px-5 py-6 text-white sm:px-8 sm:py-9">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">Welcome{studentName ? `, ${studentName}` : ''}</h1>
            {academicDetails && <p className="mt-2 text-sm text-ink-200">{academicDetails}</p>}
          </div>
          <Link to="#study-plan" className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm font-semibold text-white hover:bg-white/20">
            <CalendarDays className="h-4 w-4" /> My study plan
          </Link>
        </div>
        {(reading || unfinished || latestResult) && (
          <div className="mt-6 grid gap-2 sm:grid-cols-3">
            {reading && (
              <Link to={`/materials/${reading.resourceId}/read`} className="rounded-xl border border-white/10 bg-white/5 p-3 hover:bg-white/10">
                <span className="flex items-center gap-2 text-sm font-semibold text-teal-200"><BookOpen className="h-4 w-4" /> Continue reading</span>
                <span className="mt-1 block truncate text-xs text-ink-200">{reading.title} · Page {reading.page}</span>
              </Link>
            )}
            {unfinished && (
              <Link to={`/practice/${unfinished.config_id}?attempt=${unfinished.attempt_id}`} className="rounded-xl border border-white/10 bg-white/5 p-3 hover:bg-white/10">
                <span className="flex items-center gap-2 text-sm font-semibold text-teal-200"><ListChecks className="h-4 w-4" /> Resume test</span>
                <span className="mt-1 block truncate text-xs text-ink-200">{unfinished.title}</span>
              </Link>
            )}
            {latestResult && (
              <Link to={`/practice/${latestResult.config_id}?attempt=${latestResult.attempt_id}`} className="rounded-xl border border-white/10 bg-white/5 p-3 hover:bg-white/10">
                <span className="flex items-center gap-2 text-sm font-semibold text-teal-200"><ListChecks className="h-4 w-4" /> Latest result</span>
                <span className="mt-1 block truncate text-xs text-ink-200">{latestResult.title} · {latestResult.score_percent}%</span>
              </Link>
            )}
          </div>
        )}
      </section>

      <StudyWorkspace key={profile.id} />

      <section aria-label="Your account" className="grid gap-3 md:grid-cols-3">
        <div className="space-y-2 rounded-2xl border border-ink-200 bg-white p-4">
          <h2 className="flex items-center gap-2 font-display font-bold text-ink-950"><ShieldCheck className="h-4 w-4 text-teal-700" /> Student verification</h2>
          <Badge tone={verified ? 'teal' : 'neutral'}>{verified ? 'Verified' : pendingVerification ? 'Under review' : 'Verification required'}</Badge>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
            {!verified && <Link to="/onboarding" className="font-semibold text-teal-800">{pendingVerification ? 'View status' : 'Verify student account'}</Link>}
            <Link to="/profile" className="font-semibold text-teal-800">Profile settings</Link>
          </div>
        </div>
        <div className="space-y-2 rounded-2xl border border-ink-200 bg-white p-4">
          <h2 className="flex items-center gap-2 font-display font-bold text-ink-950"><CreditCard className="h-4 w-4 text-teal-700" /> Passes and payments</h2>
          <p className="text-sm text-ink-600">
            {hasSubscription ? `${dashboard?.subscription?.plan?.name ?? 'Active subscription'}${expires ? ` · until ${formatDate(expires)}` : ''}` : 'Choose a pass from a material you want to read.'}
          </p>
          {latestPayment && <p className="text-xs text-ink-500">Most recent payment · {formatPrice(latestPayment.amount_minor, latestPayment.currency)} · {formatDate(latestPayment.created_at)}</p>}
          <div className="flex flex-wrap gap-3 text-sm">
            <Link to="/pricing" className="font-semibold text-teal-800">View passes</Link>
            <Link to="/payments" className="font-semibold text-teal-800">Payment history</Link>
          </div>
        </div>
        <div className="space-y-2 rounded-2xl border border-ink-200 bg-white p-4">
          <h2 className="flex items-center gap-2 font-display font-bold text-ink-950"><CircleHelp className="h-4 w-4 text-teal-700" /> Study resources</h2>
          <div className="flex flex-wrap gap-3 text-sm">
            <Link to="/courses" className="font-semibold text-teal-800">Course catalogue</Link>
            <Link to="/offline" className="font-semibold text-teal-800">Offline library</Link>
            <Link to="/help" className="font-semibold text-teal-800">Help</Link>
          </div>
        </div>
      </section>

      {!!materials.length && (
        <section aria-labelledby="published-materials">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="published-materials" className="font-display text-xl font-bold text-ink-950">Recently published materials</h2>
            <Link to="/materials" className="inline-flex items-center gap-1 text-sm font-semibold text-teal-800">Browse materials <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {materials.map((material) => <ResourceCard key={material.id} resource={material} course={material.course} />)}
          </div>
        </section>
      )}

      <details className="space-y-3">
        <summary className="cursor-pointer font-semibold text-ink-800">Course notes on this device</summary>
        <ChallengingCoursesTracker />
      </details>
      <StudentTicketsSection />
    </div>
  );
}
