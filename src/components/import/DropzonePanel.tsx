import { useRef } from 'react';
import { BookOpen, FolderUp, Headphones, Upload } from 'lucide-react';
import type { IeltsSkill } from '../../types/exam';

interface DropzonePanelProps {
  onFilesSelected: (files: File[]) => void;
  disabled?: boolean;
  compact?: boolean;
  onTryDemo: (skill: IeltsSkill) => void;
}

export function DropzonePanel({ onFilesSelected, disabled, compact, onTryDemo }: DropzonePanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div
      className={`rounded-2xl border-2 border-dashed border-[#9FB4CC] bg-white px-6 ${
        compact ? 'flex flex-wrap items-center justify-between gap-3 py-3' : 'py-9 text-center'
      }`}
    >
      {compact ? (
        <p className="text-sm text-[#526173]">
          <strong className="text-[#1A2433]">Thêm đề:</strong> kéo file zip hoặc cả thư mục vào cửa sổ này.
        </p>
      ) : (
        <>
          <h1 className="text-2xl font-semibold tracking-tight text-[#1A2433]">
            Kéo file đề vào đây để luyện
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#526173]">
            Nhận file <strong>.zip</strong>, <strong>.ielts</strong>, <strong>.json</strong> hoặc cả
            thư mục đã giải nén. App tự xếp đề vào đúng bộ.
          </p>
        </>
      )}

      <div className={`flex flex-wrap items-center justify-center gap-2.5 ${compact ? '' : 'mt-5'}`}>
        <button
          type="button"
          disabled={disabled}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#1A4E8A] px-6 text-[15px] font-semibold text-white transition hover:bg-[#133C6D] disabled:opacity-50 cursor-pointer"
        >
          <Upload className="h-4 w-4" />
          Chọn file zip
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => folderInputRef.current?.click()}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#C2CDD9] bg-white px-4 text-sm font-medium text-[#1A2433] transition hover:bg-[#F8FAFC] disabled:opacity-50 cursor-pointer"
        >
          <FolderUp className="h-4 w-4 text-[#526173]" />
          Chọn thư mục
        </button>
      </div>

      {!compact && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-[#526173]">
          <span>Chưa có đề? Thử đề mẫu:</span>
          {(
            [
              { skill: 'reading', label: 'Reading', Icon: BookOpen },
              { skill: 'listening', label: 'Listening', Icon: Headphones },
            ] as const
          ).map(({ skill, label, Icon }) => (
            <button
              key={skill}
              type="button"
              onClick={() => onTryDemo(skill)}
              className="inline-flex items-center gap-1.5 font-semibold text-[#1A4E8A] underline-offset-4 hover:underline cursor-pointer"
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".zip,.ielts,.json"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length > 0) onFilesSelected(files);
          e.target.value = '';
        }}
      />

      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length > 0) onFilesSelected(files);
          e.target.value = '';
        }}
      />
    </div>
  );
}
