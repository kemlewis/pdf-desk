const workspaceKey = 'pdf-desk-workspace'
const recoveryPreference = 'pdf-desk-recovery'
const databaseName = 'pdf-desk-recovery'

export function readRecoveryPreference() {
  try {
    return sessionStorage.getItem(recoveryPreference) !== 'off'
  } catch {
    return false
  }
}

export function writeRecoveryPreference(enabled) {
  sessionStorage.setItem(recoveryPreference, enabled ? 'on' : 'off')
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = resolve
    transaction.onabort = () => reject(transaction.error ?? new Error('Recovery transaction aborted'))
  })
}

function openDatabase() {
  const request = indexedDB.open(databaseName, 1)
  request.onupgradeneeded = () => {
    const database = request.result
    database.createObjectStore('workspaces')
    const files = database.createObjectStore('files')
    files.createIndex('workspace', 'workspace')
  }
  return requestResult(request)
}

async function claimWorkspace(id) {
  if (!navigator.locks) return { acquired: true, release: () => {} }
  let release
  const held = new Promise((resolve) => { release = resolve })
  const acquired = await new Promise((resolve) => {
    navigator.locks.request(`pdf-desk-recovery:${id}`, { ifAvailable: true }, (lock) => {
      resolve(Boolean(lock))
      return lock ? held : undefined
    }).catch(() => resolve(true))
  })
  return { acquired, release }
}

export async function openRecoveryStore() {
  const existingId = sessionStorage.getItem(workspaceKey)
  let id = existingId ?? crypto.randomUUID()
  let claim = await claimWorkspace(id)
  if (!claim.acquired) {
    id = crypto.randomUUID()
    claim = await claimWorkspace(id)
  }
  let database
  try {
    sessionStorage.setItem(workspaceKey, id)
    database = await openDatabase()
  } catch (error) {
    claim.release()
    throw error
  }
  database.onversionchange = () => database.close()
  const readId = existingId ?? id
  let savedFiles = new Set()

  return {
    async read() {
      const tx = database.transaction(['workspaces', 'files'])
      const done = transactionDone(tx)
      const [workspace, records] = await Promise.all([
        requestResult(tx.objectStore('workspaces').get(readId)),
        requestResult(tx.objectStore('files').index('workspace').getAll(readId)),
        done,
      ])
      if (id === readId) savedFiles = new Set(records.map((record) => record.id))
      return workspace ? { ...workspace, files: new Map(records.map((record) => [record.id, record.file])) } : null
    },
    async write(workspace, files) {
      const tx = database.transaction(['workspaces', 'files'], 'readwrite')
      const done = transactionDone(tx)
      const fileStore = tx.objectStore('files')
      for (const [fileId, file] of files) {
        if (!savedFiles.has(fileId)) fileStore.put({ workspace: id, id: fileId, file }, [id, fileId])
      }
      for (const fileId of savedFiles) if (!files.has(fileId)) fileStore.delete([id, fileId])
      if (workspace) tx.objectStore('workspaces').put(workspace, id)
      else tx.objectStore('workspaces').delete(id)
      await done
      savedFiles = new Set(files.keys())
    },
    close() {
      database.close()
      claim.release()
    },
  }
}

function mapHistory(history, mapSource) {
  const blocks = new WeakMap()
  const pages = new WeakMap()
  function mapBlock(block) {
    if (!blocks.has(block)) {
      const mapped = block.pages.map((page) => {
        if (!pages.has(page)) pages.set(page, { ...page, source: mapSource(page.source) })
        return pages.get(page)
      })
      blocks.set(block, { ...block, pages: mapped })
    }
    return blocks.get(block)
  }
  function mapSnapshot(snapshot) {
    return { ...snapshot, blocks: snapshot.blocks.map(mapBlock), sources: snapshot.sources.map(mapSource) }
  }
  return {
    past: history.past.map(mapSnapshot),
    current: mapSnapshot(history.current),
    future: history.future.map(mapSnapshot),
  }
}

export function encodeRecovery(history, view) {
  const files = new Map()
  const snapshot = mapHistory(history, (source) => {
    const { name, type, lastModified } = source.file
    if (!files.has(source.id)) files.set(source.id, { blob: source.file, name, type, lastModified })
    return source.id
  })
  return { workspace: { history: snapshot, view }, files }
}

export async function decodeRecovery({ history, view, files }, loadSource) {
  const sources = new Map()
  try {
    for (const [id, { blob, name, type, lastModified }] of files) {
      const file = new File([blob], name, { type, lastModified })
      sources.set(id, { ...await loadSource(file), id })
    }
    const restored = mapHistory(history, (id) => {
      if (!sources.has(id)) throw new Error('A recovery source is missing')
      return sources.get(id)
    })
    return { history: restored, view }
  } catch (error) {
    await Promise.allSettled([...sources.values()].map((source) => source.task.destroy()))
    throw error
  }
}
