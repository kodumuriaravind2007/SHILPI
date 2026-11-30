import { useState, useEffect, useRef, useCallback } from 'react'
import { Camera, Upload, Loader2, Image as ImageIcon } from 'lucide-react'
import toast from 'react-hot-toast'
import api, { formatDateTime } from '../../utils/api'

const EVIDENCE_TYPES = [
  { id: 'before_photo', label: 'Before Photo' },
  { id: 'design_reference', label: 'Design Reference' },
  { id: 'site_photo', label: 'Site Photo' },
  { id: 'completion_photo', label: 'Completion Photo' },
]

function AuthImage({ url, alt, className }) {
  const [src, setSrc] = useState(null)
  useEffect(() => {
    let active = true
    let objectUrl = null
    api.get(url.replace(/^\/api/, ''), { responseType: 'blob' })
      .then(res => {
        if (!active) return
        objectUrl = URL.createObjectURL(res.data)
        setSrc(objectUrl)
      })
      .catch(() => {})
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url])

  if (!src) {
    return (
      <div className={`${className} bg-[#F5F5F0] flex items-center justify-center text-slateMuted`}>
        <ImageIcon size={18} />
      </div>
    )
  }
  return <img src={src} alt={alt} className={className} />
}

export function EvidencePanel({ changeId, canUpload = false, currentVersion = 1 }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [evidenceType, setEvidenceType] = useState('site_photo')
  const [caption, setCaption] = useState('')
  const fileRef = useRef(null)

  const loadEvidence = useCallback(async () => {
    if (!changeId) return
    setLoading(true)
    try {
      const res = await api.get(`/changes/${changeId}/evidence`)
      setItems(res.data || [])
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [changeId])

  useEffect(() => {
    loadEvidence()
  }, [loadEvidence])

  const handleUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be 5 MB or smaller')
      return
    }
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('evidence_type', evidenceType)
      if (caption.trim()) fd.append('caption', caption.trim())
      await api.post(`/changes/${changeId}/evidence`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      toast.success('Site photo attached to v' + currentVersion)
      setCaption('')
      if (fileRef.current) fileRef.current.value = ''
      await loadEvidence()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-bold uppercase tracking-wide text-slateMuted flex items-center gap-1.5">
          <Camera size={13} /> Site & Design Evidence ({items.length})
        </h4>
      </div>

      {canUpload && (
        <div className="bg-[#FAF9F6] border border-[#E3E5DF] rounded-lg p-3 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={evidenceType}
              onChange={e => setEvidenceType(e.target.value)}
              className="h-9 rounded-lg border border-[#E3E5DF] bg-white px-2.5 text-xs font-semibold text-charcoal"
            >
              {EVIDENCE_TYPES.map(t => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
            <input
              type="text"
              value={caption}
              onChange={e => setCaption(e.target.value)}
              placeholder="Optional caption..."
              className="h-9 rounded-lg border border-[#E3E5DF] bg-white px-2.5 text-xs text-charcoal"
            />
          </div>
          <label className="inline-flex items-center justify-center gap-1.5 w-full h-9 rounded-lg border border-dashed border-forest-400 bg-white hover:bg-forest-50 text-forest-700 text-xs font-semibold cursor-pointer">
            {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
            <span>{uploading ? 'Uploading photo…' : `Attach Photo to v${currentVersion} (JPG/PNG/WEBP, max 5MB)`}</span>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleUpload}
              disabled={uploading}
              className="sr-only"
            />
          </label>
        </div>
      )}

      {loading ? (
        <div className="skeleton h-16" />
      ) : items.length === 0 ? (
        <p className="text-xs text-slateMuted">No evidence photos attached yet.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {items.map(ev => (
            <div key={ev.id} className="border border-[#E3E5DF] rounded-lg overflow-hidden bg-white">
              <AuthImage url={ev.url} alt={ev.file_name} className="w-full h-28 object-cover" />
              <div className="p-2.5 text-xs">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-semibold text-charcoal capitalize">
                    {ev.evidence_type.replace('_', ' ')}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[#F5F5F0] text-[10px] font-bold">
                    v{ev.version_at_upload}
                  </span>
                </div>
                {ev.caption && <p className="text-slateMuted mt-0.5">{ev.caption}</p>}
                <p className="text-[10px] text-slateMuted mt-1">
                  {ev.uploaded_by} · {formatDateTime(ev.created_at)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
