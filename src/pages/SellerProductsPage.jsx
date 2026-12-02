import { useEffect, useRef, useState } from 'react';
import useSeo from '../hooks/useSeo';
import { Link, useSearchParams } from 'react-router-dom';
import Icon from '../components/common/Icon';
import { EmptyState, ErrorState, Skeleton } from '../components/common/Feedback';
import { useCreatorCreatives, useCreatorProfile } from '../hooks/creatorQueries';
import useHorizontalScroll from '../hooks/useHorizontalScroll';
import { hashtagSlug } from '../utils/hashtag';
import ChannelFilter, { readChannelFilter } from '../components/channel/ChannelFilter';
import SellerCreativeCard, { sortByCreativeGroup } from '../components/creative/SellerCreativeCard';
import BackButton from '../components/common/BackButton';

// Khớp tham số status của GET /creator/creatives ('all' = tất cả, không gửi status)
const TABS = [
  { value: 'all', label: 'Tất cả' },
  { value: 'published', label: 'Đang bán' },
  { value: 'draft', label: 'Nháp' },
  { value: 'paused', label: 'Tạm dừng' },
];
const TAB_VALUES = TABS.map((t) => t.value);
// Mở trang không có ?status thì vào tab Đang bán
const DEFAULT_TAB = 'published';

const PAGE_SIZE = 20;

export default function SellerProductsPage() {
  useSeo({ title: 'Creative của tôi', noindex: true });
  const [params, setParams] = useSearchParams();
  const tab = TAB_VALUES.includes(params.get('status')) ? params.get('status') : DEFAULT_TAB;
  const status = tab === 'all' ? '' : tab;
  const hashtag = params.get('hashtag') ?? '';
  const channel = readChannelFilter(params);
  const tabScrollRef = useHorizontalScroll();
  const setChannel = (value) => {
    const next = new URLSearchParams(params);
    if (value) next.set('channel', value);
    else next.delete('channel');
    setParams(next, { replace: true });
  };

  // Ô tìm kiếm lọc theo hashtag ("Chân dung", "#chandung" -> chandung), gõ xong 400ms mới lọc
  const [input, setInput] = useState(hashtag);
  useEffect(() => {
    const t = setTimeout(() => {
      const slug = hashtagSlug(input);
      if (slug === hashtag) return;
      const next = new URLSearchParams(params);
      if (slug) next.set('hashtag', slug);
      else next.delete('hashtag');
      setParams(next, { replace: true });
    }, 400);
    return () => clearTimeout(t);
  }, [input]); // eslint-disable-line react-hooks/exhaustive-deps

  // GET /creator/creatives cần profile người bán (403 khi chưa có)
  const { hasProfile, meLoaded } = useCreatorProfile();
  const { data, isLoading, isFetching, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useCreatorCreatives(
      { status: status || undefined, hashtag: hashtag || undefined, channel: channel || undefined, sort: 'group', limit: PAGE_SIZE },
      hasProfile,
    );
  const pageItems = data?.pages.flatMap((p) => p.items) ?? [];
  // Lọc thêm ở client phòng khi backend chưa hỗ trợ tham số hashtag
  const items = hashtag ? pageItems.filter((c) => c.hashtags?.some((h) => h.slug === hashtag)) : pageItems;
  const backendFiltered = items.length === pageItems.length;

  // Cuộn gần tới cuối danh sách thì tự tải trang tiếp, hết trang thì thôi
  const sentinelRef = useRef(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasNextPage || isFetchingNextPage) return undefined;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && fetchNextPage(), {
      rootMargin: '300px',
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const setStatus = (value) => {
    const next = new URLSearchParams(params);
    if (value !== DEFAULT_TAB) next.set('status', value);
    else next.delete('status');
    setParams(next, { replace: true });
  };

  return (
    <>
      <header className="sticky top-[60px] z-30 border-b border-surface-container bg-surface-container-lowest/90 backdrop-blur-md">
        <div className="flex items-center gap-2 px-2 py-2">
          <BackButton fallback="/tools" label="Quay lại" className="flex size-9 items-center justify-center rounded-full hover:bg-surface-container" />
          <h1 className="flex-1 text-base font-bold text-on-surface">Quản lý Creative</h1>
          {isFetching && !isLoading && !isFetchingNextPage && <Icon name="progress_activity" className="animate-spin text-lg text-outline" />}
          {hasProfile && (
            <Link
              to="/seller/creative-groups"
              className="flex h-8 items-center gap-1 rounded-lg border border-outline-variant/50 px-3 text-xs font-bold text-on-surface hover:border-primary-container"
            >
              <Icon name="workspaces" className="text-base" />
              Nhóm creative
            </Link>
          )}
          {hasProfile && (
            <Link
              to="/seller/prompt-templates"
              className="flex h-8 items-center gap-1 rounded-lg border border-outline-variant/50 px-3 text-xs font-bold text-on-surface hover:border-primary-container"
            >
              <Icon name="view_agenda" className="text-base" />
              Tạo Template
            </Link>
          )}
          {hasProfile && (
            <Link
              to="/seller/creatives/new"
              className="mr-2 flex h-8 items-center gap-1 rounded-lg bg-primary-container px-3 text-xs font-bold text-on-primary hover:bg-primary"
            >
              <Icon name="add" className="text-base" />
              Tạo mới
            </Link>
          )}
        </div>
        {hasProfile && (
          <div ref={tabScrollRef} className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-3">
            {TABS.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setStatus(t.value)}
                className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  tab === t.value
                    ? 'border-primary-container bg-primary-container text-on-primary'
                    : 'border-outline-variant/40 text-on-surface-variant hover:border-primary-container'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
        {hasProfile && <ChannelFilter value={channel} onChange={setChannel} withNone className="px-4 pb-3" />}
        {hasProfile && (
          <div className="px-4 pb-3">
            <div className="flex h-10 items-center rounded-xl bg-surface-container-low px-3 focus-within:ring-2 focus-within:ring-primary-container/30">
              <Icon name="tag" className="mr-2 text-[20px] text-outline" />
              <input
                type="search"
                maxLength={100}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Tìm theo hashtag, ví dụ: chandung"
                aria-label="Tìm Creative theo hashtag"
                className="w-full border-none bg-transparent p-0 text-sm font-medium text-on-surface placeholder:text-outline focus:outline-none focus:ring-0"
              />
              {input && (
                <button
                  type="button"
                  onClick={() => setInput('')}
                  aria-label="Xoá tìm kiếm"
                  className="flex size-7 shrink-0 items-center justify-center rounded-full text-outline hover:bg-surface-container"
                >
                  <Icon name="close" className="text-lg" />
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      <section className="p-4">
        {!meLoaded ? (
          <Skeleton className="h-24 w-full" />
        ) : !hasProfile ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <Icon name="storefront" className="text-4xl text-outline" />
            <p className="text-sm text-on-surface-variant">Bạn cần tạo cửa hàng trước khi quản lý Creative.</p>
            <Link to="/seller/settings" className="text-sm font-bold text-primary hover:underline">
              Tạo cửa hàng
            </Link>
          </div>
        ) : error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : isLoading ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4 xl:grid-cols-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="aspect-[3/4]" />
            ))}
          </div>
        ) : items.length === 0 && !hasNextPage ? (
          <EmptyState
            icon="inventory_2"
            message={
              hashtag
                ? `Không có AI Creative nào gắn #${input.replace(/^#+/, '').trim() || hashtag}.`
                : channel
                  ? 'Không có AI Creative nào khớp bộ lọc kênh này.'
                  : status
                    ? 'Không có AI Creative nào ở trạng thái này.'
                    : 'Bạn chưa tạo AI Creative nào.'
            }
          >
            {!status && !hashtag && !channel && (
              <Link
                to="/seller/creatives/new"
                className="mt-2 flex h-10 items-center gap-1 rounded-xl bg-primary-container px-4 text-sm font-bold text-on-primary hover:bg-primary"
              >
                <Icon name="add" className="text-lg" />
                Tạo Creative
              </Link>
            )}
          </EmptyState>
        ) : (
          <>
            <p className="mb-2 text-xs text-on-surface-variant">
              {backendFiltered ? data.pages[0].total : `${items.length}${hasNextPage ? '+' : ''}`} AI Creative
            </p>
            {/* Một lưới liền mạch, sắp theo nhóm: cùng nhóm nằm cạnh nhau, nhóm sau nối tiếp ngay sau nhóm trước
                (không xuống hàng mới); tên nhóm hiện trên từng thẻ. 2 Creative mỗi hàng (desktop 4–5) */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4 xl:grid-cols-5">
              {sortByCreativeGroup(items).map((c) => (
                <SellerCreativeCard key={c.id} creative={c} />
              ))}
            </div>
            {isFetchingNextPage && (
              <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4 xl:grid-cols-5">
                {Array.from({ length: 2 }).map((_, i) => (
                  <Skeleton key={i} className="aspect-[3/4]" />
                ))}
              </div>
            )}
            {hasNextPage && <div ref={sentinelRef} className="h-px" aria-hidden="true" />}
          </>
        )}
      </section>
    </>
  );
}
