"use client";

type Props = {
  isOpen: boolean;
  title: string;
  onCamera: () => void;
  onGallery: () => void;
  onDelete?: () => void;
  canDelete?: boolean;
  onClose: () => void;
};

export default function ImageSourceSheet({
  isOpen,
  title,
  onCamera,
  onGallery,
  onDelete,
  canDelete = false,
  onClose,
}: Props) {
  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 px-4 pb-4 pt-10 backdrop-blur-sm">
      <button
        type="button"
        aria-label="Close image actions"
        onClick={onClose}
        className="absolute inset-0"
      />
      <div className="relative w-full max-w-md rounded-[28px] border border-white/10 bg-slate-950/96 p-5 shadow-[0_30px_80px_rgba(0,0,0,0.5)]">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-200">
          Update Image
        </p>
        <h3 className="mt-3 text-lg font-semibold text-white">{title}</h3>
        <p className="mt-2 text-sm text-slate-400">
          Choose how you want to replace this image.
        </p>

        <div className="mt-5 space-y-3">
          <button
            type="button"
            onClick={onCamera}
            className="w-full rounded-2xl bg-white px-4 py-4 text-sm font-semibold text-slate-950 transition hover:bg-slate-200 active:scale-[0.99]"
          >
            Take Photo
          </button>
          <button
            type="button"
            onClick={onGallery}
            className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-4 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/8 active:scale-[0.99]"
          >
            Choose from Gallery
          </button>
          {canDelete ? (
            <button
              type="button"
              onClick={onDelete}
              className="w-full rounded-2xl border border-rose-400/20 bg-rose-400/10 px-4 py-4 text-sm font-semibold text-rose-100 transition hover:border-rose-300/30 hover:bg-rose-400/15 active:scale-[0.99]"
            >
              Delete Image
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-2xl border border-transparent px-4 py-3 text-sm font-medium text-slate-400 transition hover:text-white"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
