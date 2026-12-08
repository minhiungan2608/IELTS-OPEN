# Hướng dẫn dùng và quay video

## Người xem làm gì

1. Vào **Releases**, tải bộ cài: `.exe` cho Windows, `arm64.dmg` cho Mac chip Apple, `x64.dmg` cho Mac Intel.
2. Cài và mở. Windows: **More info → Run anyway**. Mac: kéo app vào **Applications**, mở, rồi **System Settings → Privacy & Security → Open Anyway**.
3. Kéo file zip (hoặc thư mục đã giải nén) vào cửa sổ app.

Không cần cài Node.js. Bản web (GitHub Pages) và file `Open-IELTS.html` vẫn có để dự phòng. Mỗi cách lưu dữ liệu riêng.

## Đóng gói đề để phát

Một file zip gồm các file đề (`.json`, `.ielts`, `.zip`), thư mục audio nếu có, và một file `catalog.csv`. App dựa vào `catalog.csv` để xếp đúng **Cambridge / Vol / Recent** kèm tháng năm. Cột cần có:

```text
original_id,book_title,test_number,part_number,exam_date,clean_title
```

Chỉ để các cột này trong file phát đi: người nhận mở zip sẽ đọc được mọi cột. Nên giữ mỗi zip dưới vài trăm MB và chia theo bộ, ví dụ mỗi cuốn một zip.

## Việc của bạn: đưa lên GitHub (làm một lần)

1. Tạo repository **Public** trên github.com, không tick thêm README hay license.
2. Trong thư mục dự án, chạy lần lượt (thay `TEN_BAN` và `TEN_REPO`):
   ```bash
   git init -b main
   git add -A
   git commit -m "Open IELTS Runner 1.0.0"
   git remote add origin https://github.com/TEN_BAN/TEN_REPO.git
   git push -u origin main
   ```
3. Vào **Settings → Pages → Source**, chọn **GitHub Actions**.
4. Vào tab **Actions**. Chờ **CI** xanh ở cả Windows, macOS, Ubuntu. Nếu **Publish** đỏ vì chạy trước bước 3, bấm **Re-run all jobs**.
5. Tạo bản tải về:
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```
6. Chờ **Publish** xanh (khoảng vài phút), rồi kiểm tra mục **Releases** có `.exe`, hai `.dmg` và `Open-IELTS.html`.

Trước khi quay, cài thử file `.exe` trên một máy Windows thật.

## Kịch bản video

1. **Mở đầu:** đây là phòng luyện Listening và Reading giống thi trên máy; đề không bị gửi đi đâu.
2. **Cài app:** tải bộ cài từ Releases, quay cả bước bấm qua cảnh báo lần đầu.
3. **Nhận đề:** xin file `.zip` từ bạn. Giải nén hay không đều được.
4. **Thêm đề:** kéo file zip hoặc thư mục vào cửa sổ, hoặc bấm **Chọn file zip** / **Chọn thư mục**. App báo đã xếp vào bộ nào. Đề đã có thì chọn **Ghi đè đề cũ** hoặc **Giữ đề cũ**.
5. **Bắt đầu:** bấm **Làm bài**, chọn **Exam Mode** (như thi thật) hoặc **Practice Mode** (tạm dừng, xem đáp án, tua audio).
6. **Listening:** đeo tai nghe, bấm nút Play. Gõ đáp án ngay trong bảng.
7. **Highlight và Note:** bôi đen chữ, chọn màu hoặc **Note**. Bấm vào chữ đã bôi để sửa hoặc xoá.
8. **Điều hướng:** thanh số câu ở dưới; biểu tượng dấu trang để đánh dấu câu cần xem lại.
9. **Display:** đổi màu nền và cỡ chữ.
10. **Thoát giữa chừng:** bài tự lưu. Mở lại, bấm **Làm tiếp** rồi **Resume**.
11. **Nộp bài:** bấm **Submit → Submit & Grade**, xem band, đáp án, giải thích.

## Lỗi người xem hay gặp

| Hiện tượng | Cách xử lý |
|---|---|
| "Thiếu audio" | Đang thêm file `.json` lẻ. Dùng file `.ielts` hoặc `.zip` có kèm MP3. |
| Đề nằm ở **Đề lẻ** | Gói đề thiếu `catalog.csv`. Thêm lại bằng gói có file này, chọn **Ghi đè đề cũ**. |
| Mất hết đề | Bản web: đã xoá dữ liệu trình duyệt, đổi trình duyệt, hoặc dùng cửa sổ ẩn danh. |
| `start.bat` báo chưa có Node.js | Cài Node.js bản LTS, mở lại file. |
| Báo cổng 5173 đang bận | Đóng cửa sổ terminal cũ. |
| Đề mẫu Listening đọc bằng giọng máy | Đúng thiết kế. Đề thật dùng MP3 trong file. Nếu không nghe gì, cài thêm giọng tiếng Anh cho máy. |
