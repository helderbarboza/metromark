/**
 * Shared IndexedDB plumbing for the key-value stores (background media and
 * favicon glyphs). Each store keeps its own database name, store name, and
 * user-facing error messages; this module only owns the promise wrapping.
 */

/** Open a single-store database, creating the store on first use. */
export async function openKeyValueDb(
  dbName: string,
  storeName: string,
  blockedMessage: string,
  version = 1,
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, version)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName, { keyPath: 'key' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB is unavailable.'))
    request.onblocked = () => reject(new Error(blockedMessage))
  })
}

/** Resolve when a transaction completes; reject with `fallback` when it fails or aborts without an error. */
export async function transactionDone(tx: IDBTransaction, fallback: string): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error(fallback))
    tx.onabort = () => reject(tx.error ?? new Error(fallback))
  })
}
