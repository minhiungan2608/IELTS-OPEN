import { useEffect, useRef, useState } from 'react';

interface FileSystemEntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath?: string;
  file?: (cb: (f: File) => void, errCb?: (e: unknown) => void) => void;
  createReader?: () => {
    readEntries: (cb: (entries: FileSystemEntryLike[]) => void, errCb?: (e: unknown) => void) => void;
  };
}

async function readEntryRecursively(
  entry: FileSystemEntryLike,
  prefix = '',
): Promise<File[]> {
  if (entry.isFile && entry.file) {
    return new Promise((resolve) => {
      entry.file!(
        (file) => {
          const relPath = prefix ? `${prefix}/${file.name}` : file.name;
          try {
            Object.defineProperty(file, 'webkitRelativePath', {
              value: relPath,
              configurable: true,
            });
          } catch {
            // Non-configurable in some browsers; fallback uses file.name
          }
          resolve([file]);
        },
        () => resolve([]),
      );
    });
  }

  if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader();
    const allEntries: FileSystemEntryLike[] = [];

    const readBatch = (): Promise<FileSystemEntryLike[]> =>
      new Promise((resolve) => {
        reader.readEntries(
          (batch) => resolve(batch),
          () => resolve([]),
        );
      });

    // readEntries must be called repeatedly until an empty array is returned
    while (true) {
      const batch = await readBatch();
      if (batch.length === 0) break;
      allEntries.push(...batch);
    }

    const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
    const nested = await Promise.all(
      allEntries.map((child) => readEntryRecursively(child, nextPrefix)),
    );
    return nested.flat();
  }

  return [];
}

export async function extractFilesFromDataTransfer(dt: DataTransfer): Promise<File[]> {
  const items = Array.from(dt.items ?? []);
  const entries = items
    .map((item) =>
      typeof item.webkitGetAsEntry === 'function'
        ? (item.webkitGetAsEntry() as unknown as FileSystemEntryLike | null)
        : null,
    )
    .filter((e): e is FileSystemEntryLike => e !== null);

  if (entries.length > 0 && entries.some((e) => e.isDirectory)) {
    const nested = await Promise.all(entries.map((e) => readEntryRecursively(e)));
    return nested.flat();
  }

  return Array.from(dt.files ?? []);
}

/**
 * Window-wide Drag & Drop listener supporting both files (.zip / .ielts / .json)
 * and dragged macOS/Windows folders without overlay flicker.
 */
export function useGlobalDropzone(onFilesDropped: (files: File[]) => void, enabled = true) {
  const [isDragging, setIsDragging] = useState(false);
  const dragDepthRef = useRef(0);
  const callbackRef = useRef(onFilesDropped);
  callbackRef.current = onFilesDropped;

  useEffect(() => {
    if (!enabled) {
      setIsDragging(false);
      dragDepthRef.current = 0;
      return;
    }

    const hasFiles = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types ?? []).includes('Files');

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsDragging(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
    };

    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDragging(false);
      }
    };

    const onDrop = async (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDragging(false);
      if (e.dataTransfer) {
        const files = await extractFilesFromDataTransfer(e.dataTransfer);
        if (files.length > 0) {
          callbackRef.current(files);
        }
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);

    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [enabled]);

  return { isDragging };
}
