// Keep the navigation model independent of Vue and of live media resources.
export const limit = 20
export const idleMs = 15 * 60 * 1000

export function entry(path, title = '') {
  return { path, title, y: 0, time: 0 }
}

export function makeTab(path, title) {
  return { id: crypto.randomUUID(), pages: [entry(path, title)], index: 0 }
}

export function current(tab) {
  return tab.pages[tab.index]
}

export function visit(tab, path, replace = false) {
  if (current(tab).path === path) return
  if (replace) {
    tab.pages[tab.index] = entry(path)
  } else {
    tab.pages.splice(tab.index + 1, Infinity, entry(path))
    if (tab.pages.length > 100) tab.pages.shift()
    tab.index = tab.pages.length - 1
  }
}

export function move(tabs, from, to) {
  const start = tabs.findIndex(tab => tab.id === from)
  const end = tabs.findIndex(tab => tab.id === to)
  if (start >= 0 && end >= 0 && start !== end) {
    tabs.splice(end, 0, ...tabs.splice(start, 1))
  }
}

export function internalPath(path) {
  return typeof path === 'string' && /^\/(?!\/)/.test(path) && !path.includes('\\')
}

// Persist open pages only. Never write closed tabs or navigation stacks to disk.
export function restore(raw, valid) {
  try {
    const { pages, index } = JSON.parse(raw)
    const tabs = []
    let active
    for (const [i, page] of pages.slice(0, limit).entries()) {
      if (!internalPath(page?.path) || !valid(page.path)) continue
      const tab = makeTab(page.path)
      for (const key of ['time', 'y']) {
        if (Number.isFinite(page[key]) && page[key] > 0) current(tab)[key] = page[key]
      }
      tabs.push(tab)
      if (index === i) active = tab
    }
    return { tabs, active: active ?? tabs[0] }
  } catch {
    return { tabs: [] }
  }
}

export function videoLabel(path, title, fallback) {
  const id = path.match(/^\/watch\/([^?#/]+)/)?.[1]
  if (!id) return null
  const text = title?.replaceAll(/\s+/g, ' ').trim()
  return text && text !== id && !/^https?:\/\//i.test(text) ? text : fallback
}
