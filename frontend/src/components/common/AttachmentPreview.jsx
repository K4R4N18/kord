import React, { useState } from 'react';
import {
  FileText,
  FileImage,
  FileAudio,
  FileArchive,
  File,
  Download,
  Maximize2,
  X,
  Eye,
} from 'lucide-react';
import { resolveAssetUrl, downloadAttachment } from '../../utils/api';
import { formatFileSize } from '../../utils/format';
import VoiceNote from '../chat/VoiceNote';

function getFileIcon(mimeType = '', name = '') {
  const mime = mimeType.toLowerCase();
  const lower = name.toLowerCase();
  if (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/.test(lower)) return FileImage;
  if (mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a)$/.test(lower)) return FileAudio;
  if (mime === 'application/pdf' || lower.endsWith('.pdf')) return FileText;
  if (mime.includes('zip') || lower.endsWith('.zip')) return FileArchive;
  return File;
}

export default function AttachmentPreview({ attachment }) {
  const [previewOpen, setPreviewOpen] = useState(false);

  const url = resolveAssetUrl(attachment.url);
  const mime = (attachment.mimeType || '').toLowerCase();
  const name = attachment.originalName || attachment.filename || 'attachment';
  const isImage = mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/i.test(name);
  const isAudio = mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a)$/i.test(name);
  const isPdf = mime === 'application/pdf' || /\.pdf$/i.test(name);

  const Icon = getFileIcon(mime, name);

  if (attachment?.kind === 'voice') {
    return <VoiceNote attachment={attachment} />;
  }

  const handleDownload = (e) => {
    e.stopPropagation();
    downloadAttachment(attachment).catch(() => {});
  };

  return (
    <>
      {isImage && (
        <div className="group relative max-w-sm rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-950/60">
          <img
            src={url}
            alt={name}
            onClick={() => setPreviewOpen(true)}
            className="max-h-64 w-full object-contain cursor-pointer transition group-hover:opacity-95"
          />
          <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800">
            <span className="truncate font-medium text-slate-700 dark:text-slate-200">{name}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-slate-500 dark:text-slate-400">{formatFileSize(attachment.size)}</span>
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-300"
                title="Expand preview"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-300"
                title="Download"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {isAudio && (
        <div className="max-w-sm rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/90 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-md bg-brand-500/15 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
                <FileAudio className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">{name}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{formatFileSize(attachment.size)}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownload}
              className="p-1.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-300"
              title="Download audio"
            >
              <Download className="w-4 h-4" />
            </button>
          </div>
          <audio controls preload="metadata" src={url} className="w-full h-8" />
        </div>
      )}

      {!isImage && !isAudio && (
        <div className="max-w-sm flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/90 px-3.5 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-md bg-brand-500/15 text-brand-500 dark:text-brand-400 flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">{name}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{formatFileSize(attachment.size)}</p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {isPdf && (
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="p-1.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-300"
                title="Preview PDF"
              >
                <Eye className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleDownload}
              className="p-1.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-300"
              title="Download file"
            >
              <Download className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Modal Preview for Images & PDFs */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/80  p-4"
          onClick={() => setPreviewOpen(false)}
        >
          <div
            className="relative w-full max-w-4xl max-h-[90vh] rounded-xl border border-slate-700 bg-slate-950 overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
              <span className="text-sm font-medium text-slate-200 truncate">{name}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="kord-btn-secondary text-xs py-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="p-1.5 rounded-md hover:bg-slate-800 text-slate-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-slate-950">
              {isImage ? (
                <img src={url} alt={name} className="max-h-[76vh] object-contain rounded-md" />
              ) : (
                <iframe title={name} src={url} className="w-full h-[75vh] rounded-md bg-slate-50" />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
