import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import useSeo from '../hooks/useSeo';
import Icon from '../components/common/Icon';
import { channelTikTokKey, sendTikTokCallback } from '../api/channelTikTok';

const BACK_DELAY = 1500;

const REASONS = {
  access_denied: 'Bạn đã huỷ ủy quyền TikTok.',
  scope_missing: 'Cần cho phép quyền đọc bài đăng để A51 lấy số liệu. Vui lòng kết nối lại và để bật quyền này.',
  account_taken: 'Tài khoản TikTok này đã kết nối với kênh khác trên A51. Chọn đúng tài khoản của kênh rồi kết nối lại.',
  state_invalid: 'Phiên ủy quyền đã hết hạn, vui lòng bấm Kết nối lại.',
  server_error: 'Không kết nối được TikTok, vui lòng thử lại sau.',
};

// state chỉ dùng được 1 lần: React StrictMode chạy effect 2 lần thì dùng lại lời gọi đầu
const pending = new Map();
const callbackOnce = (params) => {
  const key = params.state || 'none';
  if (!pending.has(key)) pending.set(key, sendTikTokCallback(params));
  return pending.get(key);
};

/**
 * /mxh/tiktok/author = Redirect URI đăng ký với TikTok: người dùng về đây sau màn hình đồng ý, kèm code + state (hoặc error).
 * Gửi cho backend đổi lấy token rồi quay về tab Cấu hình của kênh (note/test-san-pham-moi.txt mục 2).
 */
export default function TikTokAuthorPage() {
  useSeo({ title: 'Kết nối TikTok', noindex: true });
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [result, setResult] = useState(null); // { status, reason, channel_id }

  useEffect(() => {
    let alive = true;
    callbackOnce({ code: params.get('code'), state: params.get('state'), error: params.get('error') })
      .then((data) => alive && setResult(data))
      .catch(() => alive && setResult({ status: 'error', reason: 'server_error', channel_id: null }));
    return () => {
      alive = false;
    };
  }, [params]);

  const connected = result?.status === 'connected';
  const back = result?.channel_id ? `/channels/${result.channel_id}?tab=settings` : '/seller/channel';

  useEffect(() => {
    if (!connected) return undefined;
    queryClient.invalidateQueries({ queryKey: channelTikTokKey(result.channel_id) });
    const t = setTimeout(() => navigate(back, { replace: true }), BACK_DELAY);
    return () => clearTimeout(t);
  }, [connected, result, back, navigate, queryClient]);

  if (!result) {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-16 text-center">
        <Icon name="progress_activity" className="animate-spin text-4xl text-primary" />
        <p className="text-sm font-bold text-on-surface">Đang kết nối TikTok...</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-16 text-center">
      <Icon name={connected ? 'check_circle' : 'error'} fill={connected} className={`text-5xl ${connected ? 'text-emerald-600' : 'text-error'}`} />
      <p className="text-sm font-bold text-on-surface">{connected ? 'Đã kết nối TikTok.' : (REASONS[result.reason] ?? REASONS.server_error)}</p>
      <button type="button" onClick={() => navigate(back, { replace: true })} className="mt-2 h-10 rounded-xl bg-primary px-6 text-sm font-bold text-on-primary">
        {connected ? 'Tiếp tục' : 'Về trang kênh'}
      </button>
    </div>
  );
}
