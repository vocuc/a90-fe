import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../common/Icon';
import CoverImage from '../common/CoverImage';
import { PAUSABLE, PUBLISHABLE, STATUS_BADGE, VISIBILITY_BADGE } from './creativeStatus';
import { useFetchCreatorCreative, usePauseCreative, usePublishCreative } from '../../hooks/creatorQueries';
import { formatCount } from '../../utils/format';
import { useConfirm } from '../common/ConfirmDialog';

/*
 * Thẻ Creative của người bán (ảnh, trạng thái, nhóm, đăng bán / tạm dừng, copy prompt, sửa).
 * Dùng ở Quản lý Creative (/seller/creatives) và tab Creative của kênh (/channels/:id?tab=creatives).
 */

const PAUSE_REASON = {
  manual: 'Bạn đã tạm dừng',
  no_valid_api_key: 'Không còn API key AI hoạt động',
};

const NO_GROUP = '__none__';

// Sắp Creative theo nhóm (cùng nhóm đứng liền nhau), giữ thứ tự xuất hiện của nhóm; Creative chưa có nhóm xếp cuối
export function sortByCreativeGroup(items) {
  const map = new Map();
  for (const c of items) {
    const key = c.group?.id != null ? String(c.group.id) : NO_GROUP;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(c);
  }
  const none = map.get(NO_GROUP) ?? [];
  map.delete(NO_GROUP);
  return [...[...map.values()].flat(), ...none];
}

// Danh sách không có prompt -> bấm mới lấy chi tiết (config.full_prompt_template = prompt cuối đã gộp Template)
function CopyPromptButton({ id }) {
  const fetchCreative = useFetchCreatorCreative();
  const [state, setState] = useState('idle'); // idle | loading | copied | empty | error
  const copy = async () => {
    setState('loading');
    try {
      const detail = await fetchCreative(id);
      const prompt = (detail?.config?.full_prompt_template ?? detail?.config?.prompt_template ?? '').trim();
      if (!prompt) {
        setState('empty');
      } else {
        await navigator.clipboard.writeText(prompt);
        setState('copied');
      }
    } catch {
      setState('error');
    }
    setTimeout(() => setState('idle'), 1500);
  };
  const view = {
    idle: { icon: 'content_copy', title: 'Copy prompt' },
    loading: { icon: 'progress_activity', title: 'Đang lấy prompt…' },
    copied: { icon: 'check', title: 'Đã copy prompt' },
    empty: { icon: 'info', title: 'Creative chưa có prompt' },
    error: { icon: 'error', title: 'Không copy được prompt' },
  }[state];

  return (
    <button
      type="button"
      onClick={copy}
      disabled={state === 'loading'}
      title={view.title}
      aria-label={view.title}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-outline-variant/50 text-on-surface hover:border-primary hover:text-primary disabled:opacity-50"
    >
      <Icon name={view.icon} className={`text-sm ${state === 'loading' ? 'animate-spin' : ''}`} />
    </button>
  );
}

export default function SellerCreativeCard({ creative }) {
  const publish = usePublishCreative();
  const pause = usePauseCreative();
  const { confirm } = useConfirm();
  const { id, title, cover_url, status, pause_reason, is_hidden, is_public, usage_count, group, hashtags } = creative;
  const ratio = creative.default_aspect_ratio ?? creative.config?.default_aspect_ratio;
  const badge = STATUS_BADGE[status] ?? STATUS_BADGE.draft;
  const visibility = VISIBILITY_BADGE[is_public ? 'public' : 'private'];
  const canPublish = PUBLISHABLE.includes(status);
  // Mỗi trạng thái chỉ có một nút: đăng bán (nháp/tạm dừng) hoặc tạm dừng (đang bán)
  const action = canPublish ? publish : pause;
  const error = action.error;
  const reasons = error?.context?.reasons;
  const run = async () => {
    if (!canPublish && !(await confirm('Tạm dừng bán? Người mua sẽ không tạo ảnh được với Creative này tới khi đăng bán lại.', { confirmLabel: 'Tạm dừng' }))) return;
    action.mutate(id);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-outline-variant/30 bg-surface-container-lowest">
      <Link
        to={`/seller/creatives/${id}/edit`}
        aria-label={`Sửa ${title}`}
        className="flex flex-1 flex-col transition-colors hover:bg-surface-container-low"
      >
        {/* Ảnh giữ nguyên tỷ lệ gốc, không cắt; khung trống (chưa có ảnh) cao tối thiểu để không bị dẹt */}
        <div className="relative w-full bg-surface-container">
          <CoverImage src={cover_url} alt={title} className="block h-auto min-h-32 w-full !object-contain" />
          <div className="absolute left-2 top-2 flex flex-wrap gap-1">
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>{badge.label}</span>
            <span className={`flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${visibility.cls}`}>
              <Icon name={visibility.icon} className="text-[12px]" />
              {visibility.label}
            </span>
            {is_hidden && (
              <span className="rounded-full bg-error-container px-2 py-0.5 text-[10px] font-bold text-on-error-container">
                Bị ẩn
              </span>
            )}
          </div>
          {ratio && (
            <span
              title="Tỷ lệ khung hình mặc định"
              className="absolute bottom-2 right-2 flex items-center gap-0.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white"
            >
              <Icon name="aspect_ratio" className="text-[12px]" />
              {ratio}
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col p-2.5">
          <h3 className="mb-1 line-clamp-2 text-xs font-bold text-on-surface">{title}</h3>
          <div className="flex items-center gap-2 text-[11px] text-on-surface-variant">
            {group && (
              <p className="flex min-w-0 items-center gap-0.5" title={group.channel ? `Kênh ${group.channel.name}` : 'Dùng chung mọi kênh'}>
                <Icon name="workspaces" className="shrink-0 text-[12px]" />
                <span className="truncate">
                  {group.name}
                  {group.channel && <span className="text-outline"> · {group.channel.name}</span>}
                </span>
              </p>
            )}
            <p className="ml-auto shrink-0">{formatCount(usage_count)} lượt tải về</p>
          </div>
          {hashtags?.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {hashtags.map((h) => (
                <span
                  key={h.slug}
                  className="max-w-full truncate rounded-full bg-surface-container px-1.5 py-0.5 text-[10px] font-semibold text-primary"
                >
                  #{h.name}
                </span>
              ))}
            </div>
          )}
          {status === 'paused' && pause_reason && (
            <p className="mt-0.5 text-[11px] text-error">{PAUSE_REASON[pause_reason] ?? pause_reason}</p>
          )}
        </div>
      </Link>

      <div className="space-y-2 px-2.5 pb-2.5">
        <div className="flex gap-2">
          {(canPublish || PAUSABLE.includes(status)) ? (
            <button
              type="button"
              onClick={run}
              disabled={action.isPending}
              className={`flex h-8 min-w-0 flex-1 items-center justify-center gap-1 rounded-lg px-3 text-xs font-bold disabled:opacity-50 ${
                canPublish
                  ? 'bg-primary-container text-on-primary hover:bg-primary'
                  : 'border border-outline-variant/50 text-on-surface hover:border-error hover:text-error'
              }`}
            >
              <Icon
                name={action.isPending ? 'progress_activity' : canPublish ? 'rocket_launch' : 'pause_circle'}
                className={`text-sm ${action.isPending ? 'animate-spin' : ''}`}
              />
              {!canPublish ? 'Tạm dừng' : status === 'paused' ? 'Đăng bán lại' : 'Đăng bán'}
            </button>
          ) : (
            <span className="flex-1" />
          )}
          {/* Lịch sử tạo ảnh lọc theo creative này, mở tab mới */}
          <Link
            to={`/account/history?creative=${id}`}
            target="_blank"
            rel="noopener"
            title="Lịch sử tạo ảnh của creative này"
            aria-label="Lịch sử tạo ảnh của creative này"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-outline-variant/50 text-on-surface hover:border-primary hover:text-primary"
          >
            <Icon name="history" className="text-sm" />
          </Link>
          <CopyPromptButton id={id} />
        </div>
        {error && (
          <div role="alert" className="rounded-lg bg-error-container/60 px-2.5 py-2 text-[11px] text-on-error-container">
            <p className="flex items-start gap-1 font-semibold">
              <Icon name="error" className="text-sm" />
              {error.message}
            </p>
            {reasons?.length > 0 && (
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
