import { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileCheck2,
  HardDrive,
  Headphones,
  Play,
  Search,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ExamAttempt, IeltsSkill, OpenIeltsTest } from '../../types/exam';
import { formatExamDate, groupTests, type LibraryInfo, type Shelf } from '../../core/classify';
import { countQuestions } from '../../core/grading';
import { DropzonePanel } from '../import/DropzonePanel';

const SHELVES: Array<{ id: 'all' | Shelf; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'cambridge', label: 'Cambridge' },
  { id: 'volume', label: 'Vol' },
  { id: 'recent', label: 'Recent' },
  { id: 'other', label: 'Khác' },
];

interface LibraryDashboardProps {
  tests: OpenIeltsTest[];
  attempts: ExamAttempt[];
  audioReadyIds: Set<string>;
  onFilesSelected: (files: File[]) => void;
  onStartTest: (test: OpenIeltsTest) => void;
  onReviewAttempt: (test: OpenIeltsTest, attempt: ExamAttempt) => void;
  onDeleteTest: (testId: string) => void;
  onOpenStorage: () => void;
  onTryDemo: (skill: IeltsSkill) => void;
}

export function LibraryDashboard({
  tests,
  attempts,
  audioReadyIds,
  onFilesSelected,
  onStartTest,
  onReviewAttempt,
  onDeleteTest,
  onOpenStorage,
  onTryDemo,
}: LibraryDashboardProps) {
  const [skillFilter, setSkillFilter] = useState<'all' | IeltsSkill>('all');
  const [search, setSearch] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [shelf, setShelf] = useState<'all' | Shelf>('all');
  const [toggled, setToggled] = useState<Set<string>>(new Set());

  const inProgress = useMemo(
    () => new Set(attempts.filter((a) => a.status === 'in_progress').map((a) => a.testId)),
    [attempts],
  );

  const latestAttemptByTest = useMemo(() => {
    const map = new Map<string, ExamAttempt>();
    for (const att of attempts) {
      if (att.status !== 'submitted') continue;
      const existing = map.get(att.testId);
      const attTime = att.submittedAt ?? att.startedAt;
      const prevTime = existing ? existing.submittedAt ?? existing.startedAt : '';
      if (!existing || attTime > prevTime) {
        map.set(att.testId, att);
      }
    }
    return map;
  }, [attempts]);

  const counts = useMemo(() => {
    let reading = 0;
    let listening = 0;
    for (const t of tests) {
      if (t.skill === 'reading') reading++;
      else if (t.skill === 'listening') listening++;
    }
    return { all: tests.length, reading, listening };
  }, [tests]);

  const allGroups = useMemo(() => groupTests(tests), [tests]);

  const shelfCounts = useMemo(() => {
    const map: Record<string, number> = { all: tests.length };
    for (const g of allGroups) map[g.shelf] = (map[g.shelf] ?? 0) + g.items.length;
    return map;
  }, [allGroups, tests.length]);

  const query = search.trim().toLowerCase();
  const groups = allGroups
    .filter((g) => shelf === 'all' || g.shelf === shelf)
    .map((g) => ({
      ...g,
      items: g.items.filter(
        ({ test, info }) =>
          (skillFilter === 'all' || test.skill === skillFilter) &&
          (!query ||
            [test.title, g.name, info.collection, info.examDate ? formatExamDate(info.examDate) : '']
              .join(' ')
              .toLowerCase()
              .includes(query)),
      ),
    }))
    .filter((g) => g.items.length > 0);
  // Rows render only for open groups, so a pack of thousands stays quick.
  const openByDefault = groups.reduce((n, g) => n + g.items.length, 0) <= 40;

  const toggle = (key: string) =>
    setToggled((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const renderRow = (test: OpenIeltsTest, info: LibraryInfo) => {
    const isReading = test.skill === 'reading';
    const totalQuestions = test.sections.reduce((acc, s) => acc + countQuestions(s.questions), 0);
    const missingPassage = isReading && test.sections.some((s) => !s.passageHtml && !s.passageText);
    const latestAttempt = latestAttemptByTest.get(test.id);
    const hasAudio = audioReadyIds.has(test.id);
    const isConfirmingDelete = pendingDeleteId === test.id;
    const place = [
      info.testNumber && `Test ${info.testNumber}`,
      info.partNumber && `Part ${info.partNumber}`,
    ].filter(Boolean).join(' · ');
    return (
                  <li
                    key={test.id}
                    className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[#FAFBFD] sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ${
                            isReading
                              ? 'bg-[#EDF4FC] text-[#1A4E8A]'
                              : 'bg-[#EAF6EF] text-[#1C6B43]'
                          }`}
                        >
                          {isReading ? (
                            <BookOpen className="h-3 w-3" />
                          ) : (
                            <Headphones className="h-3 w-3" />
                          )}
                          {isReading ? 'Reading' : 'Listening'}
                        </span>

                        {info.examDate && (
                          <span className="rounded bg-[#FFF4E0] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#8A5300]">
                            {formatExamDate(info.examDate)}
                          </span>
                        )}

                        {place && (
                          <span className="text-[11px] font-medium text-[#526173]">{place}</span>
                        )}

                        {test.isDemo && (
                          <span className="rounded bg-[#F3F5F8] px-2 py-0.5 text-[11px] font-medium text-[#526173]">
                            Đề mẫu
                          </span>
                        )}

                        {!isReading &&
                          (hasAudio ? (
                            <span className="inline-flex items-center gap-1 rounded bg-[#EAF6EF] px-2 py-0.5 text-[11px] font-medium text-[#1C6B43]">
                              <Volume2 className="h-3 w-3" />
                              Có audio
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 rounded bg-[#FDF1F0] px-2 py-0.5 text-[11px] font-medium text-[#B9382C]"
                              title="Import a .zip/.ielts archive or folder containing the MP3 audio alongside this JSON"
                            >
                              <VolumeX className="h-3 w-3" />
                              Thiếu audio
                            </span>
                          ))}

                        {missingPassage && (
                          <span
                            className="inline-flex items-center gap-1 rounded bg-[#FDF1F0] px-2 py-0.5 text-[11px] font-medium text-[#B9382C]"
                            title="Thêm lại file đề có kèm bài đọc"
                          >
                            <BookOpen className="h-3 w-3" />
                            Thiếu bài đọc
                          </span>
                        )}

                        {latestAttempt?.status === 'submitted' &&
                          latestAttempt.bandScore !== null && (
                            <span className="inline-flex items-center gap-1 rounded bg-[#EDF4FC] px-2 py-0.5 tabular-nums text-[11px] font-semibold text-[#1A4E8A]">
                              <CheckCircle2 className="h-3 w-3" />
                              Band {latestAttempt.bandScore.toFixed(1)} ({latestAttempt.score}/
                              {latestAttempt.gradableCount})
                            </span>
                          )}
                      </div>

                      <h3 className="mt-1.5 truncate text-[15px] font-semibold text-[#1A2433]">
                        {/* the date already sits in its own badge */}
                        {info.examDate ? test.title.replace(/^\d\d?-\d\d?-20\d\d\s*-\s*/, '') : test.title}
                      </h3>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#526173]">
                        <span>
                          {test.sections.length} phần
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{totalQuestions} câu</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="h-3 w-3" />
                          {test.durationMinutes} phút
                        </span>
                        {test.subtitle && (
                          <>
                            <span aria-hidden="true" className="hidden sm:inline">
                              ·
                            </span>
                            <span className="hidden truncate sm:inline">{test.subtitle}</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Row Actions */}
                    <div className="flex items-center gap-2 shrink-0">
                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(null)}
                            className="rounded-md border border-[#C2CDD9] bg-white px-2.5 py-1.5 text-xs font-medium text-[#526173] cursor-pointer"
                          >
                            Huỷ
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteTest(test.id);
                              setPendingDeleteId(null);
                            }}
                            className="rounded-md bg-[#B9382C] px-2.5 py-1.5 text-xs font-medium text-white cursor-pointer"
                          >
                            Xoá
                          </button>
                        </div>
                      ) : (
                        <>
                          {latestAttempt?.status === 'submitted' && (
                            <button
                              type="button"
                              onClick={() => onReviewAttempt(test, latestAttempt)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#C2CDD9] bg-white px-3 py-1.5 text-xs font-medium text-[#1A2433] transition hover:bg-[#F8FAFC] cursor-pointer"
                            >
                              <FileCheck2 className="h-3.5 w-3.5 text-[#1A4E8A]" />
                              Xem lại
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onStartTest(test)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A4E8A] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#133C6D] cursor-pointer"
                          >
                            <Play className="h-3.5 w-3.5" />
                            {inProgress.has(test.id) ? 'Làm tiếp' : 'Làm bài'}
                          </button>

                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(test.id)}
                            className="rounded-lg p-1.5 text-[#7B8A9B] transition hover:bg-[#FDF1F0] hover:text-[#B9382C] cursor-pointer"
                            aria-label={`Delete ${test.title}`}
                            title="Xoá đề"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </li>
    );
  };

  return (
    <div className="min-h-screen bg-[#F3F5F8] text-[#1A2433]">
      {/* Calm Official Header */}
      <header className="sticky top-0 z-30 border-b border-[#DBE2EA] bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#1A4E8A] text-sm font-bold text-white">
              IE
            </div>
            <div className="flex items-baseline gap-2.5">
              <span className="text-[15px] font-semibold tracking-tight text-[#1A2433]">
                Open IELTS
              </span>
              <span className="hidden text-xs text-[#526173] sm:inline">
                Listening &amp; Reading · Computer-Delivered Simulator
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenStorage}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE2EA] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#1A2433] transition hover:bg-[#EDF1F5] cursor-pointer"
          >
            <HardDrive className="h-3.5 w-3.5 text-[#1A4E8A]" />
            Dung lượng
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <DropzonePanel
          onFilesSelected={onFilesSelected}
          onTryDemo={onTryDemo}
          compact={tests.some((t) => !t.isDemo)}
        />

        {/* Library: shelves on the side, one card per book, volume or month */}
        <div className="grid items-start gap-5 md:grid-cols-[11rem_minmax(0,1fr)]">
          <nav aria-label="Tủ đề" className="flex gap-1 overflow-x-auto md:sticky md:top-20 md:flex-col">
            {SHELVES.filter((s) => s.id === 'all' || shelfCounts[s.id]).map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={shelf === s.id}
                onClick={() => setShelf(s.id)}
                className={`flex min-h-10 shrink-0 items-center justify-between gap-3 rounded-lg px-3 text-sm font-medium transition cursor-pointer ${
                  shelf === s.id ? 'bg-[#1A4E8A] text-white' : 'text-[#1A2433] hover:bg-white'
                }`}
              >
                {s.label}
                <span className="text-xs tabular-nums opacity-80">{shelfCounts[s.id]}</span>
              </button>
            ))}
          </nav>

          <section aria-label="Thư viện đề" className="min-w-0 space-y-3">
          {/* Toolbar */}
          <div className="flex flex-col gap-3 rounded-xl border border-[#DBE2EA] bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex items-center rounded-lg bg-[#F3F5F8] p-1">
              {(
                [
                  { id: 'all', label: `Tất cả (${counts.all})` },
                  { id: 'reading', label: `Reading (${counts.reading})` },
                  { id: 'listening', label: `Listening (${counts.listening})` },
                ] as const
              ).map((tab) => {
                const active = skillFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSkillFilter(tab.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'bg-white text-[#1A2433] shadow-xs'
                        : 'text-[#526173] hover:text-[#1A2433]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7B8A9B]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên đề..."
                aria-label="Tìm tên đề"
                className="w-full rounded-lg border border-[#DBE2EA] bg-[#FAFBFD] py-1.5 pl-9 pr-3 text-sm text-[#1A2433] placeholder:text-[#5F6E80] focus:border-[#1A4E8A] focus:bg-white focus:outline-none"
              />
            </div>
          </div>


            {groups.length === 0 && (
              <div className="rounded-xl border border-[#DBE2EA] bg-white px-6 py-12 text-center">
                <p className="text-sm font-medium text-[#1A2433]">Không có đề nào khớp</p>
                <p className="mt-1 text-xs text-[#526173]">
                  Thêm file đề ở khung phía trên, hoặc xoá từ khoá tìm kiếm.
                </p>
              </div>
            )}

            {groups.map((group) => {
              const open = toggled.has(group.key) !== (openByDefault || group.key === groups[0].key);
              const done = group.items.filter((i) => latestAttemptByTest.has(i.test.id)).length;
              return (
                <div key={group.key} className="overflow-hidden rounded-xl border border-[#DBE2EA] bg-white">
                  <h2>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => toggle(group.key)}
                      className="flex min-h-12 w-full items-center gap-3 px-5 text-left transition hover:bg-[#FAFBFD] cursor-pointer"
                    >
                      <ChevronDown className={`h-4 w-4 shrink-0 text-[#526173] transition-transform ${open ? '' : '-rotate-90'}`} />
                      <span className="min-w-0 flex-1 truncate text-base font-semibold text-[#1A2433]">{group.name}</span>
                      <span className="shrink-0 text-xs tabular-nums text-[#526173]">
                        {group.items.length} đề{done > 0 && ` · đã làm ${done}`}
                      </span>
                    </button>
                  </h2>
                  {open && (
                    <ul className="divide-y divide-[#EDF1F5] border-t border-[#EDF1F5]">
                      {group.items.map(({ test, info }) => renderRow(test, info))}
                    </ul>
                  )}
                </div>
              );
            })}
          </section>
        </div>
      </main>
    </div>
  );
}
