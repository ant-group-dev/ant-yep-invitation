# ANT GROUP – Thư mời Year End Party 2026

Thư mời cá nhân cho từng khách tại **https://gala.ant-group.net/?k=&lt;mã&gt;**.
Bản demo tĩnh (dữ liệu chụp lại từ thư mời của Ms. Phan Đoàn Châu Anh), không cần Sheet: **https://gala.ant-group.net/?demo**.

- **Giao diện** (`docs/`) chạy trên GitHub Pages: ảnh và code là file tĩnh, có CDN và cache.
- **Dữ liệu khách** lấy từ Google Sheet qua Apps Script (`apps-script/`), chạy dưới dạng API JSON.
  Sửa Sheet là thư mời cập nhật ngay, không cần đẩy lại code.

## Cấu trúc

| Đường dẫn | Nội dung |
| --- | --- |
| `docs/index.html` | Trang thư mời: CSS, bộ tải dữ liệu theo `?k=` |
| `docs/app.js` | Dựng 6 trang thư mời, hiệu ứng, nhạc |
| `docs/config.js` | `YEP_API`: URL Web App Apps Script (kết thúc `/exec`). Sửa file này hoặc `app.js` thì tăng `?v=` trong `index.html` để không dính cache |
| `docs/assets/` | Ảnh nền trang (`pages/`), logo (`logos/`) và nhạc nền (`music/`): đổi thì thay file ở đây, logo vá (`brand/`), header, ly rượu (`toast/`) |
| `docs/CNAME` | Domain riêng `gala.ant-group.net` |
| `apps-script/Code.js` | Menu trong Sheet (tạo link, gửi email, kiểm tra link) và API `doGet` |

## API Apps Script

| Gọi | Trả về |
| --- | --- |
| `…/exec?api=1&k=<mã>` | Tên, chức danh, công ty, danh sách tài nguyên |
| `…/exec?api=1&k=<mã>&asset=<KEY>` | Data URL của `AVATAR` |
| `…/exec?k=<mã>` (link cũ) | Trang chuyển sang `gala.ant-group.net/?k=<mã>` |

Mã `k` gồm 64 ký tự hex ngẫu nhiên, nằm ở cột H của Sheet. Không có mã thì không lấy được dữ liệu khách.

## Cài đặt

### Apps Script

1. Mở Sheet → **Tiện ích mở rộng → Apps Script**, dán nội dung `apps-script/Code.js` thay cho mã cũ
   (hoặc dùng `clasp push` với `.clasp.json` tạo từ `.clasp.json.example`).
2. **Triển khai → Quản lý bản triển khai** → sửa bản triển khai hiện có → **Phiên bản mới**.
   Thực thi với tư cách *Tôi*, quyền truy cập *Bất kỳ ai*. Giữ nguyên bản triển khai cũ thì URL `/exec` không đổi.
3. Mở lại Sheet một lần: `onOpen` tự lưu ID Sheet vào Script Properties (`YEP_ID`).
4. Menu **THƯ MỜI YEP → Tạo link thư mời**: cột H chuyển sang link `https://gala.ant-group.net/?k=…`, giữ nguyên mã cũ.

Muốn dùng domain khác thì thêm dòng `INVITE_URL` vào tab **Thiết lập**.

### GitHub Pages

- **Settings → Pages**: nhánh `main`, thư mục `/docs`, custom domain `gala.ant-group.net`, bật **Enforce HTTPS**.
- DNS của `ant-group.net`: bản ghi `CNAME` cho `gala` trỏ về `ant-group-dev.github.io`.
- `docs/config.js`: `YEP_API` là URL `/exec` của Web App.

## Sheet

- **Danh sách tham gia Tất niên**: dữ liệu từ dòng 4, các cột A–L. B: tên, C: chức danh, E: email,
  F: công ty, G: avatar, H: link thư mời, I: trạng thái gửi, L: giới tính.
- **Thiết lập**: cột B là mã (`INVITE_URL`, `MAP_URL`, …), cột C là giá trị hoặc link Drive.
