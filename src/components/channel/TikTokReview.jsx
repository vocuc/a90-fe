import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FormAlert } from '../common/Form';
import { ErrorState, Skeleton } from '../common/Feedback';
import { formatDateTime } from './Section';
import { channelTikTokReviewKey, decideChannelTikTokReview, getChannelTikTokReview } from '../../api/channelTikTok';

const VERDICTS = {
  up: { label: 'Nên tăng', className: 'bg-emerald-50 text-emerald-800' },
  keep: { label: 'Giữ', className: 'bg-surface-container text-on-surface-variant' },
  down: { label: 'Nên giảm', className: 'bg-red-50 text-red-800' },
  few: { label: 'Chưa đủ bài', className: 'bg-amber-50 text-amber-900' },
};
const STATUS = { approved: 'Đã duyệt', dismissed: 'Đã bỏ qua' };

const decimal = (n) => Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const number = (n) => (n == null ? '–' : Number(n).toLocaleString('vi-VN'));
const percent = (n) => (n == null ? '–' : `${(n * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`);

function Group({ title, rows, empty }) {
  return (
    <div className="space-y-1">
      <h4 className="text-sm font-bold text-on-surface">{title}</h4>
      {rows.length ? (
        <ul className="divide-y divide-outline-variant/40">
          {rows.map((r) => (
            <li key={r.key} className="space-y-1 py-2">
              <div className="flex items-start gap-2">
                <span className="min-w-0 flex-1 break-words text-sm font-semibold text-on-surface">{r.label}</span>
                <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold ${VERDICTS[r.verdict].className}`}>{VERDICTS[r.verdict].label}</span>
              </div>
              <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums text-on-surface-variant">
                <span>{r.posts} bài</span>
                {r.score != null && <span>bằng {decimal(r.score)} lần bài thường</span>}
                <span>view giữa {number(r.median_views)}</span>
                <span>{r.hits} bài lên view</span>
                {r.avg_watch != null && <span>xem {decimal(r.avg_watch)} giây</span>}
                {r.swipe_rate != null && <span>vuốt ảnh 2: {percent(r.swipe_rate)}</span>}
                {r.late_growth != null && <span>sau 14 ngày gấp {decimal(r.late_growth)} lần</span>}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-on-surface-variant">{empty}</p>
      )}
    </div>
  );
}

/** Kỳ đánh giá dạng bài + dạng hook, 3 ngày 1 lần; duyệt thì kế hoạch kỳ sau làm theo (note/so-lieu-tiktok-studio.txt mục 6). */
export default function TikTokReview({ channelId }) {
  const queryClient = useQueryClient();
  const key = channelTikTokReviewKey(channelId);
  const { data: review, isLoading, error: loadError, refetch } = useQuery({ queryKey: key, queryFn: () => getChannelTikTokReview(channelId) });
  const [busy, setBusy] = useState(null); // approve | dismiss
  const [error, setError] = useState(null);

  const decide = async (decision) => {
    setBusy(decision);
    setError(null);
    try {
      queryClient.setQueryData(key, await decideChannelTikTokReview(channelId, review.id, decision));
      // Duyệt có thể đổi tỉ lệ dạng bài của kênh
      queryClient.invalidateQueries({ queryKey: ['creator', 'channels', String(channelId)] });
    } catch (err) {
      setError(err?.message || 'Có lỗi xảy ra, vui lòng thử lại.');
      queryClient.invalidateQueries({ queryKey: key });
    } finally {
      setBusy(null);
    }
  };

  const btn = 'h-9 rounded-full px-4 text-xs font-bold disabled:opacity-60';
  const changes = review?.lineup?.items.filter((i) => i.from !== i.to) ?? [];

  return (
    <div className="space-y-3 border-t border-outline-variant/40 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="flex-1 text-sm font-bold text-on-surface">Đánh giá dạng bài và hook</h3>
        {review && STATUS[review.status] && <span className="text-xs font-semibold text-on-surface-variant">{STATUS[review.status]}</span>}
      </div>
      {loadError ? (
        <ErrorState error={loadError} onRetry={refetch} />
      ) : isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : !review ? (
        <p className="text-sm text-on-surface-variant">Chưa có kỳ đánh giá nào. Máy đọc số liệu và đánh giá 3 ngày một lần, khoảng 17 giờ.</p>
      ) : (
        <>
          <p className="text-xs text-on-surface-variant">
            Đánh giá lúc {formatDateTime(review.created_at)}, gồm {review.matched} bài đăng trong {review.window_days} ngày có mã bài A51. So view của mọi
            bài ở cùng 4 ngày tuổi với bài thường của kênh đăng cùng lúc. Dưới {review.min_posts} bài thì chưa kết luận. Bài lên view: từ{' '}
            {number(review.hit_views)} view.
          </p>
          <Group title="Dạng bài" rows={review.samples} empty="Chưa có bài nào đủ 4 ngày tuổi." />
          <Group title="Dạng hook" rows={review.hooks} empty="Chưa có hook nào được phân loại." />
          {changes.length > 0 && (
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-on-surface">Tỉ lệ dạng bài đề xuất</h4>
              <ul className="space-y-0.5 text-xs tabular-nums text-on-surface">
                {changes.map((i) => (
                  <li key={i.sample_key}>
                    {i.label}: {i.from}% → <b>{i.to}%</b>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {review.status === 'pending' && (
            <div className="space-y-2">
              <p className="text-xs text-on-surface-variant">
                {changes.length > 0
                  ? 'Duyệt thì tỉ lệ dạng bài đổi như trên và kế hoạch kỳ sau ưu tiên dạng hook nên tăng.'
                  : 'Kỳ này không đổi tỉ lệ dạng bài. Duyệt thì kế hoạch kỳ sau theo nhận xét về dạng hook.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!!busy} onClick={() => decide('approve')} className={`${btn} bg-primary text-on-primary`}>
                  {busy === 'approve' ? 'Đang duyệt...' : 'Duyệt'}
                </button>
                <button type="button" disabled={!!busy} onClick={() => decide('dismiss')} className={`${btn} bg-surface-container text-on-surface-variant`}>
                  {busy === 'dismiss' ? 'Đang bỏ qua...' : 'Bỏ qua'}
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {error && <FormAlert>{error}</FormAlert>}
    </div>
  );
}
