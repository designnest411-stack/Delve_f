import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent } from 'react';
import { Check, FileText, Upload, X, Loader2, AlertCircle } from 'lucide-react';
import { api } from '../api';
import type { UploadResponse } from '../types';

interface UploadedFile {
  file_id: string;
  filename: string;
  chunks_stored: number;
  status: 'uploading' | 'done' | 'error';
  error?: string;
}

interface PdfUploadProps {
  onBusy: (busy: boolean) => void;
  onFilesChange: (fileIds: string[]) => void;
}

export function PdfUpload({ onFilesChange, onBusy }: PdfUploadProps) {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const [saved, setSaved] = useState<Array<{ id: string; filename: string; status: string }>>([]);
  const [notice, setNotice] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    api.savedDocuments(controller.signal)
      .then(docs => setSaved(current => [...current, ...docs.filter(doc => !current.some(d => d.id === doc.id))]))
      .catch(() => { if (!controller.signal.aborted) setNotice('Could not load saved documents.'); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    onFilesChange(files.filter(file => file.status === 'done').map(file => file.file_id));
    onBusy(files.some(file => file.status === 'uploading') || !!deleting);
  }, [files, deleting, onFilesChange, onBusy]);

  async function deleteSaved(id: string) {
    if (!window.confirm('Permanently delete this PDF and its indexed passages? Existing manuscripts keep their text.')) return;
    setDeleting(id);
    setNotice('');
    try {
      await api.deleteDocument(id);
      setSaved(prev => prev.filter(doc => doc.id !== id));
      setFiles(prev => prev.filter(file => file.file_id !== id));
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setDeleting(null);
    }
  }

  const handleUpload = async (file: File) => {
    const placeholder: UploadedFile = {
      file_id: crypto.randomUUID(),
      filename: file.name,
      chunks_stored: 0,
      status: 'uploading',
    };
    setFiles((current) => [...current, placeholder]);

    try {
      const result: UploadResponse = await api.uploadPdf(file);
      setSaved(prev => [{ id: result.file_id, filename: result.filename, status: 'ready' }, ...prev]);
      setFiles((current) => {
        const updated = current.map((item) =>
          item.file_id === placeholder.file_id ? { ...result, status: 'done' as const } : item,
        );
        return updated;
      });
    } catch (err) {
      setFiles((current) =>
        current.map((item) =>
          item.file_id === placeholder.file_id
            ? { ...item, status: 'error' as const, error: err instanceof Error ? err.message : 'Upload failed' }
            : item,
        ),
      );
    }
  };

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    Array.from(fileList)
      .filter((file) => file.name.toLowerCase().endsWith('.pdf'))
      .forEach((file) => {
        void handleUpload(file);
      });
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    handleFiles(event.dataTransfer.files);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      inputRef.current?.click();
    }
  };

  const removeFile = (fileId: string) => {
    setFiles((current) => {
      const updated = current.filter((file) => file.file_id !== fileId);
      return updated;
    });
  };

  return (
    <div className="space-y-3">
      <div
        role="button"
        tabIndex={0}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onKeyDown={handleKeyDown}
        onClick={() => inputRef.current?.click()}
        className={`rounded-md border border-dashed p-4 text-center transition-colors cursor-pointer ${
          isDragging
            ? 'border-ink bg-surface-subtle'
            : 'border-line bg-surface hover:border-line-strong'
        }`}
        aria-label="Upload PDF reference documents"
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          multiple
          onChange={(event: ChangeEvent<HTMLInputElement>) => handleFiles(event.target.files)}
          className="sr-only"
        />
        <Upload className="mx-auto mb-1.5 h-4 w-4 text-ink-mute" />
        <p className="text-xs font-semibold text-ink">Drop reference PDFs here or browse to upload</p>
        <p className="text-xs text-ink-mute mt-0.5">Selected excerpts may be sent to Gemini. PDFs remain saved until deleted.</p>
      </div>

      {notice && <p role="alert" className="text-xs text-err">{notice}</p>}
      {saved.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs font-semibold">Saved documents ({saved.length})</summary>
          {saved.map(doc => (
            <div key={doc.id} className="flex items-center gap-2 py-2 text-xs">
              <span className="flex-1 truncate">{doc.filename}</span>
              {doc.status === 'ready' && !files.some(f => f.file_id === doc.id) && (
                <button type="button" disabled={!!deleting} className="control-button"
                  onClick={() => setFiles(prev => [...prev, { file_id: doc.id, filename: doc.filename, status: 'done', chunks_stored: 0 }])}>
                  Attach
                </button>
              )}
              <button type="button" className="control-button text-err" disabled={!!deleting}
                onClick={() => void deleteSaved(doc.id)}>
                {deleting === doc.id ? 'Deleting…' : doc.status === 'deleted' ? 'Retry deletion' : 'Delete'}
              </button>
            </div>
          ))}
        </details>
      )}
      {files.length > 0 && (
        <div className="space-y-1.5">
          {files.map((file) => (
            <div
              key={file.file_id}
              className="flex items-center gap-2 p-2 rounded border border-line bg-surface text-xs"
            >
              <FileText className="h-3.5 w-3.5 shrink-0 text-ink-mute" />
              <span className="min-w-0 flex-1 truncate font-medium text-ink-soft">
                {file.filename}
              </span>
              {file.status === 'uploading' && (
                <span className="flex items-center gap-1 text-xs text-accent">
                  <Loader2 size={12} className="animate-spin" /> Processing…
                </span>
              )}
              {file.status === 'done' && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-ok">
                  <Check size={12} /> {file.chunks_stored ? `${file.chunks_stored} passages ready` : 'Attached'}
                </span>
              )}
              {file.status === 'error' && (
                <span className="flex items-center gap-1 text-[11px] text-err">
                  <AlertCircle size={11} /> {file.error || 'Upload error'}
                </span>
              )}
              <button
                type="button"
                onClick={() => removeFile(file.file_id)}
                className="p-1 rounded text-ink-mute hover:text-err transition-colors"
                disabled={file.status === 'uploading'}
                aria-label={`Detach ${file.filename}`}
              >
                <X size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
