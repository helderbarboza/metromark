const STORAGE_KEY = 'root-filter'
const ALL = 'all'

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined'
      ? null
      : localStorage
  }
  catch {
    return null
  }
}

export function loadRootFilter(): string {
  const store = storage()
  if (!store)
    return ALL
  try {
    const saved = store.getItem(STORAGE_KEY)
    return saved !== null && saved.length > 0
      ? saved
      : ALL
  }
  catch {
    return ALL
  }
}

export function saveRootFilter(id: string): void {
  const store = storage()
  if (!store)
    return
  try {
    store.setItem(STORAGE_KEY, id)
  }
  catch {
  }
}

export function resetRootFilter(): void {
  const store = storage()
  if (!store)
    return
  try {
    store.removeItem(STORAGE_KEY)
  }
  catch {
  }
}
