import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Avatar from '../common/Avatar';
import Icon from '../common/Icon';
import { FormAlert } from '../common/Form';
import { ErrorState, Skeleton } from '../common/Feedback';
import { useConfirm } from '../common/ConfirmDialog';
import Section, { formatDateTime } from './Section';
import TikTokAnalysis from './TikTokAnalysis';
import TikTokReview from './TikTokReview';
import TikTokVideoList from './TikTokVideoList';
import {
  authorizeChannelTikTok,
  channelTikTokAnalysisKey,
  channelTikTokKey,
  channelTikTokVideosKey,
  disconnectChannelTikTok,
  getChannelTikTok,
  syncChannelTikTok,
} from '../../api/channelTikTok';

const btn = 'flex h-9 shrink-0 items-center gap-1 rounded-full px-4 text-xs font-bold disabled:opacity-60';

// Lần kết nối đã tự đọc: mỗi lần kết nối chỉ tự đọc 1 lần (StrictMode, chuyển tab qua lại không gọi lại)
const autoSynced = new Set();

/** Tab Số liệu của kênh: kết nối tài khoản TikTok của kênh để A51 đọc view / like / bình luận / share mỗi ngày. */
export default function TikTokStatsSection({ channel }) {
  const queryClient = useQueryClient();
  const { confirm } = useConfirm();
  const key = channelTikTokKey(channel.id);
  const { data: connection, isLoading, error: loadError, refetch } = useQuery({ queryKey: key, queryFn: () => getChannelTikTok(channel.id) });
  const [busy, setBusy] = useState(null); // connect | sync | disconnect
  const [error, setError] = useState(null);

  const run = async (kind, fn) => {
    setBusy(kind);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err?.message || 'Có lỗi xảy ra, vui lòng thử lại.');
      // Đọc lỗi có thể do vừa mất kết nối: hiện lại đúng trạng thái
      queryClient.invalidateQueries({ queryKey: key });
    } finally {
      setBusy(null);
    }
  };
  const connect = () => run('connect', () => authorizeChannelTikTok(channel.id));
  const sync = () => run('sync', async () => {
    queryClient.setQueryData(key, await syncChannelTikTok(channel.id));
    queryClient.invalidateQueries({ queryKey: channelTikTokVideosKey(channel.id) });
    queryClient.invalidateQueries({ queryKey: channelTikTokAnalysisKey(channel.id) });
  });

  // Vừa ủy quyền xong, chưa đọc lần nào: đọc luôn, không bắt chờ lượt tự động
  const firstSync = connection?.active && !connection.lastSyncedAt && !connection.hasError ? `${channel.id}:${connection.connectedAt}` : null;
  useEffect(() => {
    if (!firstSync || autoSynced.has(firstSync)) return;
    autoSynced.add(firstSync);
    sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstSync]);

  const disconnect = async () => {
    if (!(await confirm(`Huỷ kết nối TikTok của kênh "${channel.name}"? A51 sẽ ngừng đọc số liệu, số liệu đã đọc vẫn giữ.`, { confirmLabel: 'Huỷ kết nối', danger: true }))) return;
    run('disconnect', async () => {
      await disconnectChannelTikTok(channel.id);
      queryClient.setQueryData(key, null);
    });
  };

  const name = connection?.displayName || (connection?.username ? `@${connection.username}` : 'Tài khoản TikTok');
  const icon = (kind, idle) => <Icon name={busy === kind ? 'progress_activity' : idle} className={`text-base ${busy === kind ? 'animate-spin' : ''}`} />;

  return (
    <Section title="Số liệu TikTok" subtitle="Cho A51 đọc view, like, bình luận, share của kênh mỗi ngày. A51 chỉ đọc, không đăng bài qua kết nối này.">
      {loadError ? (
        <ErrorState error={loadError} onRetry={refetch} />
      ) : isLoading ? (
        <Skeleton className="h-16 w-full" />
      ) : !connection ? (
        <button type="button" onClick={connect} disabled={!!busy} className={`${btn} bg-primary text-on-primary`}>
          {icon('connect', 'link')}
          Kết nối
        </button>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <Avatar src={connection.avatarUrl} name={name} className="size-10 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-on-surface">{name}</p>
              {connection.username && <p className="truncate text-xs text-on-surface-variant">@{connection.username}</p>}
            </div>
            <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold ${connection.active ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}>
              {connection.active ? 'Đã kết nối' : 'Mất kết nối'}
            </span>
          </div>
          <p className="text-xs text-on-surface-variant">
            {connection.lastSyncedAt
              ? `Đọc gần nhất: ${formatDateTime(connection.lastSyncedAt)}. ${connection.stats.days} ngày qua: ${connection.stats.videos} bài, khớp ${connection.stats.matched} bài đăng từ A51.`
              : busy === 'sync'
                ? 'Đang đọc số liệu lần đầu...'
                : 'Chưa đọc lần nào. A51 tự đọc trong vòng 1 giờ, hoặc bấm "Đọc ngay".'}
          </p>
          {!connection.active && <FormAlert>A51 không đọc được số liệu kênh này nữa. Bấm "Kết nối lại" và chọn đúng tài khoản TikTok của kênh.</FormAlert>}
          {connection.active && connection.hasError && !error && <FormAlert>Lần đọc gần đây bị lỗi, A51 sẽ tự thử lại sau mỗi giờ.</FormAlert>}
          <div className="flex flex-wrap items-center gap-2">
            {connection.active ? (
              <button type="button" onClick={sync} disabled={!!busy} className={`${btn} bg-primary text-on-primary`}>
                {icon('sync', 'sync')}
                {busy === 'sync' ? 'Đang đọc...' : 'Đọc ngay'}
              </button>
            ) : (
              <button type="button" onClick={connect} disabled={!!busy} className={`${btn} bg-primary text-on-primary`}>
                {icon('connect', 'link')}
                Kết nối lại
              </button>
            )}
            <button type="button" onClick={disconnect} disabled={!!busy} className={`${btn} text-error hover:underline`}>
              {icon('disconnect', 'link_off')}
              Huỷ kết nối
            </button>
          </div>
        </>
      )}
      {error && <FormAlert>{error}</FormAlert>}
      {connection && <TikTokReview channelId={channel.id} />}
      {connection?.lastSyncedAt && <TikTokAnalysis channelId={channel.id} />}
      {connection?.lastSyncedAt && <TikTokVideoList channelId={channel.id} days={connection.stats.days} />}
    </Section>
  );
}
