import { useEffect, useState } from 'react';
import { Database, HardDrive, Trash2, X } from 'lucide-react';
import { getStorageUsageSummary, type StorageUsageSummary } from '../../core/db';

interface StorageModalProps {
  open: boolean;
  onClose: () => void;
  onClearAll: () => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function StorageModal({ open, onClose, onClearAll }: StorageModalProps) {
  const [summary, setSummary] = useState<StorageUsageSummary | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmClear(false);
      return;
    }
    getStorageUsageSummary().then(setSummary);
  }, [open]);

  if (!open) return null;

  const handleClear = async () => {
    setClearing(true);
    try {
      await onClearAll();
      const updated = await getStorageUsageSummary();
      setSummary(updated);
      setConfirmClear(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101923]/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Local Storage Settings"
    >
      <div className="w-full max-w-md rounded-xl border border-[#DBE2EA] bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-[#EDF1F5] pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EDF4FC] text-[#1A4E8A]">
              <HardDrive className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#1A2433]">Local Browser Storage</h3>
              <p className="text-xs text-[#526173]">IndexedDB · 100% private on this device</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#526173] transition hover:bg-[#F3F5F8] cursor-pointer"
            aria-label="Close storage dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {summary && (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-lg border border-[#EDF1F5] bg-[#F8FAFC] p-3 text-center">
                <p className="tabular-nums text-xl font-semibold text-[#1A2433]">
                  {summary.testCount}
                </p>
                <p className="mt-0.5 text-xs text-[#526173]">Exams</p>
              </div>
              <div className="rounded-lg border border-[#EDF1F5] bg-[#F8FAFC] p-3 text-center">
                <p className="tabular-nums text-xl font-semibold text-[#1A2433]">
                  {summary.mediaCount}
                </p>
                <p className="mt-0.5 text-xs text-[#526173]">Audio / Media</p>
              </div>
              <div className="rounded-lg border border-[#EDF1F5] bg-[#F8FAFC] p-3 text-center">
                <p className="tabular-nums text-xl font-semibold text-[#1A2433]">
                  {summary.attemptCount}
                </p>
                <p className="mt-0.5 text-xs text-[#526173]">Attempts</p>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-[#EDF1F5] bg-[#FAFBFD] px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-1.5 text-[#526173]">
                <Database className="h-3.5 w-3.5 text-[#1A4E8A]" />
                Stored media blobs
              </span>
              <span className="tabular-nums font-semibold text-[#1A2433]">
                {formatBytes(summary.mediaBytes)}
              </span>
            </div>

            {summary.browserUsageBytes !== null && summary.browserQuotaBytes !== null && (
              <div className="flex items-center justify-between rounded-lg border border-[#EDF1F5] bg-[#FAFBFD] px-3.5 py-2.5 text-xs">
                <span className="text-[#526173]">Browser quota usage</span>
                <span className="tabular-nums font-medium text-[#1A2433]">
                  {formatBytes(summary.browserUsageBytes)} / {formatBytes(summary.browserQuotaBytes)}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="mt-5 border-t border-[#EDF1F5] pt-4">
          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#EBC0BC] bg-[#FDF1F0] px-4 py-2 text-sm font-medium text-[#B9382C] transition hover:bg-[#FCE4E2] cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
              Reset Local Library &amp; Clear Data
            </button>
          ) : (
            <div className="rounded-lg border border-[#EBC0BC] bg-[#FDF1F0] p-3.5">
              <p className="text-xs leading-relaxed text-[#6B2A24]">
                Delete all imported exams, audio blobs, and attempt history from this browser? Built-in Reading &amp; Listening demos will be restored cleanly.
              </p>
              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={clearing}
                  onClick={() => setConfirmClear(false)}
                  className="rounded-md border border-[#C2CDD9] bg-white px-3 py-1.5 text-xs font-medium text-[#1A2433] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={clearing}
                  onClick={handleClear}
                  className="rounded-md bg-[#B9382C] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#9E2E23] cursor-pointer"
                >
                  {clearing ? 'Clearing...' : 'Confirm Reset'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
