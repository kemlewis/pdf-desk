function accessSignatures(mode, action) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('pdf-desk-signatures', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('signatures', { keyPath: 'id' })
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const database = open.result
      const transaction = database.transaction('signatures', mode)
      const request = action(transaction.objectStore('signatures'))
      transaction.oncomplete = () => { database.close(); resolve(request.result) }
      transaction.onabort = () => { database.close(); reject(transaction.error) }
    }
  })
}

export const readSignatures = () => accessSignatures('readonly', (store) => store.getAll())
export const writeSignature = (signature) => accessSignatures('readwrite', (store) => store.put(signature))
export const removeSignature = (id) => accessSignatures('readwrite', (store) => store.delete(id))
