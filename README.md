# AI Boardroom

Phòng họp điều phối **ChatGPT · Gemini · Claude** — Web App tiếng Việt, dùng được trên iPhone và máy tính.

- **ChatGPT** — Tổng chỉ huy: nhận yêu cầu, phân công, nghiệm thu, kết luận.
- **Gemini** — Chuyên gia nghiên cứu, phản biện.
- **Claude** — Kỹ sư xây dựng, bàn giao sản phẩm.

Ứng dụng **không gọi API**, **không kết nối tự động** với AI nào. Bạn sao chép nội dung bàn giao, dán vào tài khoản AI của mình, rồi dán kết quả trả về.

---

## 1. Kiến trúc

| Thành phần | Lựa chọn | Lý do |
|---|---|---|
| Giao diện | HTML + CSS + JavaScript thuần (không framework, không bước build) | Miễn phí, mở là chạy, dễ sửa, không phụ thuộc thư viện |
| Lưu trữ | `localStorage` của trình duyệt | Miễn phí, không cần máy chủ, không tài khoản |
| Đồng bộ thiết bị | Sao lưu / khôi phục bằng file JSON | Không cần backend, không lộ dữ liệu |
| Mã nguồn | GitHub | Quản lý phiên bản |
| Triển khai | GitHub Pages (hoặc Netlify / Cloudflare Pages / Vercel) | Miễn phí, HTTPS |

```
ai-boardroom/
├── index.html    # Cấu trúc giao diện
├── styles.css    # Giao diện, responsive, chế độ sáng/tối
├── app.js        # Toàn bộ logic: mẫu bàn giao, tách phân công, lưu trữ, sao lưu
├── README.md
└── .gitignore
```

Luồng dữ liệu: `Yêu cầu → Lệnh phân công (ChatGPT) → Tách phần việc → Bàn giao (Gemini, Claude) → Thu kết quả → Lệnh tổng hợp (ChatGPT) → Kết luận → Nghiệm thu`.

## 2. Cách sử dụng (5 bước)

1. **Yêu cầu** — nhập tên, yêu cầu chi tiết, bối cảnh, kết quả mong muốn, thời hạn. Chọn chuyên gia tham gia.
2. **Phân công** — ở ghế ChatGPT bấm *Sao chép lệnh* → *Mở ChatGPT* → dán, gửi. Copy toàn bộ câu trả lời, dán vào ô *Bản phân công ChatGPT trả về*.
3. **Bàn giao** — ứng dụng tự tách phần việc cho Gemini và Claude dựa trên tiêu đề `## PHÂN CÔNG GEMINI`, `## PHÂN CÔNG CLAUDE` (lệnh phân công đã yêu cầu ChatGPT dùng đúng tiêu đề này). Bấm *Sao chép bàn giao* cho từng AI. Có thể sửa tay; bấm *Tạo lại từ mẫu* để quay về bản tự động.
4. **Thu kết quả** — dán câu trả lời của Gemini, Claude vào ô kết quả.
5. **Nghiệm thu** — bấm *Sao chép lệnh tổng hợp* → dán vào ChatGPT → dán kết luận về → *Nghiệm thu & đóng phiên*. Bấm *Xuất báo cáo* để lấy bản Markdown.

Mẹo: dùng nút **Copy** dưới câu trả lời của mỗi AI để giữ định dạng.

## 3. Chạy trên máy tính

Mở trực tiếp file `index.html` bằng Chrome/Edge/Safari là chạy được.
Hoặc chạy máy chủ tĩnh (khuyến nghị, để chức năng sao chép hoạt động ổn định):

```bash
cd ai-boardroom
python3 -m http.server 8080
# mở http://localhost:8080
```

## 4. Đưa mã nguồn lên GitHub

**Cách A — không cần dòng lệnh**
1. Đăng nhập github.com → **New repository** → tên `ai-boardroom` → chọn *Public* (GitHub Pages miễn phí cần Public với tài khoản Free) → **Create repository**.
2. Bấm **uploading an existing file** → kéo thả `index.html`, `styles.css`, `app.js`, `README.md`, `.gitignore` → **Commit changes**.

**Cách B — dòng lệnh**
```bash
cd ai-boardroom
git init
git add .
git commit -m "AI Boardroom v1"
git branch -M main
git remote add origin https://github.com/<tên-tài-khoản>/ai-boardroom.git
git push -u origin main
```
Khi được hỏi mật khẩu, dùng **Personal Access Token** (GitHub → Settings → Developer settings → Tokens). Không bao giờ ghi token vào mã nguồn.

## 5. Triển khai online miễn phí

**GitHub Pages**
1. Repository → **Settings** → **Pages**.
2. *Source*: **Deploy from a branch** → Branch **main** / thư mục **/(root)** → **Save**.
3. Sau 1–2 phút, link có dạng `https://<tên-tài-khoản>.github.io/ai-boardroom/`.

**Netlify (thay thế)**: app.netlify.com → *Add new site* → *Deploy manually* → kéo thả thư mục `ai-boardroom`.

**Trên iPhone**: mở link bằng Safari → nút Chia sẻ → **Thêm vào MH chính** để dùng như ứng dụng.

## 6. Bảo mật & dữ liệu

- Không có khóa API, mật khẩu hay thông tin đăng nhập nào trong mã nguồn.
- Dữ liệu chỉ nằm trong trình duyệt của từng thiết bị; không gửi đi đâu.
- Xóa dữ liệu trình duyệt / dùng chế độ ẩn danh sẽ mất lịch sử → hãy **Sao lưu** định kỳ.
- Nội dung bạn dán vào ChatGPT, Gemini, Claude tuân theo chính sách của từng nhà cung cấp. **Không dán thông tin khách hàng định danh, số tài khoản, dữ liệu mật của ngân hàng.**
- Nội dung người dùng được escape khi hiển thị (chống chèn mã).

## 7. Đã kiểm thử

Bộ kiểm thử tự động (Playwright + Chrome) — 49/49 đạt, gồm luồng đầy đủ 5 bước, tách phân công (tiêu đề `##` và tiêu đề in đậm), sao chép clipboard, lưu/tải lại, tạo/nhân bản/xóa/tìm/lọc phiên, sao lưu/khôi phục, chống XSS, giao diện iPhone 13 (không tràn ngang, tab chuyên gia, ngăn lịch sử, nút ≥ 44px, ô nhập ≥ 16px), chế độ tối.

## 8. Giới hạn hiện tại

- Chuyển giao thủ công; không tự gửi/nhận với AI.
- Lịch sử không tự đồng bộ giữa iPhone và máy tính (dùng Sao lưu/Khôi phục).
- `localStorage` giới hạn khoảng 5 MB/trang web — đủ cho hàng trăm phiên họp văn bản, không phù hợp lưu tệp lớn.
- Tách phân công dựa trên tiêu đề; nếu ChatGPT không giữ đúng tiêu đề, ứng dụng gửi kèm toàn bộ bản phân công (vẫn dùng được, chỉ dài hơn).
- Chưa hỗ trợ đính kèm tệp/ảnh; chưa có nhiều vòng chỉnh sửa trong một phiên (có thể nhân bản phiên để làm vòng mới).

## 9. Hướng phát triển gợi ý (v2)

- Vòng phản hồi lặp: ChatGPT yêu cầu sửa → giao lại → nghiệm thu lần 2.
- Thư viện mẫu nhiệm vụ (kế hoạch kinh doanh, phân tích khách hàng, soạn văn bản…).
- Đồng bộ đa thiết bị miễn phí qua GitHub Gist riêng tư hoặc Supabase gói miễn phí (cần đăng nhập — cân nhắc bảo mật).
