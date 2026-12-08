import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import useSeo from '../hooks/useSeo';
import Icon from '../components/common/Icon';
import CoverImage from '../components/common/CoverImage';
import BackButton from '../components/common/BackButton';
import ImageViewer from '../components/common/ImageViewer';
import { EmptyState, ErrorState, Skeleton } from '../components/common/Feedback';
import ChannelFilter, { CHANNEL_FILTER, readChannelFilter } from '../components/channel/ChannelFilter';
import { useGenerationHistory } from '../hooks/generationQueries';
import { getProduct } from '../api/autoBatch';
import { HistoryCard, cardsOf } from './PurchaseHistoryPage';

/*
 * Loại tài nguyên. tab = ?tab= của GET /generations (Lịch sử tạo ảnh): active = ảnh Creative, outfit = ảnh phối đồ.
 * Video: chưa có nguồn (video tạo bằng Google Flow làm sau, note/kho-nguyen-lieu.txt mục 7).
 */
const TYPES = [
  { value: 'image', label: 'Ảnh', icon: 'photo_library', tab: 'active', empty: 'Chưa có ảnh nào của sản phẩm này.' },
  { value: 'outfit', label: 'Phối đồ', icon: 'checkroom', tab: 'outfit', empty: 'Chưa có ảnh phối đồ nào của sản phẩm này.' },
  { value: 'video', label: 'Video', icon: 'movie', tab: null, empty: 'Chưa có video. Video tạo bằng Google Flow sẽ hiện ở đây.' },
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
          <EmptyState icon={type.icon} message={type.empty} />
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
