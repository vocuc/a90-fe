import client from './client';

/*
 * ---- Số liệu TikTok theo kênh (note/test-san-pham-moi.txt mục 2, 3). Chỉ ĐỌC, không đăng bài qua đây ----
 * GET    /creator/channels/{id}/tiktok           -> { data: null (chưa kết nối) | { status: active|expired, display_name, username,
 *          avatar_url, connected_at, last_synced_at, has_error, stats: { days, videos, matched } } }
 * POST   /creator/channels/{id}/tiktok/authorize -> { data: { url } }  chuyển trình duyệt sang TikTok
 * POST   /creator/tiktok/callback { code, state, error } -> { data: { status: connected|error, reason, channel_id } }
 * POST   /creator/channels/{id}/tiktok/sync      -> như GET ("Đọc ngay"). 409 TIKTOK_SYNC_RUNNING | TIKTOK_NOT_CONNECTED
 * DELETE /creator/channels/{id}/tiktok           -> 204
 */

export const channelTikTokKey = (id) => ['creator', 'channels', String(id), 'tiktok'];

const toConnection = (d) =>
  d && {
    active: d.status === 'active',
    displayName: d.display_name,
    username: d.username,
    avatarUrl: d.avatar_url,
    lastSyncedAt: d.last_synced_at,
    hasError: !!d.has_error,
    stats: d.stats,
  };

export const getChannelTikTok = (id) => client.get(`/creator/channels/${id}/tiktok`).then(({ data }) => toConnection(data));

/** Rời trang sang màn hình đồng ý của TikTok; xong quay về /mxh/tiktok/author. */
export const authorizeChannelTikTok = async (id) => {
  const { data } = await client.post(`/creator/channels/${id}/tiktok/authorize`);
  window.location.href = data.url;
};

export const sendTikTokCallback = (params) => client.post('/creator/tiktok/callback', params).then(({ data }) => data);

// Kênh đăng nhiều bài phải đọc nhiều trang TikTok: chờ lâu hơn mức chung của client
export const syncChannelTikTok = (id) =>
  client.post(`/creator/channels/${id}/tiktok/sync`, null, { timeout: 120_000 }).then(({ data }) => toConnection(data));

export const disconnectChannelTikTok = (id) => client.delete(`/creator/channels/${id}/tiktok`);
