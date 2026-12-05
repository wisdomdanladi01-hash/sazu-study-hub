import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, ListChecks, Lock } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { catalogService, type CatalogResource, type ResourceAccess, type ResourceOffer } from '@/services/catalog';
import { assessmentService, type PracticeConfig } from '@/services/assessments';
import { paymentService } from '@/services/payments';
import { API_BASE_URL, ApiError } from '@/services/api';
import { useRecentlyViewed } from '@/hooks/useRecentlyViewed';
import type { ResourcePreview } from '@/types';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PassTerms } from '@/components/PassTerms';
import { ResourceCard } from '@/components/ResourceCard';
import { CourseVideoPlayer } from '@/components/CourseVideoPlayer';
import { StudyPlanLink } from '@/components/StudyPlanner';
import { formatDateTime, formatPrice } from '@/utils/format';

export function ResourceDetailPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { profile, isLoading } = useAuth();
  const { add: rememberMaterial } = useRecentlyViewed();
  const staffPreview = new URLSearchParams(location.search).get('staffPreview') === '1';
  const previousCatalog = location.state?.catalogPath;
  const catalogPath = typeof previousCatalog === 'string' && previousCatalog.startsWith('/materials?')
    ? previousCatalog
    : '/materials';
  const detailPath = `/materials/${id}`;
  const loginPath = `/login?redirect=${encodeURIComponent(detailPath)}`;
  const [data, setData] = useState<{ resource: CatalogResource; access: ResourceAccess } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [checkout, setCheckout] = useState<number | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [practice, setPractice] = useState<PracticeConfig[]>([]);
  const [related, setRelated] = useState<CatalogResource[]>([]);
  const [preview, setPreview] = useState<ResourcePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    if (isLoading) return;
    let active = true;
    setData(null);
    setError(null);
    setPreview(null);
    setPreviewError(null);
    setPreviewLoading(false);
    setPractice([]);
    setRelated([]);
    Promise.all([catalogService.getResource(id), catalogService.getResourceAccess(id, staffPreview)])
      .then(([resource, access]) => {
        if (!active) return;
        if (!resource) throw new Error('This material is unavailable.');
        setData({ resource, access });
        if (!staffPreview) rememberMaterial(resource.id);
        void assessmentService.list(Number(id)).then((items) => { if (active) setPractice(items); }).catch(() => {});
        void catalogService.getRelatedResources(resource).then((items) => { if (active) setRelated(items); }).catch(() => {});
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Unable to load this material.');
      });
    return () => { active = false; };
  }, [id, isLoading, profile?.id, staffPreview, retry, rememberMaterial]);

  async function openPreview() {
    setPreviewError(null);
    setPreviewLoading(true);
    try {
      setPreview(await catalogService.getResourcePreview(id));
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        navigate(loginPath, { state: { catalogPath } });
      } else {
        setPreviewError(cause instanceof Error ? cause.message : 'Unable to load the preview.');
      }
    } finally {
      setPreviewLoading(false);
    }
  }

  async function unlock(offer: ResourceOffer) {
    setCheckoutError(null);
    setCheckout(offer.package_id);
    try {
      const payment = await paymentService.initializePayment(offer.package_id, {
        resourceId: Number(id), expectedAmountMinor: offer.amount_minor,
      });
      window.location.assign(payment.checkout_url);
    } catch (cause) {
      setCheckoutError(cause instanceof Error ? cause.message : 'Unable to start checkout.');
      setCheckout(null);
    }
  }

  if (error) {
    return (
      <div className="container-page py-12 space-y-4">
        <Alert tone="error" title="Unable to load material">{error}</Alert>
        <Button onClick={() => setRetry((value) => value + 1)}>Retry</Button>
        <Link to={catalogPath} className="ml-4 text-sm font-semibold text-teal-700">Back to materials</Link>
      </div>
    );
  }
  if (!data) return <p role="status" className="container-page py-12 text-sm text-ink-600">Loading material…</p>;

  const { resource, access } = data;
  const reviewPath = practice.length === 1
    ? `/practice/${practice[0].id}?resource=${resource.id}`
    : `/practice?resource=${resource.id}`;
  const previewUrl = preview?.preview_url
    ? new URL(preview.preview_url, new URL(API_BASE_URL, window.location.origin)).href
    : null;

  return (
    <div className="container-page py-6 sm:py-8">
      <Link to={catalogPath} className="inline-flex items-center gap-1 text-sm font-semibold text-teal-700">
        <ArrowLeft className="h-4 w-4" /> Back to materials
      </Link>
      {staffPreview && (
        <Alert tone="info" className="mt-4" title={resource.is_published ? 'Published material' : 'Draft preview'}>
          Staff can open the saved document here. The access options show what is configured for students at its level.
        </Alert>
      )}
      <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_22rem]">
        <section className="min-w-0 space-y-5" aria-labelledby="material-title">
          <div className="flex flex-wrap gap-2">
            <Badge tone="teal">{resource.type}</Badge>
            {resource.session && <Badge tone="neutral">{resource.session}</Badge>}
            {resource.level && <Badge tone="neutral">Level {resource.level}</Badge>}
            {resource.semester && <Badge tone="neutral">{resource.semester} semester</Badge>}
          </div>
          <div>
            <h1 id="material-title" className="font-display text-2xl font-bold text-ink-950 sm:text-3xl">{resource.title}</h1>
            {resource.courseId !== '0' && (
              <p className="mt-2 font-medium text-ink-600">{resource.course.code} · {resource.course.title}</p>
            )}
          </div>
          {resource.description && <p className="text-sm leading-relaxed text-ink-700">{resource.description}</p>}
          {access.allowed && resource.videoUrl && (
            <CourseVideoPlayer
              key={`${resource.id}-${profile?.id ?? 'guest'}`}
              resourceId={Number(resource.id)}
              videoUrl={resource.videoUrl}
              userId={staffPreview ? undefined : profile?.id}
            />
          )}
          {resource.sourceNote && (
            <p className="text-sm text-ink-600"><strong>Source</strong> · {resource.sourceNote}</p>
          )}
          {(resource.previewAvailable || preview || previewError) && (
            <Card className="p-4 sm:p-5">
              {!preview && (
                <Button variant="outline" loading={previewLoading} onClick={() => void openPreview()}>Preview</Button>
              )}
              {previewError && <Alert tone="error" className="mt-3">{previewError}</Alert>}
              {preview?.preview_content && (
                <div className="max-h-96 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-ink-800">
                  {preview.preview_content}
                </div>
              )}
              {previewUrl && preview?.preview_type === 'image' && (
                <img src={previewUrl} alt={`Sample from ${resource.title}`} className="mx-auto max-h-96" />
              )}
              {previewUrl && preview?.preview_type === 'pdf' && (
                <a href={previewUrl} target="_blank" rel="noreferrer" className="font-semibold text-teal-700">
                  Open PDF preview
                </a>
              )}
              {preview && !preview.preview_content && !previewUrl && (
                <p className="text-sm text-ink-600">{preview.message ?? 'A sample is currently unavailable.'}</p>
              )}
            </Card>
          )}
        </section>
        <aside className="space-y-4">
          <Card className="space-y-4 p-5">
            <h2 className="font-display font-bold text-ink-950">Material access</h2>
            {access.allowed && (
              <>
                {access.expires_at && <p className="text-sm text-ink-600">Access ends {formatDateTime(access.expires_at)}.</p>}
                {resource.videoUrl ? (
                  <p className="text-sm font-medium text-teal-800">Video lesson available on this page.</p>
                ) : (
                  <Button fullWidth leftIcon={<BookOpen className="h-4 w-4" />} onClick={() => navigate(`${detailPath}/read`, { state: { catalogPath, staffPreview } })}>
                    {staffPreview ? 'Preview in reader' : 'Read material'}
                  </Button>
                )}
                {profile && !staffPreview && (
                  <StudyPlanLink task={{ title: resource.title, resource_id: Number(resource.id) }}>Add to study plan</StudyPlanLink>
                )}
              </>
            )}
            {access.reason === 'sign_in_required' && (
              <Button fullWidth leftIcon={<Lock className="h-4 w-4" />} onClick={() => navigate(loginPath, { state: { catalogPath } })}>Sign in to access</Button>
            )}
            {access.reason === 'verification_required' && (
              <Link to="/onboarding" className="block text-sm font-semibold text-teal-700">Complete student verification</Link>
            )}
            {checkoutError && <Alert tone="error">{checkoutError}</Alert>}
            {access.offers.length > 0 && (
              <div className="space-y-3" role="group" aria-label="Passes that cover this material">
                {access.offers.map((offer) => (
                  <article key={offer.package_id} className="overflow-hidden rounded-2xl border border-ink-200">
                    <header className="border-b border-ink-100 bg-teal-50/75 px-4 py-3">
                      <h3 id={`material-pass-${offer.package_id}`} className="break-words font-display text-sm font-bold text-ink-950">{offer.name}</h3>
                      <p className="mt-1 font-display text-2xl font-extrabold tracking-tight text-ink-950">{formatPrice(offer.amount_minor, offer.currency)}</p>
                    </header>
                    <div className="px-4 pb-4 pt-1">
                      <PassTerms packageType={offer.package_type} coverage={offer.coverage} startsAt={offer.starts_at} endsAt={offer.expires_at} />
                      {!staffPreview && (
                        <Button fullWidth type="button" size="sm" className="mt-3" loading={checkout === offer.package_id} disabled={checkout !== null}
                          aria-describedby={`material-pass-${offer.package_id}`}
                          rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />} onClick={() => void unlock(offer)}>
                          Continue to checkout
                        </Button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
            {checkoutError && <Button variant="ghost" size="sm" onClick={() => {
              setCheckoutError(null);
              setRetry((value) => value + 1);
            }}>Refresh access options</Button>}
            {access.reason === 'subscription_required' && access.offers.length === 0 && (
              <p className="text-sm text-ink-600">No available pass covers this material for your account.</p>
            )}
            {access.reason === 'unavailable' && <p className="text-sm text-ink-600">This material is unavailable.</p>}
            {staffPreview && access.offers.length === 0 && resource.accessPolicy !== 'public' && (
              <p className="text-sm text-ink-600">No active pass matches this material’s current settings.</p>
            )}
          </Card>
          {!!practice.length && (
            <Link to={reviewPath} className="inline-flex items-center gap-2 text-sm font-semibold text-teal-700">
              <ListChecks className="h-4 w-4" /> {practice.length === 1 ? 'Practice from this material' : 'View linked practice tests'}
            </Link>
          )}
        </aside>
      </div>
      {!!related.length && (
        <section className="mt-10" aria-labelledby="related-materials">
          <h2 id="related-materials" className="mb-3 font-display text-lg font-bold text-ink-950">More from this course</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((item) => <ResourceCard key={item.id} course={item.course} resource={item} catalogPath={catalogPath} />)}
          </div>
        </section>
      )}
    </div>
  );
}
