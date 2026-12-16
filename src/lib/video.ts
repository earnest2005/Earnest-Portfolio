export const PROJECT_VIDEOS_BUCKET = 'project-videos'
export const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024 // 50 MB
export const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm'] as const

export type DemoVideoType = 'upload' | 'youtube' | 'vimeo'

export interface ExternalVideoInfo {
  provider: 'youtube' | 'vimeo'
  id: string
  normalizedUrl: string
  embedUrl: string
  embedPreviewUrl: string
}

export type ProjectVideoSource =
  | {
      kind: 'upload'
      src: string
      path?: string
    }
  | {
      kind: 'youtube' | 'vimeo'
      src: string
      embedUrl: string
    }

/**
 * Validates that a selected file is an MP4 or WebM video within the 50 MB limit.
 * Returns an error message string if invalid, or null if valid.
 */
export function validateVideoFile(file: File): string | null {
  const name = file.name.toLowerCase()
  const mime = (file.type || '').toLowerCase()

  const validMime = mime === 'video/mp4' || mime === 'video/webm'
  const validExt = name.endsWith('.mp4') || name.endsWith('.webm')

  if (mime ? !validMime : !validExt) {
    return 'Unsupported video format. Please select an MP4 or WebM video.'
  }

  if (file.size <= 0) {
    return 'The selected video file is empty.'
  }

  if (file.size > MAX_VIDEO_SIZE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1)
    return `Video file (${sizeMb} MB) exceeds the 50 MB limit.`
  }

  return null
}

/**
 * Resolves the MIME type and extension for a validated MP4/WebM file.
 */
export function getVideoFileMeta(file: File): { contentType: string; ext: string } {
  const mime = (file.type || '').toLowerCase()
  const name = file.name.toLowerCase()

  if (mime === 'video/webm' || name.endsWith('.webm')) {
    return { contentType: 'video/webm', ext: 'webm' }
  }
  return { contentType: 'video/mp4', ext: 'mp4' }
}

/**
 * Parses YouTube, YouTube Shorts, and Vimeo URLs and returns provider + embed info.
 */
export function parseExternalVideoUrl(rawUrl: string): ExternalVideoInfo | null {
  const trimmed = rawUrl.trim()
  if (!trimmed) return null

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`

  let url: URL
  try {
    url = new URL(candidate)
  } catch {
    return null
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '')
  const segments = url.pathname.split('/').filter(Boolean)

  // YouTube (watch, shorts, embed, live, youtu.be)
  if (host === 'youtu.be' && segments[0]) {
    const id = segments[0]
    if (/^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
      return {
        provider: 'youtube',
        id,
        normalizedUrl: `https://www.youtube.com/watch?v=${id}`,
        embedUrl: `https://www.youtube.com/embed/${id}?rel=0&autoplay=1`,
        embedPreviewUrl: `https://www.youtube.com/embed/${id}?rel=0`
      }
    }
  }

  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    let id: string | null = null

    if (url.pathname === '/watch') {
      id = url.searchParams.get('v')
    } else if (
      (segments[0] === 'shorts' || segments[0] === 'embed' || segments[0] === 'live') &&
      segments[1]
    ) {
      id = segments[1]
    }

    if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
      return {
        provider: 'youtube',
        id,
        normalizedUrl:
          segments[0] === 'shorts'
            ? `https://www.youtube.com/shorts/${id}`
            : `https://www.youtube.com/watch?v=${id}`,
        embedUrl: `https://www.youtube.com/embed/${id}?rel=0&autoplay=1`,
        embedPreviewUrl: `https://www.youtube.com/embed/${id}?rel=0`
      }
    }
  }

  // Vimeo (vimeo.com/123456, vimeo.com/channels/.../123456, player.vimeo.com/video/123456)
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const numericSegment = [...segments].reverse().find((seg) => /^\d{5,15}$/.test(seg))
    if (numericSegment) {
      return {
        provider: 'vimeo',
        id: numericSegment,
        normalizedUrl: `https://vimeo.com/${numericSegment}`,
        embedUrl: `https://player.vimeo.com/video/${numericSegment}?autoplay=1`,
        embedPreviewUrl: `https://player.vimeo.com/video/${numericSegment}`
      }
    }
  }

  return null
}

/**
 * Resolves a project's stored demo video fields into a playable source, or null if none.
 */
export function getProjectVideoSource(project?: Record<string, any> | null): ProjectVideoSource | null {
  if (!project) return null
  const url = typeof project.demo_video_url === 'string' ? project.demo_video_url.trim() : ''
  const type = typeof project.demo_video_type === 'string' ? project.demo_video_type.trim().toLowerCase() : ''
  const path = typeof project.demo_video_path === 'string' ? project.demo_video_path.trim() : ''

  if (!url) return null

  if (type === 'upload' || (path && !type)) {
    return { kind: 'upload', src: url, path: path || undefined }
  }

  const parsed = parseExternalVideoUrl(url)
  if (parsed) {
    return {
      kind: parsed.provider,
      src: url,
      embedUrl: parsed.embedUrl
    }
  }

  if (type === 'youtube' || type === 'vimeo') {
    return null
  }

  return { kind: 'upload', src: url, path: path || undefined }
}
