import { formatDateTime } from '@/utils/format';

interface PassTermsProps {
  coverage?: string | null;
  packageType?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
}

export function PassTerms({ coverage, packageType, startsAt, endsAt }: PassTermsProps) {
  if (!coverage && !startsAt && !endsAt) return null;
  const startsLater = startsAt && Date.parse(startsAt) > Date.now();
  const term = packageType === 'session'
    ? 'session'
    : packageType === 'semester' || packageType === 'subscription' || packageType === 'course'
      ? 'semester'
      : null;

  return (
    <dl className="divide-y divide-ink-100 text-sm">
      {coverage && (
        <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-baseline gap-2 py-2.5">
          <dt className="font-medium text-ink-600">Coverage</dt>
          <dd className="break-words font-semibold text-ink-950">{coverage}</dd>
        </div>
      )}
      {startsAt && (
        <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-baseline gap-2 py-2.5">
          <dt className="font-medium text-ink-600">Start date</dt>
          <dd className="font-semibold text-ink-950">{term ? (startsLater ? `Beginning of ${term}` : 'After payment confirmation') : startsLater ? formatDateTime(startsAt) : 'After payment confirmation'}</dd>
        </div>
      )}
      {endsAt && (
        <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-baseline gap-2 py-2.5">
          <dt className="font-medium text-ink-600">End date</dt>
          <dd className="font-semibold text-ink-950">{term ? `End of ${term}` : formatDateTime(endsAt)}</dd>
        </div>
      )}
    </dl>
  );
}
