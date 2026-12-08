import { useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import useSeo from '../hooks/useSeo';
import Icon from '../components/common/Icon';
import CoverImage from '../components/common/CoverImage';
import BackButton from '../components/common/BackButton';
import ImageViewer from '../components/common/ImageViewer';
import { EmptyState, ErrorState, Skeleton } from '../components/common/Feedback';
import ChannelFilter, { CHANNEL_FILTER, ChannelSelect, readChannelFilter } from '../components/channel/ChannelFilter';
import { useConfirm } from '../components/common/ConfirmDialog';
import { useGenerationHistory } from '../hooks/generationQueries';
import { getProduct } from '../api/autoBatch';
import {
  PRODUCT_VIDEO_KEYS,
  VIDEO_ACCEPT,
  VIDEO_MAX_MB,
  deleteProductVideo,
  listProductVideos,
  readVideoMeta,
  uploadProductVideo,
} from '../api/productVideos';
import { HistoryCard, cardsOf } from './PurchaseHistoryPage';

/*
 * Loại tài nguyên. tab = ?tab= của GET /generations (Lịch sử tạo ảnh): active = ảnh Creative, outfit = ảnh phối đồ.
 * Video: chủ shop tự tải lên (GET/POST /creator/products/{id}/videos); video tạo bằng Google Flow làm sau.
 */
const TYPES = [
  { value: 'image', label: 'Ảnh', icon: 'photo_library', tab: 'active', empty: 'Chưa có ảnh nào của sản phẩm này.' },
  { value: 'outfit', label: 'Phối đồ', icon: 'checkroom', tab: 'outfit', empty: 'Chưa có ảnh phối đồ nào của sản phẩm này.' },
  { value: 'video', label: 'Video', icon: 'movie', tab: null, empty: 'Chưa có video nào. Bấm "Tải video lên" để thêm.' },
];

const PAGE_SIZE = 12;

const GRID = 'grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4 xl:grid-cols-5';

/**
 * /seller/items/:id/resources: tài nguyên của 1 sản phẩm (ảnh đã tạo, ảnh phối đồ, video), lọc theo kênh.
 * Mở từ nút "Tài nguyên" trên thẻ sản phẩm. Thẻ ảnh dùng chung với Lịch sử tạo ảnh (xem, tải, tắt, tạo lại).
 */
export default function ProductResourcesPage() {
  const { id } = useParams();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const type = TYPES.find((t) => t.value === searchParams.get('type')) ?? TYPES[0];
  // Kênh: id | none (không rõ kênh); không có "Dùng chung"
  const channelParam = readChannelFilter(searchParams);
  const channel = channelParam === CHANNEL_FILTER.SHARED ? '' : channelParam;

  // Mở từ trang sản phẩm thì có sẵn sản phẩm (state), mở thẳng link thì tải lại
  const passed = location.state?.product;
  const { data: product } = useQuery({
    queryKey: ['creator', 'products', 'detail', id],
    queryFn: () => getProduct(id),
    initialData: passed && String(passed.id) === String(id) ? passed : undefined,
  });
  const title = product ? product.name || `Sản phẩm #${product.id}` : `Sản phẩm #${id}`;
  useSeo({ title: `Tài nguyên - ${title}`, noindex: true });

  const setParam = (key, value) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  return (
    <>
      <header className="sticky top-[60px] z-30 border-b border-surface-container bg-surface-container-lowest/90 px-2 py-2 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <BackButton fallback="/seller/items" />
          {product?.coverUrl && <CoverImage src={product.coverUrl} alt="" className="size-9 shrink-0 rounded-lg" />}
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold text-on-surface lg:text-lg">{title}</h1>
            <p className="text-xs text-on-surface-variant">Tài nguyên sản phẩm</p>
          </div>
        </div>
        <div role="tablist" aria-label="Loại tài nguyên" className="mt-2 flex gap-1 rounded-xl bg-surface-container-low p-1">
          {TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={type.value === t.value}
              onClick={() => setParam('type', t.value === TYPES[0].value ? '' : t.value)}
              className={`flex h-9 min-w-0 flex-1 items-center justify-center gap-1 rounded-lg px-1 text-xs font-bold transition-colors sm:text-sm ${
                type.value === t.value ? 'bg-surface-container-lowest text-on-surface shadow-sm' : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Icon name={t.icon} className="text-lg" />
              <span className="truncate">{t.label}</span>
            </button>
          ))}
        </div>
        <ChannelFilter
          value={channel}
          onChange={(v) => setParam('channel', v)}
          withShared={false}
          withNone
          noneLabel="Không rõ kênh"
          className="mt-2"
        />
      </header>

      <div className="p-4">
        {type.tab ? (
          <ImageResources key={type.value} type={type} productId={id} channel={channel} onClearChannel={() => setParam('channel', '')} />
        ) : (
          <VideoResources productId={id} channel={channel} empty={type.empty} onClearChannel={() => setParam('channel', '')} />
        )}
      </div>
    </>
  );
}

/** Ảnh / ảnh phối đồ của sản phẩm (GET /generations?tab=&product_id=&channel=), cuộn tới cuối thì tải thêm. */
function ImageResources({ type, productId, channel, onClearChannel }) {
  const [viewing, setViewing] = useState(null);
  const { data, isLoading, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useGenerationHistory(PAGE_SIZE, type.tab, {
    productId,
    channel: channel || undefined,
  });
  const cards = cardsOf(type.tab, data?.pages.flatMap((p) => p.items) ?? []);

  const sentinelRef = useRef(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasNextPage || isFetchingNextPage) return undefined;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && fetchNextPage(), { rootMargin: '400px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (isLoading) {
    return (
      <div className={GRID}>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="aspect-[3/4] !rounded-2xl" />
        ))}
      </div>
    );
  }
  if (!cards.length) {
    return (
      <EmptyState icon={channel ? 'filter_alt_off' : type.icon} message={channel ? 'Kênh này chưa có tài nguyên nào của sản phẩm.' : type.empty}>
        {channel && (
          <button type="button" onClick={onClearChannel} className="text-sm font-bold text-primary">
            Xem mọi kênh
          </button>
        )}
      </EmptyState>
    );
  }

  return (
    <>
      <ImageViewer src={viewing?.src} alt={viewing?.alt} onClose={() => setViewing(null)} />
      <div className={GRID}>
        {cards.map((c) => (
          <HistoryCard key={c.key} kind={c.kind} order={c.order} output={c.output} onView={setViewing} />
        ))}
      </div>
      {isFetchingNextPage && (
        <div className={`mt-3 lg:mt-4 ${GRID}`}>
          {Array.from({ length: 2 }, (_, i) => (
            <Skeleton key={i} className="aspect-[3/4] !rounded-2xl" />
          ))}
        </div>
      )}
      {hasNextPage && <div ref={sentinelRef} className="h-px" aria-hidden="true" />}
    </>
  );
}

const formatDuration = (sec) => (sec == null ? null : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);
const formatSize = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const formatDate = (iso) => new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });

const isVideoFile = (f) => /^video\/(mp4|quicktime)$/.test(f.type) || /\.(mp4|mov)$/i.test(f.name);

/**
 * Tab Video: chủ shop tải video lên (nhiều file, lần lượt, có % tiến độ), xem, tải về, xoá. Kênh khi tải lên mặc định =
 * kênh đang lọc. Ảnh bìa + độ dài do trình duyệt đọc từ video trước khi gửi.
 */
function VideoResources({ productId, channel, empty, onClearChannel }) {
  const queryClient = useQueryClient();
  const { confirm, alert } = useConfirm();
  const inputRef = useRef(null);
  const [uploadChannel, setUploadChannel] = useState(/^\d+$/.test(channel) ? channel : '');
  // Đang tải lên: [{ key, name, progress (0..1), error }]
  const [uploads, setUploads] = useState([]);
  const [playing, setPlaying] = useState(null);
  const [deleting, setDeleting] = useState(null);
  useEffect(() => {
    if (/^\d+$/.test(channel)) setUploadChannel(channel);
  }, [channel]);

  const { data, isLoading, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: PRODUCT_VIDEO_KEYS.list(productId, channel),
    queryFn: ({ pageParam }) => listProductVideos(productId, { page: pageParam, limit: PAGE_SIZE, channel }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.lastPage ? last.page + 1 : undefined),
  });
  const videos = data?.pages.flatMap((p) => p.items) ?? [];

  const sentinelRef = useRef(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasNextPage || isFetchingNextPage) return undefined;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && fetchNextPage(), { rootMargin: '400px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const patch = (key, changes) => setUploads((list) => list.map((u) => (u.key === key ? { ...u, ...changes } : u)));

  const pickFiles = async (fileList) => {
    const files = Array.from(fileList ?? []);
    if (!files.length) return;
    const bad = files.filter((f) => !isVideoFile(f) || f.size > VIDEO_MAX_MB * 1024 * 1024);
    if (bad.length) {
      alert(`Bỏ qua ${bad.map((f) => f.name).join(', ')}: chỉ nhận video mp4 / mov, tối đa ${VIDEO_MAX_MB} MB.`);
    }
    const good = files.filter((f) => !bad.includes(f));
    const items = good.map((file, i) => ({ key: `${Date.now()}-${i}`, name: file.name, progress: 0, error: null, file }));
    setUploads((list) => [...list, ...items]);
    // Lần lượt từng file: không chiếm hết đường truyền, lỗi 1 file không ảnh hưởng file khác
    for (const item of items) {
      try {
        const { duration, thumb } = await readVideoMeta(item.file);
        await uploadProductVideo(productId, { file: item.file, thumb, duration, channelId: uploadChannel }, (p) => patch(item.key, { progress: p }));
        setUploads((list) => list.filter((u) => u.key !== item.key));
        queryClient.invalidateQueries({ queryKey: PRODUCT_VIDEO_KEYS.all(productId) });
      } catch (err) {
        patch(item.key, { error: err?.message || 'Không tải lên được, vui lòng thử lại.' });
      }
    }
  };

  const remove = async (video) => {
    if (!(await confirm(`Xoá video "${video.name || `#${video.id}`}"? Không khôi phục được.`, { confirmLabel: 'Xoá', danger: true }))) return;
    setDeleting(video.id);
    try {
      await deleteProductVideo(productId, video.id);
      await queryClient.invalidateQueries({ queryKey: PRODUCT_VIDEO_KEYS.all(productId) });
    } catch (err) {
      alert(err?.message || 'Không xoá được video, vui lòng thử lại.');
    } finally {
      setDeleting(null);
    }
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-2xl border border-outline-variant/40 p-3">
        <ChannelSelect
          value={uploadChannel}
          onChange={setUploadChannel}
          hint="Video được ghi là của kênh này, lọc được ở trang này."
          className="min-w-[200px] flex-1"
        />
        <input
          ref={inputRef}
          type="file"
          accept={VIDEO_ACCEPT}
          multiple
          className="hidden"
          onChange={(e) => {
            pickFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex h-10 items-center gap-1 rounded-lg bg-primary-container px-4 text-sm font-bold text-on-primary hover:bg-primary"
        >
          <Icon name="upload" className="text-lg" />
          Tải video lên
        </button>
        <p className="w-full text-xs text-on-surface-variant">mp4 / mov, tối đa {VIDEO_MAX_MB} MB mỗi video, chọn được nhiều video.</p>
      </div>

      {uploads.length > 0 && (
        <ul className="mb-4 space-y-2">
          {uploads.map((u) => (
            <li key={u.key} className="rounded-xl bg-surface-container-low p-2 text-xs">
              <div className="flex items-center gap-2">
                <Icon name={u.error ? 'error' : 'upload'} className={`text-base ${u.error ? 'text-error' : 'text-primary'}`} />
                <span className="min-w-0 flex-1 truncate font-semibold">{u.name}</span>
                {u.error ? (
                  <button type="button" onClick={() => setUploads((list) => list.filter((x) => x.key !== u.key))} aria-label="Bỏ">
                    <Icon name="close" className="text-base" />
                  </button>
                ) : (
                  <span>{Math.round(u.progress * 100)}%</span>
                )}
              </div>
              {u.error ? (
                <p className="mt-1 text-error">{u.error}</p>
              ) : (
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-container">
                  <div className="h-full bg-primary transition-all" style={{ width: `${Math.round(u.progress * 100)}%` }} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {playing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setPlaying(null)} role="presentation">
          <button type="button" onClick={() => setPlaying(null)} aria-label="Đóng" className="absolute right-4 top-4 text-white">
            <Icon name="close" className="text-3xl" />
          </button>
          <video src={playing.url} controls autoPlay className="max-h-full max-w-full rounded-xl" onClick={(e) => e.stopPropagation()} />
        </div>
      )}

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <div className={GRID}>
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="aspect-[3/4] !rounded-2xl" />
          ))}
        </div>
      ) : !videos.length ? (
        <EmptyState icon={channel ? 'filter_alt_off' : 'movie'} message={channel ? 'Kênh này chưa có video nào của sản phẩm.' : empty}>
          {channel && (
            <button type="button" onClick={onClearChannel} className="text-sm font-bold text-primary">
              Xem mọi kênh
            </button>
          )}
        </EmptyState>
      ) : (
        <>
          <div className={GRID}>
            {videos.map((v) => (
              <article key={v.id} className="flex flex-col gap-2 rounded-2xl border border-outline-variant/40 p-2">
                <button
                  type="button"
                  onClick={() => setPlaying(v)}
                  aria-label={`Xem ${v.name || `video #${v.id}`}`}
                  className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-black"
                >
                  {v.thumbUrl ? (
                    <img src={v.thumbUrl} alt="" className="size-full object-cover" loading="lazy" />
                  ) : (
                    <video src={`${v.url}#t=0.5`} preload="metadata" muted className="size-full object-cover" />
                  )}
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="flex size-12 items-center justify-center rounded-full bg-black/50 text-white">
                      <Icon name="play_arrow" className="text-3xl" />
                    </span>
                  </span>
                  {formatDuration(v.duration) && (
                    <span className="absolute bottom-1 right-1 rounded bg-black/60 px-1 text-[10px] font-semibold text-white">
                      {formatDuration(v.duration)}
                    </span>
                  )}
                </button>
                <div className="min-w-0 space-y-0.5 px-1 text-xs text-on-surface-variant">
                  <p className="truncate font-semibold text-on-surface" title={v.name}>
                    {v.name || `Video #${v.id}`}
                  </p>
                  <p className="flex flex-wrap gap-x-2">
                    <span className="rounded bg-surface-container px-1.5 text-[10px] font-bold">{v.source === 'flow' ? 'Flow' : 'Shop'}</span>
                    {v.channel && <span className="truncate">{v.channel.name}</span>}
                    <span>{formatSize(v.sizeBytes)}</span>
                  </p>
                  <p>{formatDate(v.createdAt)}</p>
                </div>
                <div className="flex gap-1 px-1">
                  <a
                    href={v.downloadUrl}
                    className="flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-outline-variant/60 text-xs font-bold text-on-surface hover:text-primary"
                  >
                    <Icon name="download" className="text-base" />
                    Tải về
                  </a>
                  <button
                    type="button"
                    onClick={() => remove(v)}
                    disabled={deleting === v.id}
                    aria-label={`Xoá ${v.name || `video #${v.id}`}`}
                    className="flex size-8 items-center justify-center rounded-lg text-error hover:bg-error-container/40 disabled:opacity-50"
                  >
                    <Icon name={deleting === v.id ? 'progress_activity' : 'delete'} className={`text-lg ${deleting === v.id ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </article>
            ))}
          </div>
          {hasNextPage && <div ref={sentinelRef} className="h-px" aria-hidden="true" />}
        </>
      )}
    </>
  );
}
