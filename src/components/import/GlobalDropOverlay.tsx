import { FolderUp, Upload } from 'lucide-react';

interface GlobalDropOverlayProps {
  visible: boolean;
}

export function GlobalDropOverlay({ visible }: GlobalDropOverlayProps) {
  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101923]/70 backdrop-blur-[2px] p-6"
      role="dialog"
      aria-label="Drop exam files to import"
    >
      <div className="w-full max-w-lg rounded-xl border-2 border-dashed border-[#5FA0EB] bg-white px-8 py-10 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#EDF4FC] text-[#1A4E8A]">
          <Upload className="h-7 w-7" />
        </div>
        <h2 className="text-xl font-semibold text-[#1A2433]">
          Thả file đề vào đây
        </h2>
        <p className="mt-2 text-sm text-[#526173]">
          Nhận <strong>.zip</strong>, <strong>.ielts</strong>, <strong>.json</strong> hoặc cả thư
          mục. App đọc ngay trên máy của bạn.
        </p>
        <div className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#F3F5F8] px-3 py-1.5 text-xs font-medium text-[#526173]">
          <FolderUp className="h-3.5 w-3.5 text-[#1A4E8A]" />
          File không được gửi đi đâu
        </div>
      </div>
    </div>
  );
}
