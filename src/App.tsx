import { useCallback, useEffect, useState } from 'react';
import type {
  ExamAttempt,
  IeltsSkill,
  ImportScanResult,
  OpenIeltsTest,
} from './types/exam';
import { clearAllLocalData, db, deleteTestCascade } from './core/db';
import {
  commitImportScan,
  type ImportProgress,
  scanImportedFiles,
} from './core/zipImporter';
import {
  DEMO_LISTENING_ID,
  DEMO_READING_ID,
  ensureDemoTestsSeeded,
} from './data/demoTests';
import { useGlobalDropzone } from './hooks/useGlobalDropzone';
import { LibraryDashboard } from './components/dashboard/LibraryDashboard';
import { StorageModal } from './components/dashboard/StorageModal';
import { GlobalDropOverlay } from './components/import/GlobalDropOverlay';
import { ImportModal } from './components/import/ImportModal';
import { ExamRunner } from './components/exam/ExamRunner';
import { ReviewView } from './components/review/ReviewView';

type ActiveRoute =
  | { view: 'library' }
  | { view: 'exam'; test: OpenIeltsTest }
  | { view: 'review'; test: OpenIeltsTest; attempt: ExamAttempt };

export default function App() {
  const [ready, setReady] = useState(false);
  const [tests, setTests] = useState<OpenIeltsTest[]>([]);
  const [attempts, setAttempts] = useState<ExamAttempt[]>([]);
  const [audioReadyIds, setAudioReadyIds] = useState<Set<string>>(new Set());
  const [route, setRoute] = useState<ActiveRoute>({ view: 'library' });

  // Import Modal State
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null);
  const [pendingScan, setPendingScan] = useState<ImportScanResult | null>(null);
  const [completedTests, setCompletedTests] = useState<OpenIeltsTest[] | null>(null);
  const [skippedCount, setSkippedCount] = useState(0);

  // Storage Modal State
  const [storageOpen, setStorageOpen] = useState(false);

  const refreshLibrary = useCallback(async () => {
    const [allTests, allAttempts, allMedia] = await Promise.all([
      db.tests.toArray(),
      db.attempts.toArray(),
      db.mediaBlobs.toArray(),
    ]);
    const listeningAudioSet = new Set<string>();
    for (const m of allMedia) {
      if (m.mediaType === 'audio') {
        listeningAudioSet.add(m.testId);
      }
    }
    setTests(allTests);
    setAttempts(allAttempts);
    setAudioReadyIds(listeningAudioSet);
  }, []);

  useEffect(() => {
    ensureDemoTestsSeeded()
      .then(refreshLibrary)
      .finally(() => setReady(true));
  }, [refreshLibrary]);

  const handleFilesSelected = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      setImportModalOpen(true);
      setCompletedTests(null);
      setPendingScan(null);
      setSkippedCount(0);
      setImportProgress({
        phase: 'scanning',
        current: 0,
        total: files.length,
        label: 'Scanning files...',
      });

      try {
        const scan = await scanImportedFiles(files, {
          onProgress: (p) => setImportProgress(p),
        });
        setPendingScan(scan);

        if (scan.duplicates.length > 0) {
          setImportProgress(null);
          return;
        }

        if (scan.newItems.length === 0) {
          setImportProgress(null);
          return;
        }

        const result = await commitImportScan(scan, 'skip', {
          onProgress: (p) => setImportProgress(p),
        });
        await refreshLibrary();
        setImportProgress(null);
        setCompletedTests(result.savedTests);
        setSkippedCount(result.skippedCount);
      } catch (err) {
        setImportProgress(null);
        setPendingScan({
          newItems: [],
          duplicates: [],
          skippedUnsupportedSkills: 0,
          errors: [
            {
              fileName: files[0]?.name ?? 'Import',
              reason: err instanceof Error ? err.message : 'Unexpected import failure.',
            },
          ],
        });
      }
    },
    [refreshLibrary],
  );

  const handleResolveDuplicates = useCallback(
    async (strategy: 'skip' | 'overwrite') => {
      if (!pendingScan) return;
      setImportProgress({
        phase: 'saving',
        current: 0,
        total: pendingScan.newItems.length + pendingScan.duplicates.length,
        label: 'Saving exams to local browser storage...',
      });
      try {
        const result = await commitImportScan(pendingScan, strategy, {
          onProgress: (p) => setImportProgress(p),
        });
        await refreshLibrary();
        setCompletedTests(result.savedTests);
        setSkippedCount(result.skippedCount);
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Unexpected import failure.';
        setPendingScan({ ...pendingScan, duplicates: [], errors: [{ fileName: 'Import', reason }] });
      } finally {
        setImportProgress(null);
      }
    },
    [pendingScan, refreshLibrary],
  );

  // Drop a zip, files or a whole folder anywhere on the library page.
  const { isDragging } = useGlobalDropzone(handleFilesSelected, route.view === 'library');

  const handleDeleteTest = useCallback(
    async (testId: string) => {
      await deleteTestCascade(testId);
      await refreshLibrary();
    },
    [refreshLibrary],
  );

  const handleClearAll = useCallback(async () => {
    await clearAllLocalData();
    await ensureDemoTestsSeeded();
    await refreshLibrary();
  }, [refreshLibrary]);

  const handleTryDemo = useCallback(
    (skill: IeltsSkill) => {
      const targetId = skill === 'reading' ? DEMO_READING_ID : DEMO_LISTENING_ID;
      const demo = tests.find((t) => t.id === targetId) ?? tests.find((t) => t.skill === skill);
      if (demo) {
        setRoute({ view: 'exam', test: demo });
      }
    },
    [tests],
  );

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F3F5F8] text-sm text-[#526173]">
        Initializing local exam workspace...
      </div>
    );
  }

  return (
    <>
      {route.view === 'library' && (
        <LibraryDashboard
          tests={tests}
          attempts={attempts}
          audioReadyIds={audioReadyIds}
          onFilesSelected={handleFilesSelected}
          onStartTest={(test) => setRoute({ view: 'exam', test })}
          onReviewAttempt={(test, attempt) =>
            setRoute({ view: 'review', test, attempt })
          }
          onDeleteTest={handleDeleteTest}
          onOpenStorage={() => setStorageOpen(true)}
          onTryDemo={handleTryDemo}
        />
      )}

      {route.view === 'exam' && (
        <ExamRunner
          test={route.test}
          onExit={() => {
            refreshLibrary();
            setRoute({ view: 'library' });
          }}
          onSubmitted={(attempt) => {
            refreshLibrary();
            setRoute({ view: 'review', test: route.test, attempt });
          }}
        />
      )}

      {route.view === 'review' && (
        <ReviewView
          test={route.test}
          attempt={route.attempt}
          onBackToLibrary={() => {
            refreshLibrary();
            setRoute({ view: 'library' });
          }}
          onRetake={() => setRoute({ view: 'exam', test: route.test })}
        />
      )}

      <GlobalDropOverlay visible={isDragging} />

      <ImportModal
        open={importModalOpen}
        progress={importProgress}
        scanResult={pendingScan}
        completedTests={completedTests}
        skippedCount={skippedCount}
        onResolveDuplicates={handleResolveDuplicates}
        onStartImportedTest={(test) => {
          setImportModalOpen(false);
          setRoute({ view: 'exam', test });
        }}
        onClose={() => setImportModalOpen(false)}
      />

      <StorageModal
        open={storageOpen}
        onClose={() => setStorageOpen(false)}
        onClearAll={handleClearAll}
      />
    </>
  );
}
