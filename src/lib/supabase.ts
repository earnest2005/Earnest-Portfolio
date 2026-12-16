import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import {
  PROJECT_VIDEOS_BUCKET,
  validateVideoFile,
  getVideoFileMeta
} from './video'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// Verify whether Supabase public credentials exist
export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  typeof supabaseUrl === 'string' &&
  supabaseUrl.startsWith('http') &&
  supabaseAnonKey !== 'missing-key'
)

if (!isSupabaseConfigured) {
  console.warn(
    '[Supabase] Warning: Missing or invalid VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY environment variables.'
  )
}

// Safely initialize with fallback to prevent top-level runtime crash
export const supabase: SupabaseClient = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key'
)

export async function uploadFile(file: File, folder: string): Promise<string> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured. Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.')
  }
  let body: Blob = file, ext = file.name.split('.').pop() || 'bin', type = file.type
  if (file.type.startsWith('image/') && file.type !== 'image/svg+xml') {
    // client-side compression to WebP, max 1600px
    const bmp = await createImageBitmap(file)
    const s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = bmp.width * s
    c.height = bmp.height * s
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    body = await new Promise<Blob>(r => c.toBlob(b => r(b!), 'image/webp', 0.85))
    ext = 'webp'
    type = 'image/webp'
  }
  const path = `${folder}/${Date.now()}.${ext}`
  const { error } = await supabase.storage.from('media').upload(path, body, { contentType: type })
  if (error) throw error
  return supabase.storage.from('media').getPublicUrl(path).data.publicUrl
}

export interface UploadedProjectVideo {
  path: string
  publicUrl: string
}

/**
 * Uploads an MP4 or WebM video to the existing 'project-videos' Supabase bucket with real upload progress.
 */
export async function uploadProjectVideo(
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadedProjectVideo> {
  if (!isSupabaseConfigured || !supabaseUrl || !supabaseAnonKey) {
    throw new Error('Supabase is not configured. Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.')
  }

  const validationError = validateVideoFile(file)
  if (validationError) {
    throw new Error(validationError)
  }

  const { data: sessionData } = await supabase.auth.getSession()
  const accessToken = sessionData.session?.access_token
  if (!accessToken) {
    throw new Error('You must be signed in as an authorized admin to upload project videos.')
  }

  const { contentType, ext } = getVideoFileMeta(file)
  const suffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10)
  const path = `projects/${Date.now()}-${suffix}.${ext}`
  const uploadEndpoint = `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/${PROJECT_VIDEOS_BUCKET}/${path}`

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', uploadEndpoint, true)
    xhr.setRequestHeader('apikey', supabaseAnonKey)
    xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`)
    xhr.setRequestHeader('Content-Type', contentType)
    xhr.setRequestHeader('x-upsert', 'false')

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress?.(Math.min(100, Math.round((ev.loaded / ev.total) * 100)))
      }
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100)
        resolve()
        return
      }

      let message = `Video upload failed (${xhr.status})`
      try {
        const parsed = JSON.parse(xhr.responseText || '{}')
        if (parsed.message) message = parsed.message
        else if (parsed.error) message = parsed.error
      } catch {
        // ignore JSON parse errors
      }
      if (xhr.status === 403 || message.toLowerCase().includes('row-level security')) {
        message = 'Permission denied: only authorized admins can upload to project-videos.'
      } else if (xhr.status === 413) {
        message = 'Video exceeds the 50 MB bucket size limit.'
      }
      reject(new Error(message))
    }

    xhr.onerror = () => {
      reject(new Error('Network error while uploading video. Please check your connection and try again.'))
    }

    xhr.onabort = () => {
      reject(new Error('Video upload was cancelled.'))
    }

    xhr.send(file)
  })

  const { data } = supabase.storage.from(PROJECT_VIDEOS_BUCKET).getPublicUrl(path)
  return { path, publicUrl: data.publicUrl }
}

/**
 * Deletes an object from 'project-videos' only if no project record still references that path.
 */
export async function removeProjectVideoIfUnused(
  path?: string | null,
  excludeProjectId?: string
): Promise<void> {
  if (!isSupabaseConfigured || !path) return

  const { data, error } = await supabase
    .from('projects')
    .select('id')
    .eq('demo_video_path', path)

  if (error) {
    console.warn('[storage] Could not verify video references before deletion:', error.message)
    return
  }

  const stillReferenced = (data ?? []).some((row) => row.id !== excludeProjectId)
  if (stillReferenced) return

  const { error: removeError } = await supabase.storage
    .from(PROJECT_VIDEOS_BUCKET)
    .remove([path])

  if (removeError) {
    console.warn('[storage] Could not remove unused project video:', removeError.message)
  }
}
