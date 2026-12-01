import { formatDateTime } from '@/utils/format';

interface PassTermsProps {
  coverage?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
}

export function PassTerms({ coverage, startsAt, endsAt }: PassTermsProps) {
  if (!coverage && !startsAt && !endsAt) return null;
  const startsLater = startsAt && Date.parse(startsAt) > Date.now();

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
          <dt className="font-medium text-ink-600">Starts</dt>
          <dd className="font-semibold text-ink-950">{startsLater ? formatDateTime(startsAt) : 'After payment confirmation'}</dd>
        </div>
      )}
      {endsAt && (
        <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-baseline gap-2 py-2.5">
          <dt className="font-medium text-ink-600">Ends</dt>
          <dd className="font-semibold text-ink-950">{formatDateTime(endsAt)}</dd>
        </div>
      )}
    </dl>
  );
}
