// 运行数据单独存放，避免修改已有工作台数据库的版本。每次只加载当前项目。
// 发布器也会内嵌此函数，不能引用模块变量、服务端凭据或工作台 API。
export async function openStorage(key: string) {
  function valid(raw: unknown): raw is string {
    if (typeof raw !== 'string' || raw.length > 1048576 || new TextEncoder().encode(raw).length > 1048576)
      return false
    const items = JSON.parse(raw)
    return (
      Array.isArray(items) &&
      items.every(
        (item) =>
          Array.isArray(item) && item.length === 2 && item.every((value) => typeof value === 'string'),
      )
    )
  }

  let db: IDBDatabase | undefined
  let previous: string | undefined
  const close = () => db?.close()
  try {
    db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('mini-atoms-runtime', 1)
      request.onupgradeneeded = () => request.result.createObjectStore('states')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => resolve(request.result)
    })
    db.onversionchange = close
    const read = db.transaction('states').objectStore('states').get(key)
    previous = await new Promise<string | undefined>((resolve, reject) => {
      read.onsuccess = () => resolve(read.result)
      read.onerror = () => reject(read.error)
    })
    if (previous !== undefined && !valid(previous)) throw new Error('无法还原运行数据')
  } catch {
    // 读取失败时拒绝覆盖已有数据，沙箱仍可在内存中运行。
    close()
    return { initial: null, save: async (_value: string | null) => false, close }
  }

  const connection = db
  return {
    initial: previous ?? '[]',
    close,
    async save(value: string | null) {
      try {
        // null 仅由宿主删除项目时传入。应用的 clear() 写入空数组。
        if (value !== null && !valid(value)) return false
        const tx = connection.transaction('states', 'readwrite')
        const store = tx.objectStore('states')
        if (value === null) store.delete(key)
        else {
          // 比较和更新在同一事务中完成，避免旧标签页覆盖新数据。
          const current = store.get(key)
          current.onsuccess = () => {
            if (current.result !== previous) return tx.abort()
            store.put(value, key)
          }
        }
        return await new Promise<boolean>((resolve) => {
          tx.onabort = () => resolve(false)
          tx.oncomplete = () => {
            previous = value ?? undefined
            resolve(true)
          }
        })
      } catch {
        return false
      }
    },
  }
}

export async function previewStorage(projectId: string) {
  const store = await openStorage('preview:' + projectId)
  let active = false
  let pending: (() => void) | undefined
  let lastWrite = Promise.resolve()
  return {
    initial: store.initial,
    close: store.close,
    // 同一对象仓库的写事务按顺序执行。等待最后一笔事务提交后才能重新读取。
    settled: () => lastWrite,
    update(value: string, onError: () => void) {
      const write = () => {
        lastWrite = store.save(value).then((ok) => {
          if (!ok) onError()
        })
      }
      // 不让启动失败、取消或未保存的候选页面改写当前项目的数据。
      if (active) write()
      else pending = write
    },
    activate() {
      active = true
      pending?.()
      pending = undefined
    },
  }
}

export async function removePreviewStorage(projectId: string) {
  const store = await openStorage('preview:' + projectId)
  const removed = await store.save(null)
  store.close()
  if (!removed) throw new Error('项目源码已删除，但未能清除本地运行数据。')
}
