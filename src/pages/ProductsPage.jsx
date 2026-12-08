import { useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import useSeo from '../hooks/useSeo';
import CoverImage from '../components/common/CoverImage';
import Icon from '../components/common/Icon';
import { EmptyState, ErrorState, Skeleton } from '../components/common/Feedback';
import ProductFormDialog from '../components/product/ProductFormDialog';
import ProductShareDialog from '../components/product/ProductShareDialog';
import ProductTagsDialog from '../components/product/ProductTagsDialog';
import AiTagDialog from '../components/product/AiTagDialog';
import { TAG_JOB_KEY, getTagJob, isTagJobRunning, tagChips } from '../api/productTags';
import { useCreatorProfile } from '../hooks/creatorQueries';
import { AUTO_KEYS, deleteProduct, getProductImageFile, listProducts, setProductActive } from '../api/autoBatch';
import { Switch } from '../components/template/inputs';
import { useConfirm } from '../components/common/ConfirmDialog';
import BackButton from '../components/common/BackButton';

const PAGE_SIZE = 20;

const TABS = [
  { value: 'active', label: 'Đang hoạt động', icon: 'toggle_on', isActive: true },
  { value: 'inactive', label: 'Không hoạt động', icon: 'toggle_off', isActive: false },
];

/** Tag sản phẩm (AI gắn, chủ shop sửa): nhãn ngắn + chip tag, nút sửa cho chủ sản phẩm. */
function ProductTags({ product, onEditTags }) {
  const chips = tagChips(product.tags);
  return (
    <div className="!mt-2 rounded-lg border border-outline-variant/40 px-2 py-1.5">
      <div className="flex items-center gap-1">
        <p className="flex-1 truncate text-[11px] font-semibold text-on-surface-variant">
          {product.aiLabel ? (
            <>
              Tag: <span className="text-on-surface">{product.aiLabel}</span>
            </>
          ) : (
            'Chưa gắn tag'
          )}
        </p>
        {product.isOwner && (
          <button
            type="button"
            onClick={onEditTags}
            className="flex h-6 items-center gap-0.5 rounded-md px-1.5 text-[11px] font-bold text-primary hover:bg-surface-container"
          >
            <Icon name="sell" className="text-sm" />
            Sửa tag
          </button>
        )}
      </div>
      {chips.length > 0 ? (
        <div className="mt-1 flex flex-wrap gap-1">
          {chips.map((c) => (
            <span key={`${c.field}-${c.value}`} className="rounded bg-surface-container px-1.5 py-0.5 text-[11px] text-on-surface-variant">
              {c.label}
            </span>
          ))}
        </div>
      ) : (
        <p className="mt-0.5 text-[11px] text-on-surface-variant">Đội A51 gắn tag (cần ảnh trường anh_san_pham), hoặc bạn tự gắn.</p>
      )}
    </div>
  );
}

/** Trạng thái lượt "Gắn tag bằng AI" gần nhất. */
function TagJobStatus({ job }) {
  if (!job) return null;
  const running = isTagJobRunning(job);
  const box = running ? 'bg-sky-50 text-sky-900' : job.status === 'completed' ? 'bg-emerald-50 text-emerald-900' : 'bg-error-container/60 text-on-error-container';
  const r = job.result ?? {};
  const text = {
    queued: `Đang chờ worker gắn tag nhận việc (${job.product_count} sản phẩm)...`,
    processing: `AI đang gắn tag ${job.product_count} sản phẩm...`,
    completed: `Gắn tag bằng AI xong: ${r.updated ?? 0}/${r.requested ?? job.product_count} sản phẩm${
      r.skipped ? ` (${r.skipped} sản phẩm giữ trường bạn đã sửa)` : ''
    }${r.errors ? `, ${r.errors} sản phẩm lỗi` : ''}.`,
    failed: `Gắn tag bằng AI lỗi: ${job.error_message || 'worker không gắn được tag'}. Bấm gắn lại.`,
  }[job.status];
  return (
    <p className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${box}`}>
      <Icon name={running ? 'progress_activity' : job.status === 'completed' ? 'check_circle' : 'error'} className={`text-base ${running ? 'animate-spin' : ''}`} />
      {text}
    </p>
  );
}

function ProductCard({ product, onEdit, onEditTags }) {
  const queryClient = useQueryClient();
  const [deleting, setDeleting] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const { confirm, alert } = useConfirm();
  const title = product.name || `Sản phẩm #${product.id}`;

  // Tải ảnh gốc qua API (signed URL S3 không tải trực tiếp được vì CORS), mỗi ảnh một file
  const downloadImages = async () => {
    setDownloading(true);
    try {
      for (const img of product.images) {
        const file = await getProductImageFile(product.id, img);
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${title}_${file.name}`.replace(/[\\/:*?"<>|]+/g, '_');
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        // Trình duyệt chặn nếu bấm tải nhiều file cùng lúc
        await new Promise((r) => setTimeout(r, 300));
      }
    } catch (err) {
      alert(err?.message || 'Không tải được ảnh sản phẩm, vui lòng thử lại.');
    } finally {
      setDownloading(false);
    }
  };

  const remove = async () => {
    if (!(await confirm(`Xoá "${title}"? Lô đã tạo từ sản phẩm này vẫn giữ nguyên.`, { confirmLabel: 'Xoá', danger: true }))) return;
    setDeleting(true);
    try {
      await deleteProduct(product.id);
      await queryClient.invalidateQueries({ queryKey: AUTO_KEYS.products });
    } catch (err) {
      alert(err?.message || 'Không xoá được sản phẩm, vui lòng thử lại.');
      setDeleting(false);
    }
  };

  // Cập nhật ngay trong cache, lỗi thì trả lại như cũ
  const patchCache = (isActive) =>
    queryClient.setQueryData(AUTO_KEYS.products, (old) =>
      old && {
        ...old,
        pages: old.pages.map((pg) => ({ ...pg, items: pg.items.map((it) => (it.id === product.id ? { ...it, isActive } : it)) })),
      },
    );

  const toggleActive = async (isActive) => {
    setToggling(true);
    patchCache(isActive);
    try {
      await setProductActive(product.id, isActive);
    } catch (err) {
      patchCache(!isActive);
      alert(err?.message || 'Không đổi được trạng thái sản phẩm, vui lòng thử lại.');
    } finally {
      setToggling(false);
    }
  };

  return (
    <div
      className={`relative flex gap-3 rounded-2xl border border-outline-variant/40 p-3 lg:flex-col ${
        product.isActive ? '' : 'bg-surface-container-low'
      }`}
    >
      {/* Ảnh giữ nguyên tỷ lệ gốc, không cắt: desktop cao theo ảnh, mobile vừa khung 80px */}
      <CoverImage
        src={product.coverUrl}
        alt=""
        className={`size-20 shrink-0 rounded-xl bg-surface-container !object-contain lg:h-auto lg:min-h-40 lg:w-full ${
          product.isActive ? '' : 'opacity-50 grayscale'
        }`}
      />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate text-sm font-bold text-on-surface">{title}</p>
        {!product.isOwner && (
          <p className="flex w-fit max-w-full items-center gap-1 rounded-full bg-tertiary-fixed px-2 py-0.5 text-[11px] font-semibold text-on-tertiary-fixed-variant">
            <Icon name="group" className="text-sm" />
            <span className="truncate">Được chia sẻ bởi {product.ownerName || 'shop khác'}</span>
          </p>
        )}
        {product.isOwner && product.shareCount > 0 && (
          <p className="flex items-center gap-1 text-[11px] font-semibold text-primary">
            <Icon name="share" className="text-sm" />
            Đang chia sẻ cho {product.shareCount} tài khoản
          </p>
        )}
        {product.hashtags.length > 0 && (
          <p className="truncate text-xs font-semibold text-primary">{product.hashtags.map((h) => `#${h}`).join(' ')}</p>
        )}
        <div className="flex flex-wrap gap-1">
          {product.images.map((img) => (
            <span key={img.id} className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[11px] text-on-surface-variant">
              {img.fieldKey}
            </span>
          ))}
        </div>
        <p className="text-xs text-on-surface-variant">
          {product.images.length} ảnh sản phẩm · Đã tạo {product.generatedImageCount} ảnh
        </p>
        <ProductTags product={product} onEditTags={onEditTags} />
        {/* Bật tắt là của chủ sản phẩm; người được chia sẻ chỉ xem trạng thái */}
        <div className="!mt-2 rounded-lg bg-surface-container-low px-2 py-1.5">
          <Switch
            label={product.isActive ? 'Đang hoạt động' : 'Đã tắt'}
            hint={
              !product.isOwner
                ? 'Chủ sản phẩm bật / tắt'
                : product.isActive
                  ? 'Được tạo lô tự động'
                  : 'Không được tạo lô tự động'
            }
            checked={product.isActive}
            disabled={toggling || !product.isOwner}
            onChange={toggleActive}
          />
        </div>
        {/* Tạo lô tay cho sản phẩm này: chọn creative + số ảnh, ảnh sản phẩm tự điền vào trường ảnh trùng key */}
        <div className="!mt-2 flex flex-wrap gap-2">
          <Link
            to="/batches/new"
            state={{ product }}
            className="flex h-8 w-fit items-center gap-1 rounded-lg bg-primary-container px-3 text-xs font-bold text-on-primary hover:bg-primary"
          >
            <Icon name="auto_awesome" className="text-base" />
            Tạo ảnh
          </Link>
          {/* Tài nguyên: ảnh / ảnh phối đồ / video đã tạo cho sản phẩm, lọc theo kênh */}
          <Link
            to={`/seller/items/${product.id}/resources`}
            state={{ product }}
            className="flex h-8 w-fit items-center gap-1 rounded-lg border border-outline-variant/60 px-3 text-xs font-bold text-on-surface hover:border-primary-container hover:text-primary"
          >
            <Icon name="perm_media" className="text-base" />
            Tài nguyên
          </Link>
          {product.images.length > 0 && (
            <button
              type="button"
              onClick={downloadImages}
              disabled={downloading}
              className="flex h-8 w-fit items-center gap-1 rounded-lg border border-outline-variant/60 px-3 text-xs font-bold text-on-surface hover:border-primary-container hover:text-primary disabled:opacity-50"
            >
              <Icon name={downloading ? 'progress_activity' : 'download'} className={`text-base ${downloading ? 'animate-spin' : ''}`} />
              Tải ảnh
            </button>
          )}
        </div>
      </div>
      {/* Sản phẩm được chia sẻ: không sửa / xoá */}
      {product.isOwner && (
      <div className="flex shrink-0 flex-col gap-1 lg:absolute lg:right-5 lg:top-5 lg:flex-row lg:rounded-lg lg:bg-surface-container-lowest/90 lg:shadow">
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Sửa ${title}`}
          className="flex size-8 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container"
        >
          <Icon name="edit" className="text-lg" />
        </button>
        <button
          type="button"
          onClick={remove}
          disabled={deleting}
          aria-label={`Xoá ${title}`}
          className="flex size-8 items-center justify-center rounded-lg text-error hover:bg-error-container/40 disabled:opacity-50"
        >
          <Icon name={deleting ? 'progress_activity' : 'delete'} className={`text-lg ${deleting ? 'animate-spin' : ''}`} />
        </button>
      </div>
      )}
    </div>
  );
}

/**
 * /seller/items: sản phẩm cho tạo lô tự động (note/auto-tao-lo.txt). Cần hồ sơ người bán.
 */
export default function ProductsPage() {
  useSeo({ title: 'Quản lý sản phẩm', noindex: true });
  const queryClient = useQueryClient();
  const { hasProfile, meLoaded } = useCreatorProfile();
  // null: đóng, {}: thêm mới, { product }: sửa
  const [editing, setEditing] = useState(null);
  // Hộp thoại chia sẻ hàng loạt
  const [sharing, setSharing] = useState(false);
  // Sản phẩm đang sửa tag
  const [tagging, setTagging] = useState(null);
  // Hộp thoại "Gắn tag bằng AI" (chọn nhiều sản phẩm)
  const [aiTagging, setAiTagging] = useState(false);
  // Lượt gắn tag AI gần nhất: đang chạy thì tải lại mỗi 10 giây; vừa xong thì tải lại danh sách sản phẩm
  const lastTagStatus = useRef(null);
  const { data: tagInfo } = useQuery({
    queryKey: TAG_JOB_KEY,
    queryFn: getTagJob,
    enabled: hasProfile,
    refetchInterval: (q) => (isTagJobRunning(q.state.data?.job) ? 10_000 : false),
  });
  useEffect(() => {
    const status = tagInfo?.job?.status;
    if (isTagJobRunning({ status: lastTagStatus.current }) && status && !isTagJobRunning({ status })) {
      queryClient.invalidateQueries({ queryKey: AUTO_KEYS.products });
    }
    lastTagStatus.current = status ?? null;
  }, [tagInfo, queryClient]);
  const tagRunning = isTagJobRunning(tagInfo?.job);

  const { data, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: AUTO_KEYS.products,
    queryFn: ({ pageParam }) => listProducts({ page: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.lastPage ? last.page + 1 : undefined),
    enabled: hasProfile,
  });
  const allProducts = data ? data.pages.flatMap((p) => p.items) : null;

  // API chưa lọc theo trạng thái nên lọc trên các trang đã tải; tab lưu trong URL (?tab=inactive)
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.find((t) => t.value === searchParams.get('tab')) ?? TABS[0];
  const selectTab = (value) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value === TABS[0].value) next.delete('tab');
        else next.set('tab', value);
        return next;
      },
      { replace: true },
    );
  const products = allProducts && allProducts.filter((p) => p.isActive === tab.isActive);
  // Chỉ hiện số lượng khi đã tải hết, tránh hiện số thiếu
  const countOf = (t) => (allProducts && !hasNextPage ? allProducts.filter((p) => p.isActive === t.isActive).length : null);

  // Cuộn gần tới cuối danh sách thì tự tải trang tiếp, hết trang thì thôi
  const sentinelRef = useRef(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasNextPage || isFetchingNextPage) return undefined;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && fetchNextPage(), {
      rootMargin: '300px',
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const addButton = (
    <button
      type="button"
      onClick={() => setEditing({})}
      className="flex h-8 items-center gap-1 rounded-lg bg-primary-container px-3 text-xs font-bold text-on-primary hover:bg-primary"
    >
      <Icon name="add" className="text-base" />
      Thêm sản phẩm
    </button>
  );

  return (
    <>
      <header className="sticky top-[60px] z-30 flex items-center gap-2 border-b border-surface-container bg-surface-container-lowest/90 px-2 py-2 backdrop-blur-md">
        <BackButton fallback="/tools" label="Quay lại" className="flex size-9 items-center justify-center rounded-full hover:bg-surface-container" />
        <h1 className="flex-1 text-base font-bold text-on-surface">Quản lý sản phẩm</h1>
        {hasProfile && (
          <span className="mr-2 flex items-center gap-2">
            {tagInfo?.tag_worker && (
              <button
                type="button"
                onClick={() => setAiTagging(true)}
                disabled={tagRunning}
                title={tagRunning ? 'Đang có lượt gắn tag chưa xong' : undefined}
                className="flex h-8 items-center gap-1 rounded-lg border border-outline-variant/60 px-3 text-xs font-bold text-on-surface hover:border-primary-container hover:text-primary disabled:opacity-50"
              >
                <Icon name="auto_awesome" className="text-base" />
                Gắn tag AI
              </button>
            )}
            <button
              type="button"
              onClick={() => setSharing(true)}
              className="flex h-8 items-center gap-1 rounded-lg border border-outline-variant/60 px-3 text-xs font-bold text-on-surface hover:border-primary-container hover:text-primary"
            >
              <Icon name="share" className="text-base" />
              Chia sẻ
            </button>
            {addButton}
          </span>
        )}
      </header>

      <section className="space-y-3 p-4 lg:py-6">
        {!meLoaded ? (
          <Skeleton className="h-24 w-full" />
        ) : !hasProfile ? (
          <EmptyState icon="storefront" message="Bạn cần tạo cửa hàng trước khi quản lý sản phẩm.">
            <Link to="/seller/settings" className="text-sm font-bold text-primary hover:underline">
              Tạo cửa hàng
            </Link>
          </EmptyState>
        ) : error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : !products ? (
          <div className="grid gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 lg:h-80" />
            ))}
          </div>
        ) : (
          <>
            <p className="flex items-start gap-2 rounded-xl bg-surface-container-low px-3 py-2 text-xs text-on-surface-variant">
              <Icon name="info" className="shrink-0 text-base" />
              <span>
                Bấm "Tạo tự động" ở{' '}
                <Link to="/batches" className="font-bold text-primary hover:underline">
                  Lô ảnh
                </Link>{' '}
                để tạo lô (chỉ sản phẩm đang hoạt động): mỗi lô là 1 sản phẩm với các creative của 1{' '}
                <Link to="/seller/creative-groups" className="font-bold text-primary hover:underline">
                  nhóm creative
                </Link>
                {' '}có creative trùng hashtag với sản phẩm. Sản phẩm ít lô nhất được tạo trước.
              </span>
            </p>
            {tagInfo?.job && <TagJobStatus job={tagInfo.job} />}
            <div role="tablist" aria-label="Trạng thái sản phẩm" className="flex gap-1 rounded-xl bg-surface-container-low p-1 lg:w-fit">
              {TABS.map((t) => {
                const count = countOf(t);
                return (
                  <button
                    key={t.value}
                    type="button"
                    role="tab"
                    aria-selected={tab.value === t.value}
                    onClick={() => selectTab(t.value)}
                    className={`flex h-9 min-w-0 flex-1 items-center justify-center gap-1 rounded-lg px-3 text-xs font-bold transition-colors sm:text-sm ${
                      tab.value === t.value ? 'bg-surface-container-lowest text-on-surface shadow-sm' : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <Icon name={t.icon} className="text-lg" />
                    <span className="truncate">
                      {t.label}
                      {count !== null && ` (${count})`}
                    </span>
                  </button>
                );
              })}
            </div>
            {!allProducts.length ? (
              <EmptyState icon="shopping_bag" message="Chưa có sản phẩm nào.">
                {hasProfile && <div className="mt-2">{addButton}</div>}
              </EmptyState>
            ) : !products.length ? (
              // Còn trang chưa tải thì chờ tải tiếp (sentinel bên dưới), hết rồi mới báo trống
              !hasNextPage && (
                <EmptyState
                  icon={tab.icon}
                  message={tab.isActive ? 'Không có sản phẩm nào đang hoạt động.' : 'Không có sản phẩm nào bị tắt.'}
                />
              )
            ) : (
              <ul className="grid gap-3 lg:grid-cols-4">
                {products.map((p) => (
                  <li key={p.id}>
                    <ProductCard product={p} onEdit={() => setEditing({ product: p })} onEditTags={() => setTagging(p)} />
                  </li>
                ))}
              </ul>
            )}
            {isFetchingNextPage && (
              <div className="grid gap-3 lg:grid-cols-4">
                {Array.from({ length: 2 }).map((_, i) => (
                  <Skeleton key={i} className="h-28 lg:h-80" />
                ))}
              </div>
            )}
            {hasNextPage && <div ref={sentinelRef} className="h-px" aria-hidden="true" />}
          </>
        )}
      </section>

      {sharing && (
        <ProductShareDialog
          onClose={() => setSharing(false)}
          // Giữ hộp thoại mở để xem kết quả / chia sẻ tiếp; danh sách tải lại số tài khoản đang chia sẻ
          onSaved={() => queryClient.invalidateQueries({ queryKey: AUTO_KEYS.products })}
        />
      )}

      {aiTagging && (
        <AiTagDialog
          max={tagInfo?.max}
          fieldKey={tagInfo?.field_key}
          onClose={() => setAiTagging(false)}
          onStarted={() => {
            setAiTagging(false);
            queryClient.invalidateQueries({ queryKey: TAG_JOB_KEY });
          }}
        />
      )}

      {tagging && (
        <ProductTagsDialog
          product={tagging}
          onClose={() => setTagging(null)}
          onSaved={(saved) => {
            setTagging(null);
            // Cập nhật thẻ ngay trong cache (giữ số liệu khác của danh sách)
            queryClient.setQueryData(AUTO_KEYS.products, (old) =>
              old && {
                ...old,
                pages: old.pages.map((pg) => ({
                  ...pg,
                  items: pg.items.map((it) => (it.id === saved.id ? { ...it, aiLabel: saved.aiLabel, tags: saved.tags, tagSources: saved.tagSources } : it)),
                })),
              },
            );
          }}
        />
      )}

      {editing && (
        <ProductFormDialog
          product={editing.product}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            queryClient.invalidateQueries({ queryKey: AUTO_KEYS.products });
          }}
        />
      )}
    </>
  );
}
