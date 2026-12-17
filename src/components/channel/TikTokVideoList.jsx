import { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Icon from '../common/Icon';
import Pagination from '../common/Pagination';
import { EmptyState, ErrorState, Skeleton } from '../common/Feedback';
import { formatDateTime } from './Section';
import { channelTikTokVideosKey, getChannelTikTokVideos } from '../../api/channelTikTok';

const METRICS = [
  { key: 'views', label: 'View', icon: 'visibility' },
  { key: 'likes', label: 'Like', icon: 'favorite' },
  { key: 'comments', label: 'Bình luận', icon: 'chat_bubble' },
  { key: 'shares', label: 'Share', icon: 'share' },
];
const SORTS = [
  { key: 'newest', label: 'Mới nhất' },
  { key: 'views', label: 'Nhiều view' },
];
const number = (n) => Number(n ?? 0).toLocaleString('vi-VN');

/** Tổng số liệu + từng bài TikTok của kênh (số của lần đọc gần nhất), cả bài không đăng từ A51. */
export default function TikTokVideoList({ channelId, days }) {
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const { data, isLoading, error, refetch, isFetching, isPlaceholderData } = useQuery({
    queryKey: [...channelTikTokVideosKey(channelId), sort, page],
    queryFn: () => getChannelTikTokVideos(channelId, { sort, page }),
    placeholderData: keepPreviousData,
  });

  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (isLoading) return <Skeleton className="h-40 w-full" />;
  if (!data.items.length) return <EmptyState icon="monitoring" message={`Kênh không có bài công khai nào trong ${days} ngày qua.`} />;

  return (
    <div className="space-y-3 border-t border-outline-variant/40 pt-3">
      <h3 className="text-sm font-bold text-on-surface">Tổng các bài đăng {days} ngày qua</h3>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {METRICS.map((m) => (
          <div key={m.key} className="rounded-xl bg-surface-container p-3">
            <dt className="text-xs text-on-surface-variant">{m.label}</dt>
            <dd className="text-lg font-bold tabular-nums text-on-surface">{number(data.totals[m.key])}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap items-center gap-2">
        <h3 className="flex-1 text-sm font-bold text-on-surface">Từng bài</h3>
        {SORTS.map((s) => (
          <button
            key={s.key}
            type="button"
            aria-pressed={sort === s.key}
            onClick={() => {
              setSort(s.key);
              setPage(1);
            }}
            className={`h-8 rounded-full px-3 text-xs font-bold ${
              sort === s.key ? 'bg-primary-container text-on-primary' : 'bg-surface-container text-on-surface-variant'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <ul className={`divide-y divide-outline-variant/40 ${isPlaceholderData ? 'opacity-60' : ''}`}>
        {data.items.map((v) => (
          <li key={v.id} className="space-y-1.5 py-3">
            <p className="line-clamp-2 break-words text-sm text-on-surface">{v.caption || 'Không có nội dung'}</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-on-surface">
              {METRICS.map((m) => (
                <span key={m.key} className="inline-flex items-center gap-1 tabular-nums" title={m.label}>
                  <Icon name={m.icon} className="text-base text-on-surface-variant" />
                  <span className="sr-only">{m.label}:</span>
                  {number(v[m.key])}
                </span>
              ))}
              {v.saves != null && <span className="tabular-nums">Lưu {number(v.saves)}</span>}
            </div>
            {v.avgWatch != null && (
              <p className="text-xs tabular-nums text-on-surface-variant">
                Xem trung bình {number(v.avgWatch)} giây
                {v.finishRate != null && ` · xem hết ${number(Math.round(v.finishRate * 100))}%`}
                {v.searchRate != null && ` · từ Tìm kiếm ${number(Math.round(v.searchRate * 100))}%`}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-on-surface-variant">
              <span>
                {v.isPhoto ? 'Ảnh' : 'Video'} · {formatDateTime(v.postedAt)}
              </span>
              {v.postId && (
                <Link to={`/posts/${v.postId}`} className="font-bold text-primary hover:underline">
                  Bài A51 #{v.postId}
                </Link>
              )}
              {v.url && (
                <a href={v.url} target="_blank" rel="noopener noreferrer" className="font-bold text-primary hover:underline">
                  Xem trên TikTok
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>
      <Pagination page={page} lastPage={data.lastPage} onChange={setPage} disabled={isFetching && isPlaceholderData} />
    </div>
  );
}
