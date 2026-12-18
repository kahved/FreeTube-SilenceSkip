import { computed, markRaw, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { createMemoryHistory, createRouter, useRouter } from 'vue-router'
import store from '../store/index'
import { translateWindowTitle } from '../helpers/strings'
import { showToast } from '../helpers/utils'
import { current, idleMs, internalPath, limit, makeTab, move, restore, videoLabel, visit } from './session'
import { tabHistory } from './navigation'

const sessionKey = 'ft.openTabs.v1'
const blank = '/__tab_dispose'
const emptyPage = { render: () => null }

export function useWorkspace(tr) {
  const shell = useRouter()
  const home = '/' + store.getters.getLandingPage
  const initial = shell.currentRoute.value.fullPath
  const tabs = reactive([])
  const selected = ref('')
  const active = computed(() => tabs.find(t => t.id === selected.value))
  const mounted = computed(() => tabs.filter(t => t.router).sort((a, b) => a.id.localeCompare(b.id)))
  const closed = []
  // Capture the visible card title before navigating away from the feed.
  let hint
  const timers = new Map()
  const remember = computed(() => store.getters.getRememberHistory && store.getters.getRememberSearchHistory)
  const saveWindow = initial === home || initial === '/'
  let saveTimer
  let pending = Promise.resolve()
  let disposed = false

  function queue(fn) {
    pending = pending.then(() => !disposed && fn()).catch(error => console.error('Tab operation failed', error))
    return pending
  }

  function valid(path) {
    return internalPath(path) && shell.resolve(path).matched.length > 0
  }

  function video(tab) {
    return document.getElementById(tab.id)?.querySelector('video.player')
  }

  function checkpoint(tab) {
    if (!tab) return
    const page = current(tab)
    if (tab === active.value) page.y = window.scrollY
    const media = video(tab)
    if (media && Number.isFinite(media.duration) && media.readyState > 0) {
      page.time = media.ended ? 0 : Math.floor(media.currentTime)
    }
  }

  function persist() {
    clearTimeout(saveTimer)
    try {
      if (!remember.value) {
        localStorage.removeItem(sessionKey)
      } else if (saveWindow && tabs.length) {
        tabs.forEach(checkpoint)
        const pages = tabs.map(tab => {
          const { path, time, y } = current(tab)
          return { path, time, y }
        })
        localStorage.setItem(sessionKey, JSON.stringify({ pages, index: tabs.indexOf(active.value) }))
      }
    } catch (error) {
      console.warn('Cannot save open tabs', error)
    }
  }

  function scheduleSave() {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(persist, 500)
  }

  function label(tab) {
    return pageLabel(current(tab))
  }

  function pageLabel(page) {
    const video = videoLabel(page.path, page.title, 'Video')
    if (video) return video
    if (page.title) return page.title
    const translated = translateWindowTitle(shell.resolve(page.path).meta.title)
    if (translated) return translated
    const name = page.path.split('?')[0].split('/').pop() || 'FreeTube'
    try {
      return decodeURIComponent(name)
    } catch {
      return name
    }
  }

  function updateHistory() {
    const tab = active.value
    if (!tab) return
    tabHistory.value = tab.pages.map((page, i) => ({
      value: i - tab.index, label: pageLabel(page), active: i === tab.index
    })).reverse()
  }

  async function mirror(tab) {
    if (tab !== active.value) return
    const page = current(tab)
    const y = page.y
    const firstTitle = label(tab)
    if (shell.currentRoute.value.fullPath !== page.path) await shell.replace(page.path)
    if (active.value !== tab || page !== current(tab)) return
    store.commit('setAppTitle', page.title ? label(tab) : firstTitle)
    updateHistory()
    scheduleSave()
    await nextTick()
    if (active.value === tab) {
      window.scrollTo(0, y)
      const item = document.getElementById('strip-' + tab.id)
      if (item) {
        const rail = item.parentElement
        const bounds = rail.getBoundingClientRect()
        const box = item.getBoundingClientRect()
        if (box.left < bounds.left) rail.scrollLeft += box.left - bounds.left
        else if (box.right > bounds.right) rail.scrollLeft += box.right - bounds.right
      }
    }
  }

  // Routes are isolated. Switching tabs never navigates the previous player's router.
  async function mount(tab) {
    const history = createMemoryHistory('#')
    const router = createRouter({
      history,
      routes: [...shell.options.routes, { path: blank, component: emptyPage }]
    })
    const page = current(tab)
    const target = router.resolve(page.path)
    if (page.time && target.path.startsWith('/watch/')) {
      target.query.oneTimeTimestamp = String(page.time)
    }
    await router.replace({ path: target.path, query: target.query, hash: target.hash })
    let replacing = false
    // The bounded page list owns Back/Forward, so do not keep a second stack.
    const replace = history.replace.bind(history)
    history.push = replace
    history.replace = (...args) => {
      replacing = true
      replace(...args)
    }
    router.beforeEach(() => {
      checkpoint(tab)
    })
    router.afterEach((to, from, failure) => {
      if (failure || to.path === blank) return
      if (tab.destination != null) {
        tab.index = tab.destination
      } else {
        const previous = current(tab)
        visit(tab, to.fullPath, replacing)
        if (to.path.startsWith('/watch/') && !current(tab).title) {
          const sameVideo = previous.path.split('?')[0] === to.path
          current(tab).title = sameVideo ? previous.title : hintedTitle(to.path)
        }
      }
      replacing = false
      tab.resume = false
      if (tab === active.value) {
        pauseOthers(tab)
        mirror(tab)
      }
    })
    router.go = offset => queue(() => travel(tab, offset))
    router.back = () => router.go(-1)
    router.forward = () => router.go(1)
    tab.router = markRaw(router)
  }

  async function travel(tab, offset) {
    const i = tab.index + offset
    if (!tab.pages[i] || !offset || tab !== active.value) return
    tab.destination = i
    try {
      await tab.router.replace(tab.pages[i].path)
    } finally {
      delete tab.destination
    }
  }

  async function release(tab) {
    clearTimeout(timers.get(tab.id))
    timers.delete(tab.id)
    if (!tab.router) return
    checkpoint(tab)
    // Navigate away before unmount to await Watch.beforeRouteLeave / Shaka.destroy.
    const failure = await tab.router.replace(blank)
    if (failure) throw new Error('Could not leave the current tab', { cause: failure })
    tab.router.options.history.destroy()
    tab.playing = false
    tab.router = null
    await nextTick()
  }

  function idle(tab) {
    clearTimeout(timers.get(tab.id))
    timers.set(tab.id, setTimeout(() => queue(async () => {
      if (tab === active.value || !tabs.includes(tab)) return
      if (tab.playing && video(tab)?.paused === false) idle(tab)
      else await release(tab)
    }), idleMs))
  }

  function pauseOthers(tab) {
    if (!current(tab).path.startsWith('/watch/')) return
    for (const other of tabs) {
      if (other === tab) continue
      const media = video(other)
      if (media && !media.paused) {
        other.resume = true
        media.pause()
      }
    }
  }

  function mediaEvent(event) {
    const tab = tabs.find(t => t.id === event.target.closest('[data-tab-pane]')?.id)
    if (!tab || !event.target.matches('video.player')) return
    tab.playing = event.type === 'play'
    if (!tab.playing) return
    if (tab !== active.value && current(active.value).path.startsWith('/watch/')) {
      event.target.pause()
      return
    }
    pauseOthers(tab)
  }

  async function select(tab) {
    if (!tabs.includes(tab) || active.value === tab) return
    const old = active.value
    if (old) {
      checkpoint(old)
      idle(old)
    }
    clearTimeout(timers.get(tab.id))
    timers.delete(tab.id)
    pauseOthers(tab)
    selected.value = tab.id
    if (!tab.router) await mount(tab)
    await mirror(tab)
    if (tab.resume) {
      tab.resume = false
      video(tab)?.play().catch(() => {})
    }
  }

  async function add(path = home, background = false, title = '', existing) {
    if (tabs.length >= limit) {
      showToast(tr('Tab limit reached (20)', 'Sekme sınırına ulaşıldı (20)'))
      return
    }
    if (!valid(path)) return
    tabs.push(existing ?? makeTab(path, title || hintedTitle(path)))
    if (!background) await select(tabs.at(-1))
    scheduleSave()
  }

  async function close(group) {
    const removing = tabs.filter(t => group.includes(t))
    if (!removing.length) return
    const index = tabs.indexOf(active.value)
    const remaining = tabs.filter(t => !removing.includes(t))
    if (removing.includes(active.value)) {
      checkpoint(active.value)
      if (!remaining.length) {
        tabs.push(makeTab(home))
        remaining.push(tabs.at(-1))
      }
      await select(remaining[Math.min(index, remaining.length - 1)])
    }
    for (const tab of removing) {
      await release(tab)
      tabs.splice(tabs.indexOf(tab), 1)
      closed.push(tab)
      if (closed.length > limit) closed.shift()
    }
    scheduleSave()
  }

  async function command({ action, tab = active.value, path, title, background, offset, id }) {
    if (action === 'open') return add(path, background, title)
    if (action === 'reopen' && closed.length && tabs.length < limit) {
      const previous = closed.pop()
      return add(current(previous).path, false, '', previous)
    }
    if (!tab || !tabs.includes(tab)) return
    switch (action) {
      case 'select': return select(tab)
      case 'go': return travel(tab, offset)
      case 'close': return close([tab])
      case 'others': return close(tabs.filter(t => t !== tab))
      case 'right': return close(tabs.slice(tabs.indexOf(tab) + 1))
      case 'duplicate':
        checkpoint(tab)
        return add(current(tab).path, false, '', { ...makeTab(current(tab).path), pages: [{ ...current(tab) }] })
      case 'refresh':
        await release(tab)
        if (tab === active.value) {
          await mount(tab)
          await mirror(tab)
        }
        break
      case 'move':
        move(tabs, id, tab.id)
        scheduleSave()
        break
    }
  }

  function run(action, tab, options = {}) {
    return queue(() => command({ action, tab, ...options }))
  }

  function external(event) {
    queue(() => command(event.detail))
  }

  function hintedTitle(path) {
    if (hint?.path === path.split('?')[0] && performance.now() < hint.expires) return hint.title
    return ''
  }

  function click(event) {
    if (event.button === 3 || event.button === 4) {
      event.preventDefault()
      run('go', active.value, { offset: event.button === 3 ? -1 : 1 })
      return
    }
    const anchor = event.target.closest('a[href]')
    if (!anchor || anchor.href.split('#')[0] !== location.href.split('#')[0]) return
    const path = anchor.hash.slice(1)
    if (!internalPath(path)) return
    const card = anchor.closest('.ft-list-video')
    const title = (card?.querySelector('.h3Title')?.textContent || anchor.textContent || anchor.title || '').trim()
    if (path.startsWith('/watch/')) {
      hint = { path: path.split('?')[0], title: videoLabel(path, title, ''), expires: performance.now() + 30000 }
    }
    if (event.button !== 1 && !(event.button === 0 && (event.ctrlKey || event.metaKey))) return
    if (!valid(path)) return
    event.preventDefault()
    event.stopPropagation()
    run('open', null, { path, background: !event.shiftKey, title })
  }

  function shortcut(event) {
    if (!event.ctrlKey && !event.metaKey) return
    const key = event.key.toLowerCase()
    let action
    let tab
    if (key === 't') action = event.shiftKey ? 'reopen' : 'open'
    else if (key === 'w' && !event.shiftKey) action = 'close'
    else if (key === 'tab') {
      action = 'select'
      tab = tabs[(tabs.indexOf(active.value) + (event.shiftKey ? -1 : 1) + tabs.length) % tabs.length]
    } else if (/^[1-9]$/.test(key)) {
      action = 'select'
      tab = key === '9' ? tabs.at(-1) : tabs[Number(key) - 1]
      if (!tab) return
    } else return
    event.preventDefault()
    event.stopPropagation()
    run(action, tab)
  }

  function titleFor(tab, title) {
    if (!title) return
    current(tab).title = title
    if (tab === active.value) {
      store.commit('setAppTitle', title)
      updateHistory()
    }
  }

  const listeners = { 'ft-tab-command': external, click, contextmenu: click, auxclick: click, keydown: shortcut, pagehide: persist }
  const scroll = shell.options.scrollBehavior
  let unsubscribe
  onMounted(() => {
    shell.options.scrollBehavior = undefined
    unsubscribe = shell.afterEach((to, from, failure) => {
      const tab = active.value
      if (!failure && tab?.router && current(tab).path !== to.fullPath) {
        queue(() => tab.router?.push(to.fullPath))
      }
    })
    for (const [type, fn] of Object.entries(listeners)) window.addEventListener(type, fn, true)
    queue(async () => {
      if (saveWindow && remember.value) {
        let raw
        try {
          raw = localStorage.getItem(sessionKey)
        } catch (error) {
          console.warn('Cannot read open tabs', error)
        }
        const data = restore(raw, valid)
        if (data.active) {
          tabs.push(...data.tabs)
          return select(tabs.find(t => t.id === data.active.id))
        }
      }
      await add(valid(initial) && initial !== '/' ? initial : home)
    })
  })
  watch(remember, enabled => {
    if (!enabled) closed.length = 0
    persist()
  }, { immediate: true })
  watch(() => store.getters.getAppTitle, title => {
    if (active.value && title && !current(active.value).path.startsWith('/watch/')) {
      current(active.value).title = title
      updateHistory()
    }
  })
  onBeforeUnmount(() => {
    disposed = true
    persist()
    unsubscribe?.()
    shell.options.scrollBehavior = scroll
    for (const [type, fn] of Object.entries(listeners)) window.removeEventListener(type, fn, true)
    timers.forEach(clearTimeout)
    tabHistory.value = null
  })
  return { tabs, mounted, selected, label, run, mediaEvent, titleFor }
}
