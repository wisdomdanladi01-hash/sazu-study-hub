import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, CloudDownload, Trash2, WifiOff } from 'lucide-react';
import { ApiError, getAccessToken } from '@/services/api';
import { viewerService, type ViewerManifest } from '@/services/viewer';
import { lastOfflineUser, offlineStore, offlineSupported, rememberOfflineUser, type OfflineItem } from '@/services/offline';
import { readingProgress, saveReadingProgress } from '@/services/readingProgress';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';
import { formatDateTime } from '@/utils/format';

type LoadPage = (page: number) => Promise<Blob>;
type DocumentPage = { kind: 'image' | 'text'; content: string };
type ReaderDocument =
  | { mode: 'online'; manifest: ViewerManifest }
  | { mode: 'offline'; item: OfflineItem };

function ReaderPage({ number, kind, load, onRead, zoom, watermark }: {
  number: number;
  kind: 'image' | 'text';
  load: LoadPage;
  onRead: (page: number) => void;
  zoom: number;
  watermark?: string;
}) {
  const [content, setContent] = useState<DocumentPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    let objectUrl: string | undefined;
    setError(null);
    setContent(null);
    load(number)
      .then(async (blob) => {
        if (kind === 'text') {
          const text = await blob.text();
          if (active) setContent({ kind, content: text });
        } else if (active) {
          objectUrl = URL.createObjectURL(blob);
          setContent({ kind, content: objectUrl });
        }
        if (active) onRead(number);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'This page could not be loaded.');
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [kind, load, number, onRead, retry]);

  if (error) {
    return (
      <Card className="space-y-3 p-5">
        <Alert tone="error">{error}</Alert>
        <Button variant="outline" onClick={() => setRetry((value) => value + 1)}>Retry page {number}</Button>
      </Card>
    );
  }
  if (!content) return <Card className="p-8 text-center"><p role="status">Loading page {number}…</p></Card>;

  if (content.kind === 'image') {
    return (
      <div className="overflow-auto rounded-xl border border-ink-200 bg-white">
        <img src={content.content} alt={`Document page ${number}`} draggable={false}
          style={{ width: `${zoom}%`, maxWidth: 'none' }} className="block h-auto" />
      </div>
    );
  }

  return (
    <article className="relative overflow-hidden whitespace-pre-wrap break-words rounded-xl border border-ink-200 bg-white p-5 leading-relaxed text-ink-900 sm:p-9"
      style={{ fontSize: `${zoom}%` }}>
      {watermark && <span aria-hidden="true" className="pointer-events-none absolute inset-0 grid -rotate-12 place-items-center text-ink-400/25">{watermark}</span>}
      <div className="relative">{content.content}</div>
    </article>
  );
}

export function ResourceViewerPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const [params] = useSearchParams();
  const wantsOffline = params.get('offline') === '1';
  const resourceId = Number(id);
  const staffPreview = location.state?.staffPreview === true;
  const detailPath = `/materials/${id}${staffPreview ? '?staffPreview=1' : ''}`;
  const [document, setDocument] = useState<ReaderDocument | null>(null);
  const [saved, setSaved] = useState<OfflineItem | null>(null);
  const [error, setError] = useState<{ message: string; status: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState<{ done: number; total: number } | null>(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setDocument(null);
    setSaved(null);
    setError(null);
    setNotice(null);
    setZoom(100);

    function restore(userId: number, version: string, count: number) {
      const progress = readingProgress(userId, resourceId)[0];
      setPage(progress?.version === version ? Math.max(1, Math.min(count, progress.page)) : 1);
    }

    async function openOffline(reason: { message: string; status: number }) {
      const userId = lastOfflineUser();
      const item = userId !== null && offlineSupported()
        ? await offlineStore.get(userId, resourceId).catch(() => null)
        : null;
      if (!active) return;
      if (!item) {
        setError(reason);
        return;
      }
      restore(item.userId, item.version, item.kinds.length);
      setSaved(item);
      setDocument({ mode: 'offline', item });
    }

    async function open() {
      if (wantsOffline || !navigator.onLine) {
        await openOffline({ status: 0, message: 'This material is currently unavailable offline on this device.' });
        return;
      }
      if (!getAccessToken()) {
        setError({ status: 401, message: 'Sign in to open this material.' });
        return;
      }
      try {
        const manifest = await viewerService.getManifest(resourceId);
        if (!active) return;
        rememberOfflineUser(manifest.user_id);
        restore(manifest.user_id, manifest.version, manifest.page_count);
        setDocument({ mode: 'online', manifest });
        const item = await offlineStore.get(manifest.user_id, resourceId).catch(() => null);
        if (active) setSaved(item);
      } catch (cause) {
        if (!active) return;
        const reason = {
          status: cause instanceof ApiError ? cause.status : 0,
          message: cause instanceof Error ? cause.message : 'Unable to open this material.',
        };
        if (reason.status === 0) await openOffline(reason);
        else setError(reason);
      }
    }
    void open();
    return () => { active = false; };
  }, [resourceId, wantsOffline, retry]);

  const manifest = document?.mode === 'online' && document.manifest.resource_id === resourceId ? document.manifest : null;
  const offlineItem = document?.mode === 'offline' && document.item.resourceId === resourceId ? document.item : null;
  const current = manifest
    ? { title: manifest.title, owner: manifest.user_id, version: manifest.version }
    : offlineItem && { title: offlineItem.title, owner: offlineItem.userId, version: offlineItem.version };
  const owner = current?.owner;
  const title = current?.title;
  const version = current?.version;
  const kinds = manifest?.pages.map((entry) => entry.kind) ?? offlineItem?.kinds ?? [];
  const loadOnline = useCallback<LoadPage>((number) => viewerService.fetchPage(resourceId, number), [resourceId]);
  const loadOffline = useCallback<LoadPage>(
    (number) => offlineItem ? offlineStore.readPage(offlineItem, number) : Promise.reject(new Error('Offline copy unavailable.')),
    [offlineItem],
  );
  const rememberPage = useCallback((number: number) => {
    if (owner !== undefined && title && version && !staffPreview) {
      saveReadingProgress(owner, { resourceId, title, version, page: number });
    }
  }, [owner, title, version, resourceId, staffPreview]);

  const offlineExpiry = offlineItem?.expiresAt;
  useEffect(() => {
    if (!offlineExpiry) return;
    // The offline store also checks expiry before returning bytes for each page.
    let timer: number | undefined;
    function checkExpiry() {
      const remaining = Date.parse(offlineExpiry!) - Date.now();
      if (remaining > 0) {
        timer = window.setTimeout(checkExpiry, Math.min(remaining, 2_147_483_647));
        return;
      }
      setDocument(null);
      setError({ status: 0, message: 'This offline copy expired. Reconnect to open the online version.' });
    }
    checkExpiry();
    return () => window.clearTimeout(timer);
  }, [offlineExpiry]);

  async function saveOffline() {
    if (!manifest) return;
    setSaving({ done: 0, total: manifest.page_count });
    setNotice(null);
    try {
      const item = await offlineStore.save(manifest, loadOnline, (done, total) => setSaving({ done, total }));
      setSaved(item);
      setNotice(`Offline copy available until ${formatDateTime(item.expiresAt)}.`);
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : 'Unable to save this material.');
    } finally {
      setSaving(null);
    }
  }

  async function removeOffline() {
    if (!saved) return;
    try {
      await offlineStore.remove(saved.id);
      setSaved(null);
      setNotice('Offline copy removed.');
    } catch {
      setNotice('Unable to remove the offline copy. Please try again.');
    }
  }

  if (error) {
    return (
      <div className="container-page max-w-xl space-y-4 py-10">
        <Alert tone="error" title="Unable to open material">{error.message}</Alert>
        <div className="flex flex-wrap items-center gap-4">
          {error.status === 401 && (
            <Link to={`/login?redirect=${encodeURIComponent(`/materials/${id}/read`)}`} state={location.state}
              className="font-semibold text-teal-700">Sign in</Link>
          )}
          {error.status !== 401 && error.status !== 403 && (
            <Button variant="outline" onClick={() => setRetry((value) => value + 1)}>Retry</Button>
          )}
          <Link to={wantsOffline ? '/offline' : detailPath} state={location.state} className="text-sm font-semibold text-teal-700">
            {wantsOffline ? 'Offline library' : error.status === 403 ? 'View material access options' : 'Back to material'}
          </Link>
          {wantsOffline && <Link to={`/materials/${id}/read`} className="text-sm font-semibold text-teal-700">Open online</Link>}
        </div>
      </div>
    );
  }

  if (!current) return <p role="status" className="container-page py-12 text-sm text-ink-600">Opening material…</p>;
  const kind = kinds[page - 1];
  const savedForCurrentMaterial = saved?.resourceId === resourceId && saved.version === version;

  return (
    <div className="container-page max-w-4xl space-y-4 py-6 sm:py-8" onContextMenu={(event) => event.preventDefault()}>
      <Link to={offlineItem ? '/offline' : detailPath} state={location.state} className="inline-flex items-center gap-2 text-sm font-semibold text-teal-700">
        <ArrowLeft className="h-4 w-4" /> {offlineItem ? 'Offline library' : 'Back to material'}
      </Link>
      <h1 className="font-display text-2xl font-bold text-ink-950">{current.title}</h1>
      {offlineItem && (
        <Badge tone="neutral"><WifiOff className="h-3 w-3" /> Offline until {formatDateTime(offlineItem.expiresAt)}</Badge>
      )}
      {location.state?.paymentConfirmed && <Alert tone="success">Payment confirmed. Your material is open.</Alert>}
      {notice && <Alert tone="info">{notice}</Alert>}
      {manifest?.message && <Alert tone="warning">{manifest.message}</Alert>}
      {manifest?.offline_allowed && offlineSupported() && !staffPreview && (
        <div className="flex flex-wrap items-center gap-3">
          {savedForCurrentMaterial && saved ? (
            <>
              <span className="text-xs text-ink-600">Saved until {formatDateTime(saved.expiresAt)}</span>
              <Button size="sm" variant="ghost" leftIcon={<Trash2 className="h-4 w-4" />} onClick={() => void removeOffline()}>Remove offline copy</Button>
            </>
          ) : (
            <Button size="sm" variant="outline" loading={saving !== null} leftIcon={<CloudDownload className="h-4 w-4" />} onClick={() => void saveOffline()}>
              {saving ? `Saving ${saving.done} of ${saving.total} pages` : 'Save for offline'}
            </Button>
          )}
          <Link to="/offline" className="text-sm font-semibold text-teal-700">Offline library</Link>
        </div>
      )}
      {kind && (
        <>
          <nav aria-label="Reader controls" className="flex flex-wrap items-center gap-2 rounded-xl border border-ink-200 bg-white p-2">
            <Button size="sm" variant="outline" aria-label="Previous page" disabled={page <= 1}
              onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <Select aria-label="Page number" value={page} onChange={(event) => setPage(Number(event.target.value))}>
              {kinds.map((_, index) => <option key={index + 1} value={index + 1}>Page {index + 1} of {kinds.length}</option>)}
            </Select>
            <Button size="sm" variant="outline" aria-label="Next page" disabled={page >= kinds.length}
              onClick={() => setPage(page + 1)}><ChevronRight className="h-4 w-4" /></Button>
            <Select aria-label="Zoom" value={zoom} onChange={(event) => setZoom(Number(event.target.value))}>
              {[100, 125, 150, 200].map((value) => <option key={value} value={value}>{value}%</option>)}
            </Select>
          </nav>
          <ReaderPage key={`${document?.mode}-${resourceId}-${version}-${page}`} number={page} kind={kind}
            load={manifest ? loadOnline : loadOffline} onRead={rememberPage} zoom={zoom} watermark={manifest?.watermark} />
        </>
      )}
    </div>
  );
}
