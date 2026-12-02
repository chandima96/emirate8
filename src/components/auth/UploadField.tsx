'use client';

import { useRef, useState } from 'react';
import { cx, fmtBytes } from '@/lib/utils';
import { FieldError, errProps } from './authShared';

const MAX = 10 * 1024 * 1024;

export type PickedFile = { name: string; size?: number; type?: string; file?: File; url?: string; id?: unknown } | null;

/** RERA card / trade licence upload: drag and drop or browse, preview, replace and remove. */
export function UploadField({
  id,
  labelId,
  label,
  title,
  file,
  error,
  onError,
  onFile,
  imageOnly = false,
}: {
  id: string;
  labelId: string;
  label: string;
  title: string;
  file: PickedFile;
  error?: string;
  onError: (message: string) => void;
  onFile: (file: PickedFile) => void;
  imageOnly?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const zoneRef = useRef<HTMLLabelElement>(null);
  const [drag, setDrag] = useState(false);
  const [thumb, setThumb] = useState<string | null>(null);

  const accept = (f) => {
    if (!f) return;
    const ok = imageOnly
      ? /\.(jpe?g|png)$/i.test(f.name) && /^(image\/jpeg|image\/png)$/.test(f.type)
      : /\.(pdf|jpe?g|png)$/i.test(f.name) && /^(application\/pdf|image\/jpeg|image\/png)?$/.test(f.type);
    if (!ok) return onError(imageOnly ? 'Upload a JPG or PNG image.' : 'Upload a PDF, JPG or PNG file.');
    if (f.size > MAX) return onError('This file is larger than 10 MB.');
    onFile({ name: f.name, size: f.size, type: f.type, file: f });
    setThumb(null);
    if (/^image\//.test(f.type)) {
      const r = new FileReader();
      r.onload = () => setThumb(typeof r.result === 'string' ? r.result : null);
      r.readAsDataURL(f);
    }
  };
  const isImg = !!file && /^image\//.test(file.type || '');

  return (
    <div className={cx('field sm:col-span-2', error && 'invalid')}>
      <span className="label" id={labelId}>
        {label}
      </span>
      {!file && (
        <label
          ref={zoneRef}
          className={cx('dropzone', drag && 'is-drag')}
          htmlFor={id}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setDrag(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            accept(e.dataTransfer.files[0]);
          }}
        >
          <i className="bi bi-upload h-5 w-5 text-ink" aria-hidden="true" />
          <span className="text-[13px] font-semibold text-ink">{title}</span>
          <span className="text-xs text-muted">PDF, JPG or PNG · up to 10 MB · drag and drop or browse</span>
        </label>
      )}
      <input
        ref={inputRef}
        id={id}
        type="file"
        className="sr-only"
        accept={
          imageOnly
            ? '.jpg,.jpeg,.png,image/jpeg,image/png'
            : '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png'
        }
        aria-labelledby={labelId}
        {...errProps(id, error)}
        onChange={(e) => accept(e.target.files?.[0])}
      />
      {file && (
        <div className="mt-2">
          <div className="flex items-center gap-3 rounded-lg border border-line bg-white p-3">
            {isImg ? (
              thumb || file.url ? (
                <img alt="" className="h-12 w-16 rounded object-cover" src={thumb || file.url} />
              ) : (
                <span className="h-12 w-16 rounded bg-mist" />
              )
            ) : (
              <span className="flex h-12 w-12 items-center justify-center rounded bg-mist">
                <i className="bi bi-file-earmark-text h-5 w-5 text-ink" aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-ink">{file.name}</p>
              <p className="text-xs text-muted">
                {isImg ? 'Image' : 'Document'}
                {file.size ? ` · ${fmtBytes(file.size)}` : ''} ·{' '}
                <span className="text-ok">{file.url && !file.file ? 'Uploaded' : 'Ready'}</span>
              </p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => inputRef.current?.click()}>
              Replace
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm h-8 w-8 px-0"
              aria-label="Remove file"
              onClick={() => {
                onFile(null);
                setThumb(null);
                if (inputRef.current) inputRef.current.value = '';
                setTimeout(() => zoneRef.current?.focus(), 0);
              }}
            >
              <i className="bi bi-trash3" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
      <FieldError id={id}>{error}</FieldError>
    </div>
  );
}
