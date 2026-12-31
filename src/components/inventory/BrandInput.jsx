import HashtagInput from '../template/HashtagInput';
import { NO_BRAND } from '../../api/inventory';
import { hashtagSlug } from '../../utils/hashtag';

const MAX_PICKS = 8;

/** Ô nhập nhãn thương hiệu. known: nhãn shop đang dùng, hiện thành nút bấm nhanh. */
export default function BrandInput({ value, onChange, known = [], error, hint = 'Nhấn Enter hoặc dấu phẩy để thêm.' }) {
  const picks = (text) => known.filter((b) => b !== NO_BRAND && !value.includes(b) && hashtagSlug(b).startsWith(hashtagSlug(text))).slice(0, MAX_PICKS);
  return (
    <HashtagInput
      label="Nhãn thương hiệu"
      placeholder="Ví dụ: nike, adidas, newbalance"
      value={value}
      onChange={onChange}
      error={error}
      hint={hint}
      lowercase
      remoteSuggest={false}
      quickPicks={picks}
    />
  );
}
