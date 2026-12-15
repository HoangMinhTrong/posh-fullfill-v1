// Bộ dựng môi trường giả cho kiểm thử: nạp script extension vào vm với chrome/document/location giả.
const fs = require('fs')
const path = require('path')
const vm = require('vm')

const EXT = path.join(__dirname, '..', 'extension')

// chrome.storage giả (bộ nhớ trong)
function fakeChrome(store = {}, extra = {}) {
  const listeners = { changed: [], message: [], determine: [], dlChanged: [], clicked: [], startup: [], installed: [] }
  const chrome = {
    _store: store,
    _listeners: listeners,
    _downloads: [],
    _badge: {},
    runtime: {
      id: 'ext-test',
      getManifest: () => JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8')),
      getURL: (p) => 'chrome-extension://ext-test/' + p,
      getPlatformInfo: async () => ({ os: 'mac' }),
      sendMessage: async () => ({}),
      onMessage: { addListener: (f) => listeners.message.push(f) },
      onStartup: { addListener: (f) => listeners.startup.push(f) },
      onInstalled: { addListener: (f) => listeners.installed.push(f) },
    },
    storage: {
      local: {
        get: async (k) => {
          const o = {}
          for (const x of k == null ? Object.keys(store) : [].concat(k)) if (x in store) o[x] = JSON.parse(JSON.stringify(store[x]))
          return o
        },
        remove: async (k) => { for (const x of [].concat(k)) delete store[x] },
        set: async (o) => {
          Object.assign(store, JSON.parse(JSON.stringify(o)))
          for (const f of listeners.changed) f(Object.fromEntries(Object.keys(o).map((k) => [k, { newValue: o[k] }])))
        },
      },
      onChanged: { addListener: (f) => listeners.changed.push(f) },
    },
    downloads: {
      download: async (o) => { chrome._downloads.push(o); return chrome._downloads.length },
      search: async () => [],
      onDeterminingFilename: { addListener: (f) => listeners.determine.push(f) },
      onChanged: { addListener: (f) => listeners.dlChanged.push(f) },
    },
    action: {
      onClicked: { addListener: (f) => listeners.clicked.push(f) },
      setBadgeText: async (o) => { chrome._badge.text = o.text },
      setBadgeBackgroundColor: async (o) => { chrome._badge.color = o.color },
      setTitle: async (o) => { chrome._badge.title = o.title },
    },
    tabs: { query: async () => [], create: async (o) => ({ id: 1, ...o }), update: async () => {}, remove: async () => {}, sendMessage: async () => {}, get: async () => null },
    windows: { update: async () => {}, create: async (o) => { chrome._win = o; return { id: 900, tabs: [{ id: 901 }], ...o } }, getLastFocused: async () => null, get: async () => null, getAll: async () => [] },
    alarms: { _a: {}, get: async (n) => chrome.alarms._a[n], create: (n, o) => { chrome.alarms._a[n] = o }, onAlarm: { addListener: (f) => listeners.alarm = f } },
    scripting: { executeScript: async () => [{ result: '' }] },
    ...extra,
  }
  return chrome
}

// phần tử DOM giả tối thiểu (đủ cho feedComments / txt / querySelector theo thuộc tính href)
function el({ text = '', links = [] } = {}) {
  const anchors = links.map((href) => ({ getAttribute: (n) => (n === 'href' ? href : null) }))
  return {
    innerText: text,
    textContent: text,
    querySelector(sel) {
      const m = sel.match(/a\[href(\*|\^)="([^"]+)"\]/)
      if (!m) return null
      return anchors.find((a) => (m[1] === '*' ? a.getAttribute('href').includes(m[2]) : a.getAttribute('href').startsWith(m[2]))) || null
    },
  }
}

function decodeEntities(s) {
  return s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
}

function fakeDocument(items = []) {
  return {
    _items: items,
    documentElement: { dataset: {} },
    body: { appendChild() {}, scrollHeight: 0 },
    querySelector: (sel) => (sel === '.news-feed__item' ? items[0] || null : null),
    querySelectorAll: (sel) => (sel === '.news-feed__item' ? items : []),
    getElementById: () => null,
    createElement: () => {
      const o = { _v: '', style: {} }
      Object.defineProperty(o, 'innerHTML', { set(v) { o._v = decodeEntities(v) } })
      Object.defineProperty(o, 'value', { get() { return o._v } })
      return o
    },
  }
}

// nạp các content script vào một ngữ cảnh "trang"
function loadPage(files, { store = {}, items = [], fetchImpl, href = 'https://poshmark.com/news/comment', doc, session = {} } = {}) {
  const chrome = fakeChrome(store)
  const u = new URL(href)
  const ctx = {
    chrome,
    console,
    document: doc || fakeDocument(items),
    sessionStorage: { getItem: (k) => (k in session ? session[k] : null), setItem: (k, v) => { session[k] = String(v) } },
    scrollBy: () => {},
    location: { href, pathname: u.pathname, hash: u.hash },
    fetch: fetchImpl || (async () => ({ ok: true, url: href, text: async () => '' })),
    setTimeout: (f, ms) => setTimeout(f, Math.min(ms, 5)),
    setInterval: () => 0,
    clearTimeout,
    URL,
    Date,
    Math,
    JSON,
    Promise,
    HTMLTextAreaElement: function () {},
    Event: function () {},
    scrollTo: () => {},
  }
  ctx.window = ctx
  vm.createContext(ctx)
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(EXT, f), 'utf8'), ctx, { filename: f })
  return ctx
}

// nạp background.js (service worker) với importScripts
function loadBackground(store = {}) {
  const chrome = fakeChrome(store)
  const ctx = { chrome, console, setTimeout, clearTimeout, setInterval: (f, ms) => { const t = setInterval(f, ms); t.unref?.(); return t }, clearInterval, Intl, URL, Date, Math, JSON, Promise, btoa, unescape, encodeURIComponent }
  ctx.self = ctx
  ctx.importScripts = (...fs_) => { for (const f of fs_) vm.runInContext(fs.readFileSync(path.join(EXT, f), 'utf8'), ctx, { filename: f }) }
  vm.createContext(ctx)
  vm.runInContext(fs.readFileSync(path.join(EXT, 'background.js'), 'utf8'), ctx, { filename: 'background.js' })
  ctx.__eval = (code) => vm.runInContext(code, ctx) // đọc hằng/hàm top-level (const không gắn vào global)
  return ctx
}

const flush = () => new Promise((r) => setTimeout(r, 30))

module.exports = { EXT, fakeChrome, el, loadPage, loadBackground, flush }
