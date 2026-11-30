import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import { paymentService, type SubscriptionPackage } from '@/services/payments';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { formatDateTime, formatPrice } from '@/utils/format';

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

  return (
    <div className="container-page space-y-6 py-8 sm:py-10">
      <div>
        <h1 className="font-display text-3xl font-bold text-ink-950">Access passes</h1>
        <p className="mt-2 text-sm text-ink-600">Open a material to see the passes that cover it for your account.</p>
        <Link to="/materials" className="mt-2 inline-block text-sm font-semibold text-teal-700">Browse materials</Link>
      </div>
      {checkoutError && (
        <Alert tone="error">
          {checkoutError}
          <Button size="sm" variant="outline" className="ml-2" onClick={() => {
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
        <p role="status" className="text-sm text-ink-600">Loading passes…</p>
      ) : packages.length === 0 ? (
        <Card className="p-5 text-sm text-ink-600">There are no passes available for purchase right now.</Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {packages.map((pkg) => {
            const forDocument = pkg.package_type === 'resource' || pkg.package_type === 'resource_package';
            const price = formatPrice(pkg.effective_price_minor ?? pkg.price_minor, pkg.currency);
            const startsLater = pkg.access_starts_at && Date.parse(pkg.access_starts_at) > Date.now() + 60_000;
            return (
              <Card key={pkg.id} className="flex flex-col gap-3 p-5">
                <h2 className="font-display text-lg font-bold text-ink-950">{pkg.name}</h2>
                <p className="text-xl font-semibold text-teal-800">{price}</p>
                {pkg.target_name && <p className="text-sm font-medium text-ink-900">Coverage · {pkg.target_name}</p>}
                <div className="space-y-1 text-sm text-ink-600">
                  {startsLater && pkg.access_starts_at && <p>Starts {formatDateTime(pkg.access_starts_at)}</p>}
                  {pkg.access_expires_at && <p>Ends {formatDateTime(pkg.access_expires_at)}</p>}
                </div>
                <div className="mt-auto pt-2">
                  {forDocument ? (
                    <Link to={pkg.resource_id ? `/materials/${pkg.resource_id}` : '/materials'}
                      className="inline-block text-sm font-semibold text-teal-700">
                      {pkg.resource_id ? 'View material' : 'Choose a material'}
                    </Link>
                  ) : (
                    <Button loading={pendingId === pkg.id} disabled={pendingId !== null} onClick={() => void checkout(pkg)}>
                      {profile ? `Continue to checkout · ${price}` : 'Sign in to buy'}
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
