const STORAGE_KEY = 'last-location'
const LEGACY_STORAGE_KEY = 'root-filter'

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

export function loadLastLocation(): string {
  const store = storage()
  if (!store)
    return ''
  try {
    const saved = store.getItem(STORAGE_KEY)
    const legacy = store.getItem(LEGACY_STORAGE_KEY)
    if (legacy !== null)
      store.removeItem(LEGACY_STORAGE_KEY)
    if (saved !== null && saved.length > 0)
      return saved
    return legacy !== null && legacy !== 'all' && legacy.length > 0
      ? legacy
      : ''
  }
  catch {
    return ''
  }
}

export function saveLastLocation(id: string): void {
  const store = storage()
  if (!store || id.length === 0)
    return
  try {
    store.setItem(STORAGE_KEY, id)
  }
  catch {
  }
}

export function resetLastLocation(): void {
  const store = storage()
  if (!store)
    return
  try {
    store.removeItem(STORAGE_KEY)
    store.removeItem(LEGACY_STORAGE_KEY)
  }
  catch {
  }
}
