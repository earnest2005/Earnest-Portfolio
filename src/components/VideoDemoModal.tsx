import { useEffect, useState } from 'react'
import { X, Loader2, AlertCircle, Play } from 'lucide-react'
import { getProjectVideoSource } from '../lib/video'

export default function VideoDemoModal({
  project,
  onClose
}: {
  project: Record<string, any> | null
  onClose: () => void
}) {
  const source = getProjectVideoSource(project)
  const [loading, setLoading] = useState(true)
  const [videoError, setVideoError] = useState(false)

  useEffect(() => {
    setLoading(true)
    setVideoError(false)
  }, [project?.id, source?.src])

  useEffect(() => {
    if (!project || !source) return

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [project, source, onClose])

  if (!project || !source) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${project.title || 'Project'} demo video`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-paper/90 p-4 backdrop-blur-md sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl overflow-hidden rounded-2xl border border-white/[0.1] bg-surface shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sage/15 text-sage">
              <Play size={15} />
            </span>
            <div className="min-w-0">
              <h3 className="truncate font-head text-sm font-semibold text-ink sm:text-base">
                {project.title || 'Project Demo'}
              </h3>
              <p className="text-[11px] uppercase tracking-wider text-mute">
                {source.kind === 'upload'
                  ? 'Project Demo Video'
                  : source.kind === 'youtube'
                  ? 'YouTube Demo'
                  : 'Vimeo Demo'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close video player"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-surfaceAlt text-mute transition-colors hover:border-sage/50 hover:text-ink"
          >
            <X size={16} />
          </button>
        </div>

        {/* Responsive 16:9 Video Stage */}
        <div className="relative aspect-video w-full bg-black">
          {loading && !videoError && (
            <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/70 text-xs text-mute">
              <Loader2 size={26} className="animate-spin text-sage" />
              <span>Loading demonstration video...</span>
            </div>
          )}

          {videoError ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center text-xs text-mute">
              <AlertCircle size={28} className="text-red-400" />
              <p className="font-medium text-ink">Unable to load demo video</p>
              <p>Please check your connection or try opening again.</p>
            </div>
          ) : source.kind === 'upload' ? (
            <video
              key={source.src}
              src={source.src}
              controls
              autoPlay
              playsInline
              preload="metadata"
              onLoadedData={() => setLoading(false)}
              onCanPlay={() => setLoading(false)}
              onError={() => {
                setLoading(false)
                setVideoError(true)
              }}
              className="h-full w-full object-contain"
            />
          ) : (
            <iframe
              key={source.embedUrl}
              src={source.embedUrl}
              title={`${project.title || 'Project'} demo video`}
              loading="lazy"
              onLoad={() => setLoading(false)}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
            />
          )}
        </div>
      </div>
    </div>
  )
}
