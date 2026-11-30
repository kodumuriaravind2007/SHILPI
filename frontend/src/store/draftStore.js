import { create } from 'zustand'
import { get as idbGet, set as idbSet } from 'idb-keyval'

const DRAFT_KEY = 'shilpi-active-draft'
const QUEUE_KEY = 'shilpi-offline-queue'
const LEGACY_DRAFT_KEYS = ['scopesign-active-draft', 'sitesign-active-draft']
const LEGACY_QUEUE_KEYS = ['scopesign-offline-queue', 'sitesign-offline-queue']

/**
 * Offline persistence via IndexedDB:
 *  - activeDraft: unconfirmed drafts stay strictly private on device
 *  - offlineQueue: confirmed changes waiting for reconnect or recovery
 *    Tracks syncStatus ('queued' | 'syncing' | 'partial_created' | 'failed'),
 *    serverChangeId (for partial create/send recovery), lastError, and retryCount.
 */
export const useDraftStore = create((set, get) => ({
  activeDraft: null,
  offlineQueue: [],
  hydrated: false,
  lastSyncAt: null,

  hydrate: async () => {
    try {
      let [draft, queue] = await Promise.all([
        idbGet(DRAFT_KEY),
        idbGet(QUEUE_KEY),
      ])
      if (!draft) {
        for (const k of LEGACY_DRAFT_KEYS) {
          const legacyDraft = await idbGet(k)
          if (legacyDraft) {
            draft = legacyDraft
            await idbSet(DRAFT_KEY, legacyDraft)
            break
          }
        }
      }
      if (!Array.isArray(queue) || queue.length === 0) {
        for (const k of LEGACY_QUEUE_KEYS) {
          const legacyQueue = await idbGet(k)
          if (Array.isArray(legacyQueue) && legacyQueue.length > 0) {
            queue = legacyQueue
            await idbSet(QUEUE_KEY, legacyQueue)
            break
          }
        }
      }
      set({
        activeDraft: draft || null,
        offlineQueue: Array.isArray(queue) ? queue : [],
        hydrated: true,
      })
    } catch {
      set({ hydrated: true })
    }
  },

  saveActiveDraft: async (draftData) => {
    set({ activeDraft: draftData })
    try {
      await idbSet(DRAFT_KEY, draftData)
    } catch {}
  },

  clearActiveDraft: async () => {
    set({ activeDraft: null })
    try {
      await idbSet(DRAFT_KEY, null)
      for (const k of LEGACY_DRAFT_KEYS) {
        await idbSet(k, null)
      }
    } catch {}
  },

  enqueueConfirmedSend: async (item) => {
    const filtered = get().offlineQueue.filter(
      q => q.client_request_id !== item.client_request_id
    )
    const entry = {
      ...item,
      confirmed: true,
      syncStatus: item.syncStatus || 'queued',
      lastError: item.lastError || null,
      retryCount: item.retryCount || 0,
      serverChangeId: item.serverChangeId || null,
      queuedAt: item.queuedAt || new Date().toISOString(),
      lastAttemptAt: item.lastAttemptAt || null,
    }
    const queue = [entry, ...filtered]
    set({ offlineQueue: queue })
    try {
      await idbSet(QUEUE_KEY, queue)
    } catch {}
  },

  updateQueueItem: async (clientRequestId, patch) => {
    const queue = get().offlineQueue.map(q =>
      q.client_request_id === clientRequestId ? { ...q, ...patch } : q
    )
    set({ offlineQueue: queue })
    try {
      await idbSet(QUEUE_KEY, queue)
    } catch {}
  },

  cancelQueuedSend: async (clientRequestId) => {
    const target = get().offlineQueue.find(q => q.client_request_id === clientRequestId)
    const queue = get().offlineQueue.filter(q => q.client_request_id !== clientRequestId)
    set({ offlineQueue: queue })
    try {
      await idbSet(QUEUE_KEY, queue)
    } catch {}
    return target || null
  },

  removeFromQueue: async (clientRequestId) => {
    const queue = get().offlineQueue.filter(q => q.client_request_id !== clientRequestId)
    set({ offlineQueue: queue, lastSyncAt: new Date().toISOString() })
    try {
      await idbSet(QUEUE_KEY, queue)
    } catch {}
  },

  markSyncedTimestamp: () => {
    set({ lastSyncAt: new Date().toISOString() })
  },
}))
