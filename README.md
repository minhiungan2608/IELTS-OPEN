# Open IELTS Runner (Listening & Reading)

A clean-room, open-source, **100% local-first / offline-capable** web simulator modeled on the official **Computer-Delivered IELTS (CD-IELTS)** exam room for **Academic Reading** and **Listening**.

Drop your own `.json`, `.zip`, `.ielts`, or unzipped exam folders directly into the browser — everything is parsed, stored in local IndexedDB, played offline, and auto-graded on your own device with zero backend servers.

## Cài và chạy

Vào mục **Releases**, tải bộ cài rồi mở:

| Máy | File | Lần mở đầu |
|---|---|---|
| Windows | `Open-IELTS-Setup-<phiên bản>.exe` | Bấm **More info → Run anyway** |
| Mac chip Apple (M1 trở lên) | `Open-IELTS-<phiên bản>-arm64.dmg` | **System Settings → Privacy & Security → Open Anyway** |
| Mac chip Intel | `Open-IELTS-<phiên bản>-x64.dmg` | Như trên |

Cảnh báo hiện ra vì bộ cài chưa được ký bằng chứng chỉ trả phí. Mở app, kéo file zip hoặc cả thư mục đề vào cửa sổ là xong. Chi tiết và kịch bản video: [HUONG_DAN.md](HUONG_DAN.md).

Cách chạy từ mã nguồn:

1. Cài [Node.js](https://nodejs.org) bản LTS (20 trở lên).
2. Trên trang GitHub của dự án, bấm **Code → Download ZIP**, rồi giải nén.
3. Mở file chạy trong thư mục vừa giải nén:
   - **Windows:** bấm đúp `start.bat`.
   - **macOS:** bấm đúp `start.command`. Nếu bị chặn, vào **System Settings → Privacy & Security → Open Anyway**.
   - **Linux / terminal:** chạy `npm install`, sau đó `npm start`.
4. Trình duyệt mở `http://localhost:5173`. Kéo thả file đề vào trang để luyện. Giữ cửa sổ terminal mở trong lúc làm bài.

Lần chạy đầu cần mạng để tải thư viện. Các lần sau chạy offline.

Đề, bài làm dở và kết quả nằm trong trình duyệt của bạn, gắn với địa chỉ `localhost:5173`. Đổi trình duyệt hoặc xoá dữ liệu trang web sẽ không còn thấy chúng. Nếu báo cổng 5173 đang bận, hãy đóng cửa sổ terminal cũ.

## Key Features

- **Authentic CD-IELTS Workspace (Listening & Reading):**
  - **Reading:** Resizable split-screen layout (`68ch` max reading column on the left, flowing un-boxed CD-IELTS question sheet on the right) with 3-color text highlighter + inline study notes.
  - **Listening:** Integrated top audio ribbon with offline IndexedDB `Blob` playback, `0.75x–1.5x` speed control, locked Exam Track mode (or `±5s` seeking + split-screen highlightable Transcript in Practice Mode).
  - **Bottom Inspera Navigator:** Part tabs (`Part 1`, `Part 2`, ...), flat numbered question tiles (unanswered / answered / active / flagged), and `Prev` / `Next` stepping buttons.
- **4 Eye-Comfort Themes & Typography Controls:**
  - Switch instantly via the **Display** menu on the top bar: **Light**, **Soft Sepia**, **Slate Dark**, and **High-Contrast Yellow-on-Black**.
  - 3 comfortable text sizes (**Normal**, **Large**, **Extra Large**) plus a **Clean Sans / Book Serif** reading font toggle (preferences saved locally).
- **Flexible Local Import (`JSZip` + `Dexie` IndexedDB):**
  - Import standalone Reading `.json` files, bundled Listening `.ielts` / `.zip` packages (containing JSON + `media/*.mp3` audio), unzipped folders (`Upload Folder`), or multi-test bulk `.zip` packs.
  - Smart duplicate detection (`Skip` or `Overwrite`) and XSS sanitization via `DOMPurify`.
- **Automatic Grading & Review:**
  - Instant official 40-question IELTS Band Score calculation (with proportional partial-test scaling) and full Passage / Transcript / Highlight review.
- **2 Built-in Original Demos:**
  - Try the complete experience immediately with an original 12-question **Academic Reading Demo** and a 2-part **Listening Demo** (read aloud by your browser's installed English voice, with transcripts).

## Exam Package Format (`.ielts` / `.zip` / `.json`)

### Reading (Standalone `.json` or `.zip` if diagrams exist)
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

### Listening (`.ielts` / `.zip` archive or folder with audio)
```text
my-listening-test.ielts (standard ZIP archive)
├── test.json          # Listening JSON referencing "audioPath": "media/part1.mp3"
└── media/
    ├── part1.mp3
    └── part2.mp3
```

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

## Local Development

```bash
npm install
npm run dev      # Start local dev server (http://localhost:5173)
npm test         # Run Vitest unit test suite
npm run app      # Open the desktop app from source
npm run dist     # Build installers into installers/
npm run build    # Type-check & build static bundle (base: './')
```

## License

MIT — Bring your own study materials. No copyrighted test content is included in this repository. Only use and share exam material you have the right to use.

This is an independent project, not affiliated with or endorsed by the owners of the IELTS test.
