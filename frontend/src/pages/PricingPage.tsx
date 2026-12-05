import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, CalendarDays, FileText, GraduationCap, Layers, Receipt, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { paymentService, type SubscriptionPackage } from '@/services/payments';
import { PassTerms } from '@/components/PassTerms';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { formatPrice } from '@/utils/format';

const semesterPass = {
  label: 'Semester pass', icon: CalendarDays, order: 0,
  summary: 'Access eligible materials for the selected semester and academic level.',
};

const documentPass = {
  label: 'Material pass', icon: FileText, order: 4,
  summary: 'Open a handout or past paper to see the access options for that document.',
};

const passDetails = {
  subscription: semesterPass,
  semester: semesterPass,
  session: { label: 'Session pass', icon: Layers, order: 1, summary: 'Study across the academic session with access to eligible materials at your level.' },
  level: { label: 'Level pass', icon: GraduationCap, order: 2, summary: 'Access eligible materials at the academic level shown below.' },
  course: { label: 'Course pass', icon: BookOpen, order: 3, summary: 'Access eligible materials and practice for the listed course through its selected semester.' },
  resource: documentPass,
  resource_package: documentPass,
} satisfies Record<SubscriptionPackage['package_type'], typeof semesterPass>;

function isDocumentPass(pkg: SubscriptionPackage) {
  return pkg.package_type === 'resource' || pkg.package_type === 'resource_package';
}

function AccessPassCard({ pkg, signedIn, pendingId, onCheckout }: {
  pkg: SubscriptionPackage;
  signedIn: boolean;
  pendingId: number | null;
  onCheckout: () => void;
}) {
  const forDocument = isDocumentPass(pkg);
  const { label, icon: Icon, summary } = passDetails[pkg.package_type];
  const amount = pkg.effective_price_minor ?? pkg.price_minor;
  const discounted = amount < pkg.price_minor;
  const subscriberPrice = pkg.subscriber_price_minor;
  const titleId = `access-pass-${pkg.id}`;

  return (
    <Card as="article" className={`flex min-w-0 flex-col overflow-hidden rounded-3xl border-ink-200 ${forDocument ? 'lg:grid lg:grid-cols-2' : ''}`}>
      <header className={`space-y-3 border-ink-100 bg-gradient-to-br from-teal-50 to-white p-5 sm:p-6 ${forDocument ? 'border-b lg:border-b-0 lg:border-r' : 'border-b lg:min-h-[13.5rem]'}`}>
        <div className="flex items-center gap-2.5 text-sm font-semibold text-teal-800">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-teal-800 shadow-soft">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          {label}
        </div>
        <h3 id={titleId} className="break-words font-display text-xl font-extrabold leading-snug tracking-tight text-ink-950">{pkg.name}</h3>
        <p className="text-sm leading-relaxed text-ink-700">{summary}</p>
      </header>
      <div className="flex min-w-0 flex-1 flex-col p-5 sm:p-6">
        <div className={`mb-3 ${forDocument ? '' : 'lg:min-h-16'}`}>
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <p className="break-words font-display text-3xl font-extrabold tracking-tight text-ink-950 sm:text-4xl">{formatPrice(amount, pkg.currency)}</p>
            {discounted && <p className="text-sm text-ink-600 line-through" aria-label={`Standard price ${formatPrice(pkg.price_minor, pkg.currency)}`}>{formatPrice(pkg.price_minor, pkg.currency)}</p>}
          </div>
          {discounted ? (
            <p className="mt-1 text-sm font-semibold text-teal-800">Your subscriber price</p>
          ) : subscriberPrice != null && subscriberPrice < amount ? (
            <p className="mt-1 text-sm font-semibold text-teal-800">{formatPrice(subscriberPrice, pkg.currency)} with an active subscription</p>
          ) : null}
        </div>
        <PassTerms packageType={pkg.package_type} coverage={pkg.target_name} startsAt={pkg.access_starts_at} endsAt={pkg.access_expires_at} />
        <div className="mt-auto pt-4">
          {forDocument ? (
            <Link to={pkg.resource_id ? `/materials/${pkg.resource_id}` : '/materials'} aria-describedby={titleId}
              className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-900 transition-colors hover:border-teal-300 hover:bg-teal-50 focus-visible:outline-teal-600">
              {pkg.resource_id ? 'View material' : 'Choose a material'} <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
          ) : (
            <Button fullWidth type="button" loading={pendingId === pkg.id} disabled={pendingId !== null} aria-describedby={titleId}
              rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />} onClick={onCheckout}>
              {signedIn ? 'Continue to checkout' : 'Sign in to buy'}
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}

export function PricingPage() {
  const { profile, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [packages, setPackages] = useState<SubscriptionPackage[] | null>(null);
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    setPackages(null);
    setLoadError(null);
    paymentService.listPackages()
      .then((items) => { if (active) setPackages(items); })
      .catch((cause) => {
        if (active) setLoadError(cause instanceof Error ? cause.message : 'Unable to load access passes.');
      });
    return () => { active = false; };
  }, [authLoading, profile?.id, retry]);

  async function checkout(pkg: SubscriptionPackage) {
    if (!profile) {
      navigate('/login?redirect=%2Fpricing');
      return;
    }
    if (pendingId !== null) return;
    setPendingId(pkg.id);
    setCheckoutError(null);
    try {
      const payment = await paymentService.initializePayment(pkg.id, {
        expectedAmountMinor: pkg.effective_price_minor ?? pkg.price_minor,
      });
      window.location.assign(payment.checkout_url);
    } catch (cause) {
      setCheckoutError(cause instanceof Error ? cause.message : 'Unable to start checkout.');
      setPendingId(null);
    }
  }

  const studyPasses = packages
    ?.filter((pkg) => !isDocumentPass(pkg))
    .sort((first, second) => passDetails[first.package_type].order - passDetails[second.package_type].order) ?? [];
  const materialPasses = packages?.filter(isDocumentPass) ?? [];

  return (
    <div>
      <section className="border-b border-ink-900 bg-ink-950 bg-[radial-gradient(ellipse_at_top_right,_#134346,_#0a1730_65%)]">
        <div className="container-page grid items-center gap-6 py-9 sm:py-12 lg:grid-cols-[1.3fr_0.7fr] lg:gap-12">
          <div>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl">Access passes</h1>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-ink-100 sm:text-lg">Compare prices, coverage and access dates for the materials you need.</p>
            <p className="mt-4 flex items-center gap-2 text-sm font-medium text-teal-200"><ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" /> One-time payments through Paystack</p>
          </div>
          <div className="rounded-2xl border border-white/20 bg-white/5 p-4 sm:p-5">
            <h2 className="font-display text-lg font-bold text-white">Buying a single material?</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-100">Open a handout or past paper to see your access options.</p>
            <Link to="/materials" className="mt-3 inline-flex items-center gap-2 rounded-md text-sm font-semibold text-teal-200 hover:underline focus-visible:outline-teal-200">Find a material <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
          </div>
        </div>
      </section>

      <div className="container-page space-y-8 py-8 sm:space-y-10 sm:py-10">
        {checkoutError && (
          <Alert tone="error" className="space-y-2">
            <p>{checkoutError}</p>
            <Button size="sm" variant="outline" onClick={() => {
              setCheckoutError(null);
              setRetry((value) => value + 1);
            }}>Refresh passes</Button>
          </Alert>
        )}
        {loadError ? (
          <div className="space-y-3">
            <Alert tone="error">{loadError}</Alert>
            <Button variant="outline" onClick={() => setRetry((value) => value + 1)}>Retry</Button>
          </div>
        ) : packages === null ? (
          <Card className="p-5"><p role="status" className="text-sm text-ink-600">Loading passes…</p></Card>
        ) : packages.length === 0 ? (
          <Card className="p-5 text-sm text-ink-600">There are no passes available for purchase right now.</Card>
        ) : (
          <>
            {studyPasses.length > 0 && (
              <section aria-labelledby="study-pass-title">
                <h2 id="study-pass-title" className="font-display text-2xl font-extrabold tracking-tight text-ink-950">Study passes</h2>
                <p className="mt-1 text-sm leading-relaxed text-ink-600">Student verification is required to buy a study pass.</p>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {studyPasses.map((pkg) => (
                    <AccessPassCard key={pkg.id} pkg={pkg} signedIn={!!profile} pendingId={pendingId} onCheckout={() => void checkout(pkg)} />
                  ))}
                </div>
              </section>
            )}
            {materialPasses.length > 0 && (
              <section aria-labelledby="material-pass-title">
                <h2 id="material-pass-title" className="font-display text-2xl font-extrabold tracking-tight text-ink-950">Single-material passes</h2>
                <div className="mt-4 grid gap-4">
                  {materialPasses.map((pkg) => (
                    <AccessPassCard key={pkg.id} pkg={pkg} signedIn={!!profile} pendingId={pendingId} onCheckout={() => void checkout(pkg)} />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
        <aside className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-200 bg-white p-4 sm:px-5">
          <p className="flex items-center gap-2 text-sm text-ink-700"><Receipt className="h-5 w-5 shrink-0 text-teal-800" aria-hidden="true" /> Track a payment or check its status.</p>
          <Link to={profile ? '/payments' : '/login?redirect=%2Fpayments'} className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-800 hover:underline">Payment history <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        </aside>
      </div>
    </div>
  );
}
