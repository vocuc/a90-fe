BÀI VIẾT MẪU - ĐẶC TẢ TỪNG LOẠI CHO LỆNH /lap-ke-hoach
======================================================================

Ngày: 2026-11-21. Mỗi loại 1 file <key>.txt. Đọc file của loại đang bàn + mục QUY TẮC CHUNG dưới đây.
Nguồn: D:\OSPanel\home\a90.local\app\Support\PostSamples.php, skill D:\FlowKit\.claude\skills\lap-ke-hoach.

QUY TẮC CHUNG (mọi loại)
----------------------------------------
- 1 slot giờ = 1 bài; format bài = format slot (ảnh / video). Bài video: đúng số ảnh của video template, không chữ.
- Chọn bài viết mẫu theo tỉ lệ tuyến đã duyệt, rải đều, không 2 bài cùng mẫu liền nhau nếu tránh được.
- Hook: theo chân dung khách hàng + dịp lễ gần ngày đăng + tình huống. Chủ đề (Tết...) chỉ là hook. Không nêu hãng.
- Chữ trên ảnh: chỉ slide bài viết mẫu cho phép, ngắn, KHÔNG emoji, nói như người thật; chọn template chữ đã duyệt.
- Caption: title <= title_max của kênh, theo Yêu cầu kênh; content để RỖNG (nội dung dài làm TikTok co khung ảnh 3:4);
  hashtag tối đa hashtags_max, chỉ trong kho hashtag kênh.
- Chủ đề (2026-11-21): mọi bài có topic_id, CHỈ chọn chủ đề có sẵn của kênh (worker lập chủ đề / chủ shop tạo);
  cùng chủ đề + cùng loại bài không lặp trong 14 ngày. Hook viết theo chủ đề + loại bài.
- Ảnh sản phẩm (2026-11-21): KHÔNG xem ảnh. kehoach.py products <id-kênh> <tag>=... lọc sản phẩm đã gắn tag theo tag
  của chủ đề, mỗi sản phẩm 1 ref (A51 chọn ngẫu nhiên trong 10 ảnh tạo gần nhất); ưu tiên used thấp / lâu chưa dùng.
  Sản phẩm chưa gắn tag: chạy /gan-tag-san-pham. Xem ../chu-de-va-tag-san-pham.txt.
- Không bịa thông tin: giá, ưu đãi, chính sách, bảng size chỉ dùng khi có trong Yêu cầu kênh.
- Bài sai bị backend trả rejected kèm lý do: sửa, gửi lại tối đa 2 lần, vẫn sai thì để trống slot.

CHỈ BÀI ĐÃ LÀM XONG MỚI BẬT (người dùng chốt 2026-11-21)
----------------------------------------
- PostSamples::READY (D:\OSPanel\home\a90.local\app\Support\PostSamples.php) = danh sách bài bật, hiện: top_n, lookbook,
  one_shoe_many_looks, shoe_by_style, one_shoe_many_styles, unboxing, video_type_01. Làm xong bài nào thì thêm key vào READY + đổi trạng thái trong mục lục thành "ĐÃ LÀM".
- Bài chưa bật: không thêm được vào tuyến (SAMPLE_NOT_READY), không lập kế hoạch được, không gắn template chữ được;
  tuyến cũ có bài chưa bật thì bài đó bị bỏ qua; tuyến không còn bài bật nào = kênh thiếu tuyến.
- Frontend: tab Bài viết mẫu hiện "Chưa làm xong", tab Tuyến nội dung chỉ thêm được bài bật.
- Bài video: chỉ Video - Type 01. Số slot video của kỳ = % các bài viết mẫu video trong tuyến (ô "% bài video" ở Cấu hình đã
  bỏ 2026-11-22). Kênh không dùng video: tuyến không có Video - Type 01.

MỤC LỤC
----------------------------------------
3 nhóm theo cách sản xuất (chốt 2026-11-23): bài ra VIDEO -> Video (kể cả dựng từ ảnh phối đồ); bài có ảnh phối đồ (kể cả
lai ảnh sản phẩm) -> Phối đồ; còn lại -> Ảnh sản phẩm. Mục đích bài (kéo view, bán hàng...) xem field goal.

Phối đồ (outfit):
  lookbook               Outfit                       ĐÃ LÀM: chủ đề + hashtag -> lô phối đồ có sẵn hook, tìm outfit theo hashtag; chữ từng ảnh outfit = outfit.texts tuỳ chọn (2026-11-24)
  outfit_by_day          Outfit theo ngày / dịp       ĐÃ GỘP vào lookbook 2026-11-24 (chữ ngày = outfit.texts)
  one_shoe_many_looks    Outfit - theo sản phẩm       ĐÃ LÀM 2026-11-24: lô phối đồ gắn sản phẩm có tags.kieu (hashtag loại giày chung OOTD), outfit cùng loại giày, Flow vẽ đúng giày
  shoe_by_style          Chọn giày theo Gu            ĐÃ LÀM 2026-12-02: 1 gu / bài, 4-5 sản phẩm, lô mode style; mỗi sản phẩm = slide sản phẩm (tên outfit + phối cùng giày) + slide outfit
  one_shoe_many_styles   1 đôi – nhiều cách phối      ĐÃ CODE 2026-12-11 (chưa deploy): 1 sản phẩm, 3-4 outfit, mỗi ảnh 1 nhãn theo 1 trục (gu / sự kiện / món đồ), bìa theo mẫu bìa A51
  box_to_feet            Từ hộp lên chân              LÀM ĐƯỢC NẾU CÓ ẢNH KHỚP (rất khó)
  before_after           Trước / sau                  THIẾU ẢNH 'TRƯỚC'
Ảnh sản phẩm (product):
  unboxing               Đập hộp                      ĐÃ LÀM: kiểu bài ảnh chủ shop hay đăng, duyệt kỳ tạo lô tự động, không chữ
  top_n                  Top N                        ĐÃ LÀM: content-worker dựng bìa ghép + chữ #1..#N
  shoe_by_outfit         Chọn giày theo trang phục    ĐÃ BỎ 2026-11-24 (làm xong rồi bỏ, gỡ khỏi A51 + content-worker)
  closeup                Soi cận cảnh                 LÀM ĐƯỢC MỘT PHẦN (chưa cắt cận được)
  color_options          1 mẫu nhiều màu              LÀM ĐƯỢC NẾU CÓ ẢNH (hệ thống chưa biết màu)
  this_or_that           A hay B                      LÀM ĐƯỢC (chưa có slide ghép 2 ảnh)
  which_suits_you        Bạn hợp đôi nào              LÀM ĐƯỢC
  pov                    POV                          LÀM ĐƯỢC
  meme_types             Meme 'N kiểu người'          LÀM ĐƯỢC
  size_guide             Chọn size                    LÀM ĐƯỢC (chữ dài, xem lại độ đẹp)
  care_tips              Bảo quản / mẹo               LÀM ĐƯỢC
  faq                    Hỏi đáp                      LÀM ĐƯỢC NẾU CÓ THÔNG TIN SHOP
  gift_by_receiver       Quà theo người nhận          LÀM ĐƯỢC
  by_budget              Theo mức giá                 CHƯA LÀM ĐƯỢC (không có giá sản phẩm)
  sale                   Ưu đãi                       LÀM ĐƯỢC NẾU CÓ THÔNG TIN ƯU ĐÃI
Video (video):
  video_type_01          Video - Type 01              ĐÃ LÀM: bài video, lệnh chọn sản phẩm, A51 chọn template + ảnh, worker dựng video
  daily_drop             Mỗi ngày 1 mẫu / đếm ngược   LÀM ĐƯỢC
  numbered               Đánh số tập                  LÀM ĐƯỢC
  (cần xây thêm dạng video: video Top N, video lookbook, video soi cận cảnh, video đếm ngược...)

TỔNG HỢP CHỖ CẦN QUYẾT (chi tiết trong từng file)
----------------------------------------
- Ghép ảnh (collage) cho A hay B, Top N.
- Cắt cận 1 ảnh thành nhiều slide (Soi cận cảnh).
- Ảnh phối đồ mang đúng giày sản phẩm: ĐÃ LÀM cho Outfit - theo sản phẩm (Flow, 2026-11-24); Từ hộp lên chân chưa.
- Hook cố định cho lô phối đồ (Lookbook) + chọn outfit theo gì.
- Dữ liệu shop còn thiếu: giá sản phẩm, màu / biến thể, chính sách ship-đổi trả, bảng size, ưu đãi đang chạy.
- Bỏ hay giữ: Trước / sau (thiếu ảnh 'trước'), Theo mức giá (thiếu giá).
