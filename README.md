<div align="center">

# Open IELTS

**Phòng luyện IELTS Listening và Reading giống thi trên máy, chạy ngay trên máy bạn, không cần mạng.**

[![Phiên bản](https://img.shields.io/github/v/release/minhiungan2608/IELTS-OPEN?label=phi%C3%AAn%20b%E1%BA%A3n&color=1A4E8A)](https://github.com/minhiungan2608/IELTS-OPEN/releases/latest)
[![Lượt tải](https://img.shields.io/github/downloads/minhiungan2608/IELTS-OPEN/total?label=l%C6%B0%E1%BB%A3t%20t%E1%BA%A3i&color=1C6B43)](https://github.com/minhiungan2608/IELTS-OPEN/releases)
[![CI](https://github.com/minhiungan2608/IELTS-OPEN/actions/workflows/ci.yml/badge.svg)](https://github.com/minhiungan2608/IELTS-OPEN/actions/workflows/ci.yml)
[![Windows app](https://github.com/minhiungan2608/IELTS-OPEN/actions/workflows/windows-app.yml/badge.svg)](https://github.com/minhiungan2608/IELTS-OPEN/actions/workflows/windows-app.yml)
![Nền tảng](https://img.shields.io/badge/Windows%20%7C%20macOS-offline-555)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[Tải về](#tải-về) · [Cách dùng](#cách-dùng) · [Bản web](https://minhiungan2608.github.io/IELTS-OPEN/) · [Có gì mới](CHANGELOG.md) · [Báo lỗi](https://github.com/minhiungan2608/IELTS-OPEN/issues)

<img src="docs/reading.png" alt="Phòng thi Reading: bài đọc bên trái, câu hỏi bên phải" width="860">

</div>

## Tải về

Bản mới nhất: **1.0.1**. Chọn đúng một file theo máy của bạn:

| Máy của bạn | Bấm để tải | Dung lượng |
|---|---|---|
| **Windows** 10 / 11 (64-bit) | [Open-IELTS-Setup-1.0.1.exe](https://github.com/minhiungan2608/IELTS-OPEN/releases/download/v1.0.1/Open-IELTS-Setup-1.0.1.exe) | ~122 MB |
| **Mac chip Apple** (M1 trở lên) | [Open-IELTS-1.0.1-arm64.dmg](https://github.com/minhiungan2608/IELTS-OPEN/releases/download/v1.0.1/Open-IELTS-1.0.1-arm64.dmg) | ~120 MB |
| **Mac chip Intel** | [Open-IELTS-1.0.1-x64.dmg](https://github.com/minhiungan2608/IELTS-OPEN/releases/download/v1.0.1/Open-IELTS-1.0.1-x64.dmg) | ~127 MB |
| Không muốn cài | [Open-IELTS.html](https://github.com/minhiungan2608/IELTS-OPEN/releases/download/v1.0.1/Open-IELTS.html) (tải rồi bấm đúp) hoặc [bản web](https://minhiungan2608.github.io/IELTS-OPEN/) | < 1 MB |

Không biết Mac chip gì: bấm  **→ About This Mac**. Dòng **Chip: Apple …** là chip Apple, dòng **Processor: Intel …** là Intel.

### Cài đặt

Bộ cài chưa được ký bằng chứng chỉ trả phí nên máy sẽ cảnh báo ở **lần mở đầu tiên**.

**Windows**
1. Bấm đúp file `.exe`.
2. Hiện "Windows protected your PC" thì bấm **More info → Run anyway**.
3. App tự cài và mở. Lần sau mở từ biểu tượng **Open IELTS**.

**macOS**
1. Mở file `.dmg`, kéo **Open IELTS** vào **Applications**.
2. Mở app. Nếu bị chặn, bấm **Done**.
3. Vào **System Settings → Privacy & Security**, kéo xuống, bấm **Open Anyway**.

## Cách dùng

1. **Thêm đề:** kéo file `.zip` hoặc cả thư mục đã giải nén vào cửa sổ app. Cũng có thể bấm **Chọn file zip** / **Chọn thư mục**.
2. **Chọn đề:** app tự xếp vào **Cambridge**, **Vol**, **Recent** (theo tháng) và **Khác**.
3. **Chọn chế độ:** **Exam Mode** giống thi thật; **Practice Mode** cho tạm dừng, tua audio, xem đáp án.
4. **Làm bài:** bôi đen chữ để highlight hoặc ghi chú; vào **Display** để đổi màu nền và cỡ chữ.
5. **Nộp bài:** bấm **Submit** để xem điểm, band ước tính, đáp án và giải thích.

Thoát giữa chừng bài vẫn được lưu; mở lại bấm **Làm tiếp**. App không kèm sẵn đề thi, chỉ có 2 đề mẫu tự soạn để thử.

<img src="docs/library.png" alt="Thư viện đề của app" width="860">

## Câu hỏi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| Đề báo **Thiếu audio** | Thêm file `.zip` / `.ielts` / thư mục có kèm MP3, không thêm riêng file `.json`. |
| **Gói đề thiếu ảnh này** | Gói đề không kèm file ảnh. Xin lại gói đầy đủ. |
| Vừa lên bản mới, bảng vẫn hiện sai | Thêm lại gói đề, chọn **Ghi đè đề cũ**. |
| Đề nằm hết ở **Đề lẻ** | Gói đề thiếu `catalog.csv`. |
| Đề và bài làm lưu ở đâu | Trên máy bạn. Không gửi đi đâu cả. |

Gặp lỗi khác: mở [Issues](https://github.com/minhiungan2608/IELTS-OPEN/issues), ghi rõ hệ điều hành, phiên bản và kèm ảnh chụp màn hình.

---

# Dành cho người soạn đề và lập trình viên

## Thư viện tự xếp đề

App xếp đề vào **Cambridge**, **Vol**, **Recent** (theo tháng) và **Khác**. Thông tin lấy theo thứ tự:

1. File `.csv` hoặc `catalog.json` đi kèm gói đề, mỗi dòng một đề:
   ```csv
   original_id,book_title,test_number,part_number,exam_date,clean_title
   my-test-01,Cambridge IELTS 18,2,1,,Holiday booking
   my-test-02,,,,2026-07-11,Museum tour
   ```
   `original_id` (hoặc `id`) phải trùng `id` trong file đề.
2. Các trường cùng tên ngay trong file đề.
3. Tên đề và tên thư mục: `Cambridge 18`, `Cam 18`, `Vol 7`, `Test 2`, `11-07-2026` (ngày-tháng-năm), `April 2026`.

Đề không có ngày thì app không tự đặt ngày. Zip chứa nhiều `.ielts`/`.zip` con được mở thêm một lớp.

## Định dạng file đề

### Reading (`.json`, hoặc `.zip` nếu có hình)
```json
{
  "id": "my-reading-test-01",
  "skill": "reading",
  "title": "Sample Academic Reading Test",
  "durationMinutes": 60,
  "sections": [
    {
      "sectionNumber": 1,
      "title": "Passage 1",
      "instructions": "Questions 1–13",
      "passageHtml": "<p>Full reading passage HTML...</p>",
      "questions": [
        { "number": 1, "kind": "tfng", "prompt": "Statement to evaluate." },
        { "number": 2, "kind": "fill_blank", "prompt": "Complete this ___ word." }
      ]
    }
  ],
  "answers": {
    "1": "TRUE",
    "2": "missing"
  }
}
```

### Listening (`.ielts` / `.zip` hoặc thư mục có audio)
```text
my-listening-test.ielts (standard ZIP archive)
├── test.json          # Listening JSON referencing "audioPath": "media/part1.mp3"
└── media/
    ├── part1.mp3
    └── part2.mp3
```

## Chạy từ mã nguồn

Cần [Node.js](https://nodejs.org) 20 trở lên.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # Vitest
npm run app      # mở app desktop từ mã nguồn
npm run dist     # build bộ cài vào installers/
```

Công nghệ: React 19, TypeScript, Vite, Tailwind CSS, Dexie (IndexedDB), JSZip, DOMPurify, Electron.

## License

[MIT](LICENSE). Không có nội dung đề thi bản quyền trong repo này. Chỉ dùng và chia sẻ đề bạn có quyền sử dụng.

Dự án độc lập, không liên kết và không được bảo chứng bởi chủ sở hữu kỳ thi IELTS.
