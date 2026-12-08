import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  Play,
  RefreshCw,
  SkipForward,
  X,
} from 'lucide-react';
import { groupTests } from '../../core/classify';
import type { ImportScanResult, OpenIeltsTest } from '../../types/exam';
import type { ImportProgress } from '../../core/zipImporter';

interface ImportModalProps {
  open: boolean;
  progress: ImportProgress | null;
  scanResult: ImportScanResult | null;
  completedTests: OpenIeltsTest[] | null;
  skippedCount: number;
  onResolveDuplicates: (strategy: 'skip' | 'overwrite') => void;
  onStartImportedTest: (test: OpenIeltsTest) => void;
  onClose: () => void;
}

export function ImportModal({
  open,
  progress,
  scanResult,
  completedTests,
  skippedCount,
  onResolveDuplicates,
  onStartImportedTest,
  onClose,
}: ImportModalProps) {
  if (!open) return null;

  const isBusy = progress !== null;
  const needsDuplicateDecision =
    !isBusy && scanResult !== null && completedTests === null && scanResult.duplicates.length > 0;
  const isErrorOnly =
    !isBusy &&
    scanResult !== null &&
    completedTests === null &&
    scanResult.newItems.length === 0 &&
    scanResult.duplicates.length === 0;
  const isDone = !isBusy && completedTests !== null;

  const pct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.current / progress.total) * 100))
      : 35;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101923]/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Exam Import Status"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#DBE2EA] bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#EDF1F5] pb-3.5">
          <div>
            <h3 className="text-lg font-semibold text-[#1A2433]">
              {isBusy && 'Đang thêm đề'}
              {needsDuplicateDecision && 'Đề này đã có'}
              {isErrorOnly && 'Không thêm được file'}
              {isDone && 'Đã thêm đề'}
            </h3>
            <p className="mt-0.5 text-xs text-[#526173]">
              Xử lý ngay trên máy của bạn
            </p>
          </div>

          {!isBusy && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-[#526173] transition hover:bg-[#F3F5F8] hover:text-[#1A2433] cursor-pointer"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Progress State */}
        {isBusy && progress && (
          <div className="py-6">
            <div className="flex items-center gap-2.5 text-sm font-medium text-[#1A2433]">
              <Loader2 className="h-4 w-4 animate-spin text-[#1A4E8A]" />
              <span className="truncate">{progress.label}</span>
            </div>
            <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-[#EDF1F5]">
              <div
                className="h-full rounded-full bg-[#1A4E8A] transition-all duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>
            {progress.total > 0 && (
              <p className="mt-2 text-right tabular-nums text-xs text-[#526173]">
                {progress.current} / {progress.total}
              </p>
            )}
          </div>
        )}

        {/* Duplicate Conflict Prompt */}
        {needsDuplicateDecision && scanResult && (
          <div className="mt-4 space-y-4">
            <div className="rounded-lg border border-[#DBE2EA] bg-[#F8FAFC] p-3.5 text-sm text-[#1A2433]">
              Có <strong>{scanResult.newItems.length}</strong> đề mới và{' '}
              <strong>{scanResult.duplicates.length}</strong> đề đã có trong thư viện.
            </div>

            <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
              {scanResult.duplicates.map((dup) => (
                <div
                  key={dup.incoming.test.id + dup.incoming.sourceFileName}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#EDF1F5] bg-[#FAFBFD] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[#1A2433]">
                      {dup.incoming.test.title}
                    </p>
                    <p className="truncate text-[#526173]">
                      Trùng với: &ldquo;{dup.existingTest.title}&rdquo;
                    </p>
                  </div>
                  <span className="shrink-0 rounded bg-[#EDF4FC] px-2 py-0.5 text-[11px] font-medium text-[#1A4E8A]">
                    {dup.matchReason === 'same_id' ? 'Trùng mã đề' : 'Trùng nội dung'}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-[#EDF1F5] pt-4">
              <button
                type="button"
                onClick={() => onResolveDuplicates('skip')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C2CDD9] bg-white px-3.5 py-2 text-sm font-medium text-[#1A2433] transition hover:bg-[#F8FAFC] cursor-pointer"
              >
                <SkipForward className="h-4 w-4" />
                Giữ đề cũ
              </button>
              <button
                type="button"
                onClick={() => onResolveDuplicates('overwrite')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A4E8A] px-3.5 py-2 text-sm font-medium text-white transition hover:bg-[#133C6D] cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                Ghi đè đề cũ
              </button>
            </div>
          </div>
        )}

        {/* Done Summary */}
        {isDone && completedTests && (
          <div className="mt-4 space-y-4">
            <div className="flex items-start gap-3 rounded-lg border border-[#BFE2CE] bg-[#EAF6EF] p-3.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#1C6B43]" />
              <div className="text-sm text-[#1A2433]">
                <p className="font-semibold">
                  Đã thêm {completedTests.length} đề
                  {skippedCount > 0 ? ` · bỏ qua ${skippedCount} đề đã có` : ''}
                </p>
                <p className="mt-0.5 text-xs text-[#526173]">
                  Đề đã lưu trong thư viện, làm được ngay.
                </p>
              </div>
            </div>

            {completedTests.length > 0 && (
              <ul aria-label="Đề đã xếp vào" className="max-h-40 divide-y divide-[#EDF1F5] overflow-y-auto rounded-lg border border-[#EDF1F5] text-sm">
                {groupTests(completedTests).map((group) => (
                  <li key={group.key} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="truncate font-medium text-[#1A2433]">{group.name}</span>
                    <span className="shrink-0 text-xs tabular-nums text-[#526173]">{group.items.length} đề</span>
                  </li>
                ))}
              </ul>
            )}

            {scanResult && scanResult.skippedUnsupportedSkills > 0 && (
              <div className="flex items-start gap-2 rounded-lg border border-[#DBE2EA] bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#526173]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1A4E8A]" />
                <span>
                  Bỏ qua <strong>{scanResult.skippedUnsupportedSkills}</strong> đề Writing/Speaking: app chỉ có Listening và Reading.
                </span>
              </div>
            )}

            {scanResult && scanResult.errors.length > 0 && (
              <div className="rounded-lg border border-[#F0C8C4] bg-[#FDF1F0] p-3">
                <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#B9382C]">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {scanResult.errors.length} file không thêm được
                </p>
                <ul className="max-h-28 space-y-1 overflow-y-auto text-xs text-[#6B2A24]">
                  {scanResult.errors.map((err, i) => (
                    <li key={i}>
                      <strong>{err.fileName}:</strong> {err.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 border-t border-[#EDF1F5] pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#C2CDD9] bg-white px-4 py-2 text-sm font-medium text-[#1A2433] transition hover:bg-[#F8FAFC] cursor-pointer"
              >
                Về thư viện
              </button>
              {completedTests.length === 1 && (
                <button
                  type="button"
                  onClick={() => onStartImportedTest(completedTests[0])}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A4E8A] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#133C6D] cursor-pointer"
                >
                  <Play className="h-4 w-4" />
                  Làm bài ngay
                </button>
              )}
            </div>
          </div>
        )}

        {/* Error-Only View */}
        {isErrorOnly && scanResult && (
          <div className="mt-4 space-y-4">
            <div className="rounded-lg border border-[#F0C8C4] bg-[#FDF1F0] p-3.5">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-[#B9382C]">
                <AlertTriangle className="h-4 w-4" />
                Không có đề Listening hoặc Reading nào thêm được
              </p>
              <ul className="mt-2 max-h-48 space-y-1.5 overflow-y-auto text-xs text-[#6B2A24]">
                {scanResult.errors.length > 0 ? (
                  scanResult.errors.map((err, i) => (
                    <li key={i}>
                      <strong>{err.fileName}:</strong> {err.reason}
                    </li>
                  ))
                ) : (
                  <li>
                    Gói này không có file đề Reading/Listening nào đọc được.
                  </li>
                )}
              </ul>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-[#1A4E8A] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#133C6D] cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
