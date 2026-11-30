import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import { ApiError } from '@/services/api';
import { paymentService, type PaymentVerification } from '@/services/payments';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { formatDateTime, formatPrice } from '@/utils/format';

export function PaymentResultPage() {
  const [params] = useSearchParams();
  const reference = params.get('reference') ?? params.get('trxref');
  const { profile, isLoading: isAuthLoading, refreshProfile } = useAuth();
  const userId = profile?.id;
  const navigate = useNavigate();
  const [result, setResult] = useState<PaymentVerification | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!reference || !userId || isAuthLoading) return;
    let active = true;
    setResult(null);
    setError(null);
    setAuthRequired(false);
    setLoading(true);
    paymentService.verifyPayment(reference)
      .then((verification) => {
        if (!active) return;
        setResult(verification);
        if (verification.access_granted) {
          const resourceId = verification.payment.resource_id;
          if (resourceId) {
            navigate(`/materials/${resourceId}/read`, { replace: true, state: { paymentConfirmed: true } });
          }
          void refreshProfile().catch(() => {});
        }
      })
      .catch((cause) => {
        if (!active) return;
        setAuthRequired(cause instanceof ApiError && cause.status === 401);
        setError(cause instanceof Error ? cause.message : 'Unable to verify this payment.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reference, userId, isAuthLoading, retry, navigate, refreshProfile]);

  const status = result?.payment.status;
  const authNeeded = !isAuthLoading && (!userId || authRequired);
  const pending = status === 'pending';
  const paid = status === 'succeeded';
  const granted = result?.access_granted;
  const needsReview = paid && result?.payment.refund_review_status === 'pending';
  const checking = isAuthLoading || (Boolean(reference && userId) && loading);
  const backPath = result?.payment.resource_id ? `/materials/${result.payment.resource_id}` : '/materials';
  const title = !reference ? 'Payment reference missing'
    : authNeeded ? 'Sign in to check your payment'
    : checking ? 'Checking payment'
    : granted ? 'Payment confirmed. Access is active'
    : needsReview ? 'Payment confirmed. Access under review'
    : paid ? 'Payment confirmed'
    : pending ? 'Payment is pending'
    : 'Payment could not be confirmed';

  return (
    <div className="container-page max-w-lg py-12">
      <Card className="space-y-4 p-6 sm:p-8">
        <h1 className="font-display text-2xl font-bold text-ink-950" aria-live="polite">{title}</h1>
        {!reference && <p className="text-sm text-ink-600">Open payment history to check your transaction.</p>}
        {reference && authNeeded && (
          <Link className="inline-block font-semibold text-teal-700"
            to={`/login?redirect=${encodeURIComponent(`/payment/return?reference=${encodeURIComponent(reference)}`)}`}>
            Sign in with the account you paid with
          </Link>
        )}
        {reference && !authNeeded && error && <Alert tone="error">{error}</Alert>}
        {result && (
          <>
            <p className="text-sm text-ink-700">Amount · {formatPrice(result.payment.amount_minor, result.payment.currency)}</p>
            {result.access_starts_at && (
              <p className="text-sm text-ink-600">Access starts {formatDateTime(result.access_starts_at)}.</p>
            )}
            {needsReview && (
              <Alert tone="warning">Keep this reference for support. {result.payment.failure_reason}</Alert>
            )}
            {paid && !granted && !needsReview && !result.access_starts_at && (
              <p className="text-sm text-ink-600">Access is currently unavailable for this payment. Check your payment history for details.</p>
            )}
          </>
        )}
        {reference && <p className="break-all text-xs text-ink-500">Reference · {reference}</p>}
        <div className="flex flex-wrap items-center gap-4">
          {!authNeeded && !checking && reference && (pending || error) && (
            <Button variant="outline" onClick={() => setRetry((value) => value + 1)}>Check again</Button>
          )}
          <Link to={backPath} className="text-sm font-semibold text-teal-700">
            {result?.payment.resource_id ? 'Back to material' : 'Browse materials'}
          </Link>
          <Link to="/payments" className="text-sm font-semibold text-teal-700">Payment history</Link>
        </div>
      </Card>
    </div>
  );
}
