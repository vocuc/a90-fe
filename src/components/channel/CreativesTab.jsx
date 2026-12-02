import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../common/Icon';
import { EmptyState, ErrorState, Skeleton } from '../common/Feedback';
import SellerCreativeCard, { sortByCreativeGroup } from '../creative/SellerCreativeCard';
import { useCreatorCreatives } from '../../hooks/creatorQueries';
import Section from './Section';

const PAGE_SIZE = 20;

/**
 * Tab Creative của kênh: danh sách Creative đang chạy (status=published) thuộc các nhóm của kênh (GET /creator/creatives?channel={id}, giống nút lọc
 * kênh ở Quản lý Creative), sắp theo nhóm, cuộn tới cuối tự tải thêm. Nút "Quản lý nhóm" mở trang Nhóm creative lọc sẵn
 * theo kênh này (/seller/creative-groups?channel={id}).
 */
export default function CreativesTab({ channel }) {
  const { data, isLoading, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useCreatorCreatives(
    { channel: String(channel.id), status: 'published', sort: 'group', limit: PAGE_SIZE },
    true,
  );
  const items = data?.pages.flatMap((p) => p.items) ?? [];

  const sentinelRef = useRef(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasNextPage || isFetchingNextPage) return undefined;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && fetchNextPage(), { rootMargin: '300px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const manage = (
    <Link
      to={`/seller/creative-groups?channel=${channel.id}`}
      className="flex h-8 shrink-0 items-center gap-1 rounded-lg border border-outline-variant/60 px-3 text-xs font-bold text-on-surface hover:border-primary-container hover:text-primary"
    >
      <Icon name="open_in_new" className="text-base" />
      Quản lý nhóm
    </Link>
  );

  if (error) return <ErrorState error={error} onRetry={refetch} />;

  return (
    <Section
      title="Creative của kênh"
      subtitle={
        data
          ? `${data.pages[0].total} Creative đang chạy trong các nhóm riêng của kênh. Mỗi lô tự động = 1 sản phẩm x các creative Đang bán của 1 nhóm.`
          : 'Creative đang chạy trong các nhóm riêng của kênh.'
      }
      action={manage}
    >
      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[3/4]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState icon="auto_awesome" message="Kênh chưa có Creative nào đang chạy. Tạo nhóm ở trang Nhóm creative và chọn kênh này, hoặc bật lại Creative ở trang Quản lý Creative." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-5">
            {sortByCreativeGroup(items).map((c) => (
              <SellerCreativeCard key={c.id} creative={c} />
            ))}
          </div>
          {isFetchingNextPage && <Skeleton className="mt-3 h-40 w-full" />}
          {hasNextPage && <div ref={sentinelRef} className="h-px" aria-hidden="true" />}
        </>
      )}
    </Section>
  );
}
