import { useState } from 'react';
import { Link } from 'react-router-dom';
import CoverImage from '../common/CoverImage';
import FilterPicker from '../common/FilterPicker';
import Icon from '../common/Icon';
import { EmptyState, ErrorState, Skeleton } from '../common/Feedback';
import { thumbOf, useGenerationFilters, useGenerationHistory } from '../../hooks/generationQueries';

const GRID = 'grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6';

/**
 * Chọn ảnh đã tạo trên A51 (lịch sử tạo ảnh, chỉ ảnh hoàn tất) CỦA KÊNH channelId (note/bai-dang-theo-kenh.txt: bài chỉ
 * dùng ảnh của kênh; chưa chọn kênh thì chưa hiện ảnh).
 * selected: [{ key, generationId, outputId, url, thumbUrl, creativeSlug, creativeTitle }] theo thứ tự chọn.
 * exclude: key (`${generationId}_${outputId}`) của ảnh đã có trong bài, không cho chọn lại.
 * Lọc theo sản phẩm (generations.product_id); ảnh đã chọn giữ nguyên khi đổi bộ lọc.
 */
export default function A51ImagePicker({ channelId, selected, onChange, max, exclude = [] }) {
  const [productId, setProductId] = useState('');
  const { data: filters } = useGenerationFilters();
  const products = filters?.products ?? [];
  const { data, isLoading, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useGenerationHistory(20, undefined, {
    channel: channelId ? String(channelId) : undefined,
    productId: productId || undefined,
  });

  const images = (data?.pages ?? [])
    .flatMap((p) => p.items)
    .flatMap((g) =>
      (g.outputs ?? [])
        .filter((o) => o.status === 'completed' && o.image_url)
        .map((o) => ({
          key: `${g.id}_${o.id}`,
          generationId: g.id,
          outputId: o.id,
          url: o.image_url,
          thumbUrl: thumbOf(o),
          creativeSlug: g.creative?.slug ?? null,
          creativeTitle: g.creative?.title ?? null,
        })),
    )
    .filter((img) => !exclude.includes(img.key));

  const order = (key) => selected.findIndex((s) => s.key === key);
  const full = selected.length >= max;
  const toggle = (img) => {
    if (order(img.key) >= 0) onChange(selected.filter((s) => s.key !== img.key));
    else if (!full) onChange([...selected, img]);
  };

  if (!channelId) {
    return <EmptyState icon="tv" message="Chọn kênh trước để thấy ảnh tạo cho kênh đó." />;
  }
  const filter = (products.length > 0 || productId) && (
    <div className="flex max-w-sm items-center gap-2">
      <FilterPicker
        label="Lọc ảnh theo sản phẩm"
        allLabel="Tất cả sản phẩm"
        icon="inventory_2"
        value={productId}
        options={products.map((p) => ({ value: p.id, label: p.name || `Sản phẩm #${p.id}`, image: p.cover_url }))}
        onChange={setProductId}
      />
    </div>
  );
  let body;
  if (error) body = <ErrorState error={error} onRetry={refetch} />;
  else if (isLoading) {
    body = (
      <div className={GRID}>
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="aspect-square" />
        ))}
      </div>
    );
  } else if (!images.length) {
    body = productId ? (
      <EmptyState icon="photo_library" message="Sản phẩm này chưa có ảnh nào tạo cho kênh này.">
        <button type="button" onClick={() => setProductId('')} className="text-sm font-bold text-primary hover:underline">
          Xem tất cả sản phẩm
        </button>
      </EmptyState>
    ) : (
      <EmptyState icon="photo_library" message="Kênh này chưa có ảnh nào (ảnh tạo không chọn kênh không dùng được).">
        <Link to="/posts/new?source=new" replace className="text-sm font-bold text-primary hover:underline">
          Tạo ảnh mới
        </Link>
      </EmptyState>
    );
  }
  if (body) {
    return (
      <div className="space-y-3">
        {filter}
        {body}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {filter}
      <div className={GRID}>
        {images.map((img) => {
          const n = order(img.key);
          const picked = n >= 0;
          return (
            <button
              key={img.key}
              type="button"
              onClick={() => toggle(img)}
              disabled={!picked && full}
              aria-pressed={picked}
              aria-label={img.creativeTitle ?? 'Ảnh'}
              className={`relative aspect-square overflow-hidden rounded-xl transition-all disabled:opacity-40 ${
                picked ? 'ring-[3px] ring-primary-container ring-offset-2' : 'hover:opacity-90'
              }`}
            >
              <CoverImage src={img.thumbUrl} alt="" className="size-full" />
              <span
                className={`absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-full border-2 text-xs font-bold ${
                  picked ? 'border-primary-container bg-primary-container text-on-primary' : 'border-white bg-black/20'
                }`}
              >
                {picked && n + 1}
              </span>
            </button>
          );
        })}
      </div>
      {hasNextPage && (
        <button
          type="button"
          onClick={() => fetchNextPage()}
          disabled={isFetchingNextPage}
          className="mx-auto flex h-9 items-center gap-1 rounded-lg px-4 text-sm font-bold text-primary hover:bg-surface-container disabled:opacity-60"
        >
          {isFetchingNextPage && <Icon name="progress_activity" className="animate-spin text-base" />}
          Tải thêm ảnh
        </button>
      )}
    </div>
  );
}
