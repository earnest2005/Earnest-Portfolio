import { useEffect, useRef, useState } from 'react'
import {
  Video,
  UploadCloud,
  Link2,
  Ban,
  Trash2,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2
} from 'lucide-react'
import { uploadProjectVideo } from '../lib/supabase'
import { parseExternalVideoUrl, validateVideoFile } from '../lib/video'

type VideoMode = 'none' | 'upload' | 'external'

function deriveMode(values: Record<string, any>): VideoMode {
  if (values.demo_video_type === 'upload' || values.demo_video_path) return 'upload'
  if (values.demo_video_type === 'youtube' || values.demo_video_type === 'vimeo') return 'external'
  if (values.demo_video_url) {
    return parseExternalVideoUrl(values.demo_video_url) ? 'external' : 'upload'
  }
  return 'none'
}

export default function ProjectVideoField({
  values,
  busy,
  onBusyChange,
  onUpdateFields,
  onTrackSessionUpload,
  onError
}: {
  values: Record<string, any>
  busy: boolean
  onBusyChange: (busy: boolean) => void
  onUpdateFields: (patch: Record<string, any>) => void
  onTrackSessionUpload: (path: string) => void
  onError: (msg: string) => void
}) {
  const [mode, setMode] = useState<VideoMode>(() => deriveMode(values))
  const [externalInput, setExternalInput] = useState<string>(() =>
    deriveMode(values) === 'external' ? values.demo_video_url || '' : ''
  )
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [localErr, setLocalErr] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Sync mode/input when editing target changes
  useEffect(() => {
    const nextMode = deriveMode(values)
    setMode(nextMode)
    if (nextMode === 'external') {
      setExternalInput(values.demo_video_url || '')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values.id])

  const parsedExternal = mode === 'external' ? parseExternalVideoUrl(externalInput) : null

  const switchMode = (nextMode: VideoMode) => {
    if (uploading || busy) return
    setLocalErr('')
    onError('')
    setMode(nextMode)

    if (nextMode === 'none') {
      setExternalInput('')
      onUpdateFields({
        demo_video_url: null,
        demo_video_type: null,
        demo_video_path: null
      })
    } else if (nextMode === 'upload') {
      setExternalInput('')
      if (values.demo_video_type !== 'upload') {
        onUpdateFields({
          demo_video_url: null,
          demo_video_type: null,
          demo_video_path: null
        })
      }
    } else if (nextMode === 'external') {
      const parsed = parseExternalVideoUrl(externalInput)
      onUpdateFields({
        demo_video_url: parsed ? externalInput.trim() : null,
        demo_video_type: parsed ? parsed.provider : null,
        demo_video_path: null
      })
    }
  }

  const handleVideoSelected = async (file?: File) => {
    if (!file) return
    setLocalErr('')
    onError('')

    const validationError = validateVideoFile(file)
    if (validationError) {
      setLocalErr(validationError)
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }

    setUploading(true)
    setProgress(0)
    onBusyChange(true)

    try {
      const { path, publicUrl } = await uploadProjectVideo(file, (pct) => setProgress(pct))
      onTrackSessionUpload(path)
      onUpdateFields({
        demo_video_url: publicUrl,
        demo_video_type: 'upload',
        demo_video_path: path
      })
    } catch (e: any) {
      const msg = e?.message || 'Video upload failed'
      setLocalErr(msg)
      onError(msg)
    } finally {
      setUploading(false)
      onBusyChange(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleRemoveUploaded = () => {
    if (uploading || busy) return
    setLocalErr('')
    onError('')
    onUpdateFields({
      demo_video_url: null,
      demo_video_type: null,
      demo_video_path: null
    })
  }

  const handleExternalChange = (raw: string) => {
    setExternalInput(raw)
    setLocalErr('')
    onError('')

    const trimmed = raw.trim()
    if (!trimmed) {
      onUpdateFields({
        demo_video_url: null,
        demo_video_type: null,
        demo_video_path: null
      })
      return
    }

    const parsed = parseExternalVideoUrl(trimmed)
    if (parsed) {
      onUpdateFields({
        demo_video_url: trimmed,
        demo_video_type: parsed.provider,
        demo_video_path: null
      })
    } else {
      // Keep raw URL in demo_video_url with null type so Form validation can flag invalid non-empty URL
      onUpdateFields({
        demo_video_url: trimmed,
        demo_video_type: null,
        demo_video_path: null
      })
    }
  }

  const hasUploadedVideo = mode === 'upload' && values.demo_video_type === 'upload' && !!values.demo_video_url

  return (
    <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-surfaceAlt/60 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Video size={16} className="text-sage" />
          <span className="text-xs font-semibold uppercase tracking-wider text-textSec">
            Project Demo Video
          </span>
        </div>
        <span className="text-[11px] text-mute">Optional • Single active source</span>
      </div>

      {/* Three video source options */}
      <div className="grid gap-2 sm:grid-cols-3">
        {[
          { id: 'none' as const, label: 'No demo video', icon: Ban },
          { id: 'upload' as const, label: 'Upload a video', icon: UploadCloud },
          { id: 'external' as const, label: 'External video URL', icon: Link2 }
        ].map((opt) => {
          const Icon = opt.icon
          const active = mode === opt.id
          return (
            <button
              key={opt.id}
              type="button"
              disabled={uploading || busy}
              onClick={() => switchMode(opt.id)}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition-all ${
                active
                  ? 'border-sage bg-sage/15 text-ink shadow-sm'
                  : 'border-white/[0.08] bg-surface text-mute hover:border-white/[0.16] hover:text-ink'
              } disabled:opacity-50`}
            >
              <Icon size={14} className={active ? 'text-sage' : ''} />
              <span>{opt.label}</span>
            </button>
          )
        })}
      </div>

      {localErr && (
        <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs font-medium text-red-400">
          <AlertCircle size={15} className="shrink-0" />
          <span>{localErr}</span>
        </div>
      )}

      {/* Upload Mode */}
      {mode === 'upload' && (
        <div className="space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            accept="video/mp4,video/webm,.mp4,.webm"
            onChange={(e) => handleVideoSelected(e.target.files?.[0])}
            disabled={uploading || busy}
          />

          {uploading && (
            <div className="space-y-2 rounded-xl border border-sage/30 bg-surface p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 font-medium text-ink">
                  <Loader2 size={14} className="animate-spin text-sage" />
                  Uploading to project-videos...
                </span>
                <span className="font-mono text-sage font-semibold">{progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-sage transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {hasUploadedVideo && !uploading && (
            <div className="space-y-3 rounded-xl border border-white/[0.08] bg-surface p-3">
              <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-black">
                <video
                  src={values.demo_video_url}
                  controls
                  preload="metadata"
                  className="aspect-video w-full max-h-64 object-contain"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0 flex-1">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-sage">
                    <CheckCircle2 size={12} /> Stored in project-videos
                  </span>
                  <p className="truncate font-mono text-[11px] text-mute">
                    {values.demo_video_path || values.demo_video_url}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-surfaceAlt px-3 py-1.5 text-xs font-medium text-ink hover:border-sage/50 hover:text-sage transition-colors"
                  >
                    <RefreshCw size={13} /> Replace
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRemoveUploaded}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-400 hover:bg-red-500/20 transition-colors"
                  >
                    <Trash2 size={13} /> Remove
                  </button>
                </div>
              </div>
            </div>
          )}

          {!hasUploadedVideo && !uploading && (
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/[0.14] bg-surface px-4 py-6 text-center transition-colors hover:border-sage hover:bg-sage/5 disabled:opacity-50"
            >
              <UploadCloud size={22} className="text-sage" />
              <span className="text-xs font-medium text-ink">
                Click to select MP4 or WebM video
              </span>
              <span className="text-[11px] text-mute">
                Maximum file size: 50 MB • Uploaded to project-videos bucket
              </span>
            </button>
          )}
        </div>
      )}

      {/* External Video URL Mode */}
      {mode === 'external' && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="demo_video_external_url" className="text-xs font-medium text-textSec">
                YouTube, YouTube Shorts, or Vimeo URL
              </label>
              {parsedExternal && (
                <span className="inline-flex items-center gap-1 rounded-full border border-sage/30 bg-sage/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-sage">
                  {parsedExternal.provider === 'youtube' ? 'YouTube Detected' : 'Vimeo Detected'}
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <input
                id="demo_video_external_url"
                type="url"
                className="inp flex-1"
                value={externalInput}
                onChange={(e) => handleExternalChange(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=... or https://vimeo.com/..."
                disabled={busy}
              />
              {externalInput && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleExternalChange('')}
                  title="Clear video URL"
                  className="inline-flex items-center justify-center rounded-xl border border-white/[0.1] bg-surface px-3 text-xs text-mute hover:border-red-500/30 hover:text-red-400 transition-colors"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>

          {externalInput.trim() && !parsedExternal && (
            <p className="text-xs text-amber-400">
              Please enter a valid YouTube, YouTube Shorts, or Vimeo URL.
            </p>
          )}

          {parsedExternal && (
            <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-black">
              <iframe
                src={parsedExternal.embedPreviewUrl}
                title="Project demo video preview"
                className="aspect-video w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
