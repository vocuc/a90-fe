import { useCallback, useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import useSeo from '../hooks/useSeo';
import Icon from '../components/common/Icon';
import CoverImage from '../components/common/CoverImage';
import { EmptyState, ErrorState, Skeleton } from '../components/common/Feedback';
import CancelOrderDialog from '../components/shipping/CancelOrderDialog';
import { ORDER_GROUPS, OrderStatusBadge } from '../components/shipping/OrderStatus';
import { formatVnd } from '../utils/format';
import { ORDER_STATUS, getSyncProgress, isBeforePickup, listOrders, syncOrderStatuses } from '../api/shipping';

const PAGE_SIZE = 20;

// Tab "Tất cả" (mặc định) + tab từng trạng thái đang có đơn, kèm số đơn. Tab đang chọn vẫn hiện dù về 0 đơn.
const filterTabs = (counts, selected) => [
  { value: undefined, label: 'Tất cả', count: counts.all ?? 0 },
  ...ORDER_GROUPS.filter((g) => counts[g.key] || g.key === selected).map((g) => ({ value: g.key, label: g.label, count: counts[g.key] ?? 0 })),
];

// Chia tab thành 2 hàng: hàng trên nửa đầu (làm tròn lên), hàng dưới phần còn lại; 1 tab thì chỉ 1 hàng
const splitRows = (tabs) => {
  const half = Math.ceil(tabs.length / 2);
  return [tabs.slice(0, half), tabs.slice(half)].filter((row) => row.length);
};

const formatTime = (iso) =>
  new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });

const POLL_INTERVAL = 5000;
const SYNC_POLL_INTERVAL = 3000;
const SYNC_KEY = ['shipping', 'orders', 'sync'];

// Gõ ít nhất 3 số mới tìm, dừng tay một chút mới gọi API
const MIN_PHONE_DIGITS = 3;
const SEARCH_DELAY = 300;

const syncSummary = ({ total, updated, failed }) => {
  if (!total) return 'Không còn đơn nào cần cập nhật: các đơn gửi GHN đều đã giao, đã hoàn hoặc đã huỷ.';
  return `Đã kiểm tra ${total} đơn, có ${updated} đơn thay đổi${failed ? `, ${failed} đơn không lấy được` : ''}.`;
};

const receiver = (o) => [o.toName, o.toPhone].filter(Boolean).join(' · ') || 'Chưa có người nhận';
const address = (o) => [o.toAddress, o.toWardName, o.toDistrictName, o.toProvinceName].filter(Boolean).join(', ');

/** /shipping-orders: danh sách đơn GHN tạo từ ảnh, lọc theo trạng thái GHN (kèm số đơn), mã đơn GHN, phí ship. */
export default function ShippingOrdersPage() {
  useSeo({ title: 'Đơn GHN', noindex: true });
  const navigate = useNavigate();
  const [group, setGroup] = useState(undefined); // tab lọc, undefined = Tất cả
  const [counts, setCounts] = useState({}); // giữ số của lần tải trước để tab không nháy khi đổi tab
  const [phoneInput, setPhoneInput] = useState('');
  const [phone, setPhone] = useState(undefined); // số đang tìm, undefined = không tìm
  useEffect(() => {
    const digits = phoneInput.replace(/\D/g, '');
    const timer = setTimeout(() => setPhone(digits.length >= MIN_PHONE_DIGITS ? digits : undefined), SEARCH_DELAY);
    return () => clearTimeout(timer);
  }, [phoneInput]);
  const goBack = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/tools'));
  const queryClient = useQueryClient();
  const [starting, setStarting] = useState(false);
  const [syncNotice, setSyncNotice] = useState(null); // { text, isError }
  const [cancelling, setCancelling] = useState(null); // đơn đang mở hộp thoại huỷ
  const closeCancel = useCallback(() => setCancelling(null), []);

  // Backend cập nhật lần lượt từng đơn ở hàng đợi: hỏi tiến độ tới khi xong (cả lượt máy tự chạy)
  const { data: progress } = useQuery({
    queryKey: SYNC_KEY,
    queryFn: getSyncProgress,
    refetchInterval: (q) => (q.state.data?.running ? SYNC_POLL_INTERVAL : false),
  });
  const running = !!progress?.running;
  const syncing = starting || running;

  const finishSync = useCallback(
    (result) => {
      if (result) setSyncNotice({ text: result.error ?? syncSummary(result), isError: !!result.error });
      queryClient.invalidateQueries({ queryKey: ['shipping', 'orders', 'list'] });
    },
    [queryClient],
  );
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !running) finishSync(progress);
    wasRunning.current = running;
  }, [running, progress, finishSync]);

  const syncStatuses = async () => {
    setStarting(true);
    setSyncNotice(null);
    try {
      await queryClient.cancelQueries({ queryKey: SYNC_KEY });
      const result = await syncOrderStatuses();
      queryClient.setQueryData(SYNC_KEY, result);
      if (!result.running) finishSync(result); // không có đơn nào cần cập nhật
    } catch (err) {
      setSyncNotice({ text: err.message, isError: true });
    } finally {
      setStarting(false);
    }
  };

  const { data, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['shipping', 'orders', 'list', group ?? 'all', phone ?? ''],
    queryFn: ({ pageParam }) => listOrders({ page: pageParam, limit: PAGE_SIZE, group, phone }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.lastPage ? last.page + 1 : undefined),
    // Còn đơn AI đang đọc ảnh thì tự cập nhật mỗi 5 giây
    refetchInterval: (q) =>
      q.state.data?.pages.some((p) => p.items.some((o) => o.status === ORDER_STATUS.READING)) ? POLL_INTERVAL : false,
  });
  const orders = data ? data.pages.flatMap((p) => p.items) : null;
  const latestCounts = data?.pages[data.pages.length - 1]?.counts;
  useEffect(() => {
    if (latestCounts) setCounts(latestCounts);
  }, [latestCounts]);

  return (
    <>
      <header className="sticky top-[60px] z-30 flex items-center gap-2 border-b border-surface-container bg-surface-container-lowest/90 px-2 py-2 backdrop-blur-md">
        <button
          type="button"
          onClick={goBack}
          aria-label="Quay lại"
          className="flex size-9 items-center justify-center rounded-full hover:bg-surface-container"
        >
          <Icon name="arrow_back" />
        </button>
        <h1 className="flex-1 text-base font-bold text-on-surface">Đơn GHN</h1>
        <button
          type="button"
          onClick={syncStatuses}
          disabled={syncing}
          aria-label="Cập nhật từ GHN"
          title="Lấy trạng thái, phí ship, tiền thu hộ mới nhất từ GHN cho mọi đơn chưa giao xong, chưa hoàn, chưa huỷ. Không bấm thì 2 tiếng tự cập nhật một lần"
          className="flex h-8 shrink-0 items-center gap-1 rounded-lg bg-surface-container px-2 text-xs font-bold text-primary hover:bg-primary-fixed/60 disabled:opacity-60 sm:px-3"
        >
          <Icon name={syncing ? 'progress_activity' : 'sync'} className={`text-base ${syncing ? 'animate-spin' : ''}`} />
          {/* Màn hình nhỏ không đủ chỗ cho cả 2 nút có chữ */}
          <span className="hidden sm:inline">{syncing ? `Đang cập nhật${running ? ` ${progress.done}/${progress.total}` : '...'}` : 'Cập nhật từ GHN'}</span>
        </button>
        <Link
          to="/shipping-orders/new"
          className="mr-2 flex h-8 items-center gap-1 rounded-lg bg-primary-container px-3 text-xs font-bold text-on-primary hover:bg-primary"
        >
          <Icon name="add" className="text-base" />
          Tạo đơn từ ảnh
        </Link>
      </header>

      <section className="space-y-3 p-4 lg:py-6">
        {syncNotice && (
          <p
            role="status"
            className={`rounded-xl px-3 py-2 text-xs font-semibold ${
              syncNotice.isError ? 'bg-error-container/60 text-on-error-container' : 'bg-emerald-50 text-emerald-800'
            }`}
          >
            {syncNotice.text}
          </p>
        )}
        <label className="flex h-10 items-center gap-2 rounded-xl bg-surface-container-low px-3 focus-within:ring-2 focus-within:ring-primary-container/30 sm:max-w-sm">
          <Icon name="search" className="text-lg text-outline" />
          <input
            type="search"
            inputMode="tel"
            maxLength={20}
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder="Tìm SĐT: các số cuối hoặc cả số"
            aria-label="Tìm đơn theo số điện thoại"
            className="min-w-0 flex-1 border-none bg-transparent p-0 text-sm font-medium text-on-surface placeholder:text-outline focus:outline-none focus:ring-0"
          />
        </label>
        {/* Tab trạng thái xếp 2 hàng ngang (nửa đầu hàng trên), dài quá thì cùng cuộn ngang */}
        <div className="overflow-x-auto">
          <div className="flex w-max flex-col gap-2">
            {splitRows(filterTabs(counts, group)).map((row, i) => (
              <div key={i} className="flex gap-2">
                {row.map((f) => (
                  <button
                    key={f.label}
                    type="button"
                    aria-pressed={group === f.value}
                    onClick={() => setGroup(f.value)}
                    className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      group === f.value ? 'bg-primary text-on-primary' : 'bg-surface-container text-primary hover:bg-primary-fixed/60'
                    }`}
                  >
                    {f.label}
                    <span className={`ml-1 ${group === f.value ? 'opacity-80' : 'text-outline'}`}>{f.count}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>

        {error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : !orders ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
        ) : !orders.length && phone ? (
          <EmptyState icon="search" message={`Không có đơn nào khớp số điện thoại "${phoneInput.trim()}".`} />
        ) : !orders.length ? (
          <EmptyState icon="local_shipping" message="Chưa có đơn nào.">
            <Link
              to="/shipping-orders/new"
              className="mt-2 flex h-10 items-center gap-1 rounded-xl bg-primary-container px-4 text-sm font-bold text-on-primary hover:bg-primary"
            >
              <Icon name="add_photo_alternate" className="text-lg" />
              Tạo đơn từ ảnh
            </Link>
          </EmptyState>
        ) : (
          <>
            <ul className="grid gap-3 lg:grid-cols-2">
              {orders.map((o) => (
                <li
                  key={o.id}
                  className={`overflow-hidden rounded-2xl border ${
                    o.status === ORDER_STATUS.SUBMITTED ? 'border-outline-variant/40' : 'border-amber-200'
                  }`}
                >
                  <Link to={`/shipping-orders/${o.id}`} className="flex gap-3 p-3 transition-colors hover:bg-surface-container-low">
                    <div className="relative aspect-[3/4] w-16 shrink-0 overflow-hidden rounded-xl bg-surface-container">
                      <CoverImage src={o.images[0]?.url} alt="" className="size-full" />
                      {o.images.length > 1 && (
                        <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] font-semibold text-white">
                          {o.images.length}
                        </span>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <div className="flex items-center gap-2">
                        <p className="min-w-0 flex-1 truncate text-sm font-bold text-on-surface">{receiver(o)}</p>
                        <OrderStatusBadge status={o.status} ghnStatus={o.ghnStatus} />
                      </div>
                      <p className="line-clamp-1 text-xs text-on-surface-variant">{address(o) || o.rawAddress || '—'}</p>
                      <p className="text-xs text-on-surface-variant">
                        Thu hộ <b className="text-on-surface">{formatVnd(o.codAmount)}</b>
                        {o.shippingFee != null && <> · Ship {formatVnd(o.shippingFee)}</>}
                      </p>
                      <div className="mt-auto flex flex-wrap items-center gap-x-2 pt-1 text-[11px] text-outline">
                        <span>{o.code}</span>
                        {o.ghnOrderCode && <span className="font-semibold text-emerald-700">GHN: {o.ghnOrderCode}</span>}
                        <span>{formatTime(o.createdAt)}</span>
                      </div>
                    </div>
                  </Link>
                  {isBeforePickup(o) && (
                    <div className="flex divide-x divide-outline-variant/40 border-t border-outline-variant/40 text-xs font-bold">
                      <Link
                        to={`/shipping-orders/${o.id}?edit=1`}
                        className="flex h-10 flex-1 items-center justify-center gap-1 text-primary hover:bg-surface-container-low"
                      >
                        <Icon name="edit" className="text-base" />
                        Sửa đơn
                      </Link>
                      <button
                        type="button"
                        onClick={() => setCancelling(o)}
                        className="flex h-10 flex-1 items-center justify-center gap-1 text-error hover:bg-error-container/40"
                      >
                        <Icon name="cancel" className="text-base" />
                        Huỷ đơn
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {hasNextPage && (
              <button
                type="button"
                onClick={() => fetchNextPage()}
                disabled={isFetchingNextPage}
                className="mx-auto flex h-9 items-center gap-1 rounded-lg px-4 text-sm font-bold text-primary hover:bg-surface-container disabled:opacity-60"
              >
                {isFetchingNextPage && <Icon name="progress_activity" className="animate-spin text-base" />}
                Xem thêm đơn
              </button>
            )}
          </>
        )}
      </section>
      {cancelling && (
        <CancelOrderDialog
          order={cancelling}
          onClose={closeCancel}
          onDone={(o) => setSyncNotice({ text: `Đã huỷ đơn GHN ${o.ghnOrderCode}.`, isError: false })}
        />
      )}
    </>
  );
}
