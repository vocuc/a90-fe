import { Link } from 'react-router-dom';
import useSeo from '../hooks/useSeo';
import BackButton from '../components/common/BackButton';
import { EmptyState, Skeleton } from '../components/common/Feedback';
import { useCreatorProfile } from '../hooks/creatorQueries';
import TopicsManager from '../components/topic/TopicsManager';

/**
 * /seller/topics (Công cụ > Quản lý chủ đề): chủ đề nội dung của shop, dùng chung mọi kênh TikTok (người dùng chốt
 * 2026-12-04; trước đó là tab Chủ đề trong từng kênh). Link cũ /channels/:id?tab=topics chuyển về đây.
 */
export default function TopicsPage() {
  useSeo({ title: 'Chủ đề', noindex: true });
  const { hasProfile, meLoaded } = useCreatorProfile();

  return (
    <>
      <header className="sticky top-[60px] z-30 flex items-center gap-2 border-b border-surface-container bg-surface-container-lowest/90 px-2 py-2 backdrop-blur-md">
        <BackButton fallback="/seller/channel" label="Quay lại" />
        <div className="min-w-0 flex-1">
          <h1 className="text-base font-bold text-on-surface">Chủ đề</h1>
          <p className="truncate text-[11px] text-on-surface-variant">Dùng chung cho mọi kênh TikTok của shop</p>
        </div>
      </header>
      <section className="p-4 lg:py-6">
        {!meLoaded ? (
          <Skeleton className="h-40 w-full" />
        ) : !hasProfile ? (
          <EmptyState icon="storefront" message="Bạn cần tạo cửa hàng trước khi quản lý chủ đề.">
            <Link to="/seller/settings" className="text-sm font-bold text-primary hover:underline">
              Tạo cửa hàng
            </Link>
          </EmptyState>
        ) : (
          <TopicsManager />
        )}
      </section>
    </>
  );
}
