// 在应用执行前同步恢复键值对，保持旧应用使用的 Storage 方法和脚本行号。
// 沙箱只向绑定的宿主提交本项目的值，不接触宿主的存储键或其他项目。
export const sandboxStorage = `((initial, id, target) => {
  const notify = () => window.dispatchEvent(new Event('mini-atoms-storage-error'));
  if (initial === null) window.addEventListener('load', notify, { once: true });
  window.addEventListener('message', event => {
    if (event.source === parent && event.data?.id === id && event.data.type === 'storage-error') notify();
  });
  for (const name of ['localStorage', 'sessionStorage']) {
    const persistent = name === 'localStorage';
    const entries = new Map(persistent && initial ? JSON.parse(initial) : []);
    function save() {
      if (!persistent) return;
      const message = JSON.stringify([...entries]);
      if (initial === null || message.length > 1048576) {
        notify();
        return;
      }
      parent.postMessage({ id, type: 'storage', message }, target);
    }
    const storage = {
      get length() { return entries.size; },
      key(index) { return Array.from(entries.keys())[index >>> 0] ?? null; },
      getItem(key) { return entries.get(String(key)) ?? null; },
      setItem(key, value) {
        key = String(key);
        value = String(value);
        if (entries.get(key) === value) return;
        entries.set(key, value);
        save();
      },
      removeItem(key) { if (entries.delete(String(key))) save(); },
      clear() { entries.clear(); save(); }
    };
    Reflect.defineProperty(window, name, { value: storage, enumerable: true, configurable: true });
  }
})`

// 发布页通过脚本属性传入当前访客的初始值，静态文件中不包含访客数据。
export const publishedStorage = `${sandboxStorage}(...JSON.parse(decodeURIComponent(document.currentScript.dataset.context)));`
