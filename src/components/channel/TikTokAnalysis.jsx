import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { EmptyState, ErrorState, Skeleton } from '../common/Feedback';
import { formatDateTime } from './Section';
import { channelTikTokAnalysisKey, getChannelTikTokAnalysis } from '../../api/channelTikTok';

const PERIODS = [7, 15, 30, 60];
const GROUPS = [
  { key: 'sample', label: 'Dạng bài' },
  { key: 'hook', label: 'Dạng hook' },
  { key: 'cover', label: 'Mẫu bìa' },
  { key: 'topic', label: 'Chủ đề' },
  { key: 'hour', label: 'Giờ đăng' },
];
const SOURCES = {
  Search: 'Tìm kiếm',
  'For You': 'Đề xuất',
  'Personal Profile': 'Hồ sơ',
  Follow: 'Đã follow',
  Sound: 'Âm thanh',
  'Direct Message': 'Tin nhắn',
  Others: 'Khác',
};
/** Nhóm ít bài hơn mức này: số dễ lệch vì may rủi. */
const FEW_POSTS = 10;

const number = (n) => (n == null ? '–' : Number(n).toLocaleString('vi-VN'));
const percent = (n) => (n == null ? '–' : `${(n * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`);
const seconds = (n) => (n == null ? '–' : `${Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} giây`);
const day = (date) => date.split('-').reverse().slice(0, 2).join('/');

const pill = (active) =>
  `h-8 rounded-full px-3 text-xs font-bold ${active ? 'bg-primary-container text-on-primary' : 'bg-surface-container text-on-surface-variant'}`;
const th = 'whitespace-nowrap px-2 py-2 text-right font-semibold first:pl-0 first:text-left';
const td = 'whitespace-nowrap px-2 py-2 text-right tabular-nums first:whitespace-normal first:break-words first:pl-0 first:text-left';

function Table({ columns, rows, rowKey }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-on-surface">
        <thead className="text-on-surface-variant">
          <tr>
            {columns.map((c) => (
              <th key={c.label} scope="col" className={th}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-outline-variant/40">
          {rows.map((r) => (
            <tr key={r[rowKey]}>
              {columns.map((c) => (
                <td key={c.label} className={td}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** So sánh bài của kênh theo dạng bài / mẫu bìa / chủ đề / giờ, nguồn view và từ khoá ra view (note/so-lieu-tiktok-studio.txt). */
export default function TikTokAnalysis({ channelId }) {
  const [days, setDays] = useState(30);
  const [group, setGroup] = useState('sample');
  const { data, isLoading, error, refetch, isPlaceholderData } = useQuery({
    queryKey: [...channelTikTokAnalysisKey(channelId), days],
    queryFn: () => getChannelTikTokAnalysis(channelId, days),
    placeholderData: keepPreviousData,
  });

  const groupColumns = [
    {
      label: GROUPS.find((g) => g.key === group).label,
      render: (r) => (
        <>
          <span className="font-semibold">{r.label}</span>
          {r.posts < FEW_POSTS && <span className="block text-on-surface-variant">Ít bài, chưa chắc</span>}
        </>
      ),
    },
    { label: 'Số bài', render: (r) => number(r.posts) },
    { label: 'View giữa', render: (r) => number(r.median_views) },
    { label: `Từ ${number(data?.hit_views)} view`, render: (r) => `${r.hits} (${percent(r.hit_rate)})` },
    { label: 'Xem trung bình', render: (r) => seconds(r.avg_watch) },
    { label: 'Xem hết', render: (r) => percent(r.finish_rate) },
    { label: 'Vuốt ảnh 2', render: (r) => percent(r.swipe_rate) },
  ];

  return (
    <div className="space-y-3 border-t border-outline-variant/40 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="flex-1 text-sm font-bold text-on-surface">Phân tích</h3>
        {PERIODS.map((p) => (
          <button key={p} type="button" aria-pressed={days === p} onClick={() => setDays(p)} className={pill(days === p)}>
            {p} ngày
          </button>
        ))}
      </div>

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : !data.summary.posts ? (
        <EmptyState icon="monitoring" message={`Chưa có bài nào đủ ${data.min_age_days} ngày tuổi trong ${days} ngày qua.`} />
      ) : (
        <div className={`space-y-4 ${isPlaceholderData ? 'opacity-60' : ''}`}>
          <p className="text-xs text-on-surface-variant">
            {data.studio_read_at ? `TikTok Studio đọc gần nhất: ${formatDateTime(data.studio_read_at)}. ` : 'Chưa đọc TikTok Studio nên thiếu thời gian xem, nguồn view, từ khoá. '}
            Chỉ tính bài đã đăng đủ {data.min_age_days} ngày. "View giữa": một nửa số bài cao hơn, một nửa thấp hơn.
          </p>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ['View giữa', number(data.summary.median_views)],
              [`Bài từ ${number(data.hit_views)} view`, `${data.summary.hits}/${data.summary.posts}`],
              ['Xem trung bình', seconds(data.summary.avg_watch)],
              ['Vuốt sang ảnh 2', percent(data.summary.swipe_rate)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-surface-container p-3">
                <dt className="text-xs text-on-surface-variant">{label}</dt>
                <dd className="text-lg font-bold tabular-nums text-on-surface">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {GROUPS.map((g) => (
                <button key={g.key} type="button" aria-pressed={group === g.key} onClick={() => setGroup(g.key)} className={pill(group === g.key)}>
                  {g.label}
                </button>
              ))}
            </div>
            {group !== 'hour' && data.matched < data.summary.posts && (
              <p className="text-xs text-on-surface-variant">
                {number(data.summary.posts - data.matched)} bài không có mã bài A51 trong mô tả nên không nằm trong bảng này.
              </p>
            )}
            {data.groups[group].length ? (
              <Table columns={groupColumns} rows={data.groups[group]} rowKey="label" />
            ) : (
              <p className="text-sm text-on-surface-variant">Chưa có bài nào khớp với A51.</p>
            )}
          </div>

          {data.sources.length > 0 && (
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-on-surface">View đến từ đâu</h4>
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-on-surface">
                {data.sources.map((s) => (
                  <span key={s.key} className="tabular-nums">
                    {SOURCES[s.key] ?? s.key} <b>{percent(s.share)}</b>
                  </span>
                ))}
              </p>
            </div>
          )}

          {data.search_terms.length > 0 && (
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-on-surface">Từ khoá ra view</h4>
              <Table
                rowKey="term"
                rows={data.search_terms}
                columns={[
                  { label: 'Từ khoá', render: (r) => r.term },
                  { label: 'View ước tính', render: (r) => number(r.views) },
                  { label: 'Số bài', render: (r) => number(r.posts) },
                ]}
              />
            </div>
          )}

          {data.channel_days.length > 0 && (
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-on-surface">Cả kênh theo ngày</h4>
              <Table
                rowKey="date"
                rows={[...data.channel_days].reverse()}
                columns={[
                  { label: 'Ngày', render: (r) => day(r.date) },
                  { label: 'View', render: (r) => number(r.views) },
                  { label: 'Người xem', render: (r) => number(r.reached) },
                  { label: 'Xem hồ sơ', render: (r) => number(r.profile_views) },
                  { label: 'Follower', render: (r) => number(r.followers) },
                ]}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
