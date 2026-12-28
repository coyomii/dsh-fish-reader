import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const fixtures = path.join(here, 'fixtures')

let captured
globalThis.window = {
  __ModuleLoader__: {
    load(definition) {
      captured = definition
    },
  },
}

const fakeReact = {
  Fragment: Symbol('Fragment'),
  createElement() {},
  useCallback(fn) { return fn },
  useState(value) { return [value, () => {}] },
  useRef(value) { return { current: value } },
  useEffect() {},
  useLayoutEffect() {},
  useSyncExternalStore() {},
}

await import(pathToFileURL(path.join(here, '..', 'client.js')).href)
const plugin = captured.factory((name) => {
  if (name === 'react') return fakeReact
  throw new Error(`unexpected module: ${name}`)
})
const core = plugin.__core

const simplified = '第一章 测试\n这是一段用于编码检测的中文文本。\nHello world 12345\n'
const traditional = '第一章 測試\n這是一段用於編碼檢測的中文文本。\nHello world 12345\n'

function bytesOf(name) {
  return new Uint8Array(fs.readFileSync(path.join(fixtures, name)))
}

function decodeStream(bytes, encoding, chunkSize) {
  const decoder = core.createStreamDecoder(encoding)
  const parts = []
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const end = Math.min(offset + chunkSize, bytes.length)
    parts.push(decoder.decode(bytes.subarray(offset, end), end >= bytes.length))
  }
  return parts.join('')
}

test('normalizeText strips BOM and normalizes newlines', () => {
  assert.equal(core.normalizeText('\uFEFFa\r\nb\rc\u0000'), 'a\nb\nc')
})

test('isReadableText rejects binary-looking samples', () => {
  assert.equal(core.isReadableText('第一章 测试\nHello world'), true)
  assert.equal(core.isReadableText('\uFFFD'.repeat(10) + 'abc'), false)
  assert.equal(core.isReadableText('\u0001\u0002\u0003abc'), false)
  assert.equal(core.isReadableText('   \n\t'), false)
})

test('readPage stops at newline and maximum length', () => {
  const text = 'abc\ndefgh\nij'
  const p1 = core.readPage(text, 0, 3, false)
  assert.equal(p1.text, 'abc')
  assert.equal(p1.start, 0)
  assert.equal(p1.rawEnd, 3)
  const p2 = core.readPage(text, p1.rawEnd, 3, false)
  assert.equal(p2.text, 'def')
  assert.equal(p2.start, 4)
  const p3 = core.readPage(text, p2.rawEnd, 3, false)
  assert.equal(p3.text, 'gh')
  const p4 = core.readPage(text, p3.rawEnd, 3, false)
  assert.equal(p4.text, 'ij')
  assert.equal(p4.atEnd, true)
})

test('trimNextLine removes surrounding whitespace but keeps the cursor moving', () => {
  const text = '  abc  \ndef'
  const page = core.readPage(text, 0, 10, true)
  assert.equal(page.text, 'abc')
  assert.equal(page.lead, 2)
  assert.equal(page.rawEnd, 7)
  const next = core.readPage(text, page.rawEnd, 10, true)
  assert.equal(next.text, 'def')
})

test('fitPage advances by exactly the displayed characters when width shrinks', () => {
  const text = 'abcdefghij'
  let cursor = 0
  let shown = ''
  for (const fit of [4, 3, 5]) {
    const page = core.readPage(text, cursor, 10, false)
    const fitted = core.fitPage(page, text.length, fit, false)
    shown += fitted.text
    cursor = fitted.advance
  }
  assert.equal(shown, text)
  assert.equal(cursor, text.length)
})

test('fitPage trims leading whitespace without losing content', () => {
  const text = '   abcdef'
  const base = core.readPage(text, 0, 10, true)
  const first = core.fitPage(base, text.length, 3, true)
  assert.equal(first.text, 'abc')
  assert.equal(first.advance, 6)
  const second = core.fitPage(core.readPage(text, first.advance, 10, true), text.length, 10, true)
  assert.equal(second.text, 'def')
  assert.equal(second.advance, text.length)
})

test('previousPageStart walks back one segment at a time', () => {
  const text = 'a'.repeat(100)
  assert.equal(core.previousPageStart(text, 50, 30), 30)
  assert.equal(core.previousPageStart(text, 30, 30), 0)
  assert.equal(core.previousPageStart('abc\ndef', 4, 10), 0)
})

test('lastPageStart and 100 percent land on the last visible segment', () => {
  const text = 'a'.repeat(100)
  assert.equal(core.lastPageStart(text, 30), 90)
  assert.equal(core.jumpPercent(text, 100, 30, false), 90)
  assert.equal(core.jumpPercent(text, 0, 30, false), 0)
  const withTrailing = 'abc\n\n  \n'
  assert.equal(core.lastPageStart(withTrailing, 30), 0)
  assert.equal(core.readPage(withTrailing, 0, 30, false).text, 'abc')
})

test('percent parsing accepts decimals and rejects out-of-range values', () => {
  assert.deepEqual(core.parsePercent('12'), null)
  assert.deepEqual(core.parsePercent('12%'), { value: 12 })
  assert.deepEqual(core.parsePercent('12.5%'), { value: 12.5 })
  assert.deepEqual(core.parsePercent('100%'), { value: 100 })
  assert.deepEqual(core.parsePercent('101%'), { invalid: true })
  assert.deepEqual(core.parsePercent('abc'), null)
})

test('searchForward matches across page boundaries', () => {
  const text = 'abc\ndefgh\nij'
  assert.equal(core.searchForward(text, 'def', 0), 4)
  assert.equal(core.searchForward(text, 'ghij', 0), -1) // newline is between
  assert.equal(core.searchForward(text, 'efg', 0), 5)
  assert.equal(core.searchForward(text, 'def', 5), -1)
})

test('searchBackward finds the previous occurrence without wrapping', () => {
  const text = 'abc abc abc'
  assert.equal(core.searchBackward(text, 'abc', 10), 8)
  assert.equal(core.searchBackward(text, 'abc', 7), 4)
  assert.equal(core.searchBackward(text, 'abc', 3), 0)
  assert.equal(core.searchBackward(text, 'abc', 0), 0)
  assert.equal(core.searchBackward(text, 'zzz', 10), -1)
})

test('regex search matches lengths, direction and invalid patterns', () => {
  const text = 'abc 123 def 456'
  assert.deepEqual(core.findSearchMatch(text, '\\d+', 0, 'next', true), { index: 4, length: 3 })
  assert.deepEqual(core.findSearchMatch(text, '\\d+', 5, 'next', true), { index: 5, length: 2 })
  assert.deepEqual(core.findSearchMatch(text, '\\d+', 7, 'next', true), { index: 12, length: 3 })
  assert.deepEqual(core.findSearchMatch(text, '\\d+', 11, 'prev', true), { index: 4, length: 3 })
  assert.deepEqual(core.findSearchMatch(text, '^', 0, 'next', true), { index: 0, length: 0 })
  const invalid = core.findSearchMatch(text, '[', 0, 'next', true)
  assert.equal(invalid.index, -1)
  assert.ok(invalid.error)
  assert.deepEqual(core.findSearchMatch('abc abc', 'abc', 4, 'next', false), { index: 4, length: 3 })
})

test('collectSearchMatches counts literal and regex matches with a cap', () => {
  const literal = core.collectSearchMatches('abc abc abc', 'abc', false, 20)
  assert.deepEqual(literal.matches, [
    { index: 0, length: 3 },
    { index: 4, length: 3 },
    { index: 8, length: 3 },
  ])
  assert.equal(literal.truncated, false)

  const regex = core.collectSearchMatches('abc 123 def 456', '\\d+', true, 20)
  assert.deepEqual(regex.matches, [
    { index: 4, length: 3 },
    { index: 12, length: 3 },
  ])
  assert.equal(regex.truncated, false)

  const capped = core.collectSearchMatches('aaaa', 'a', false, 2)
  assert.equal(capped.matches.length, 2)
  assert.equal(capped.truncated, true)

  const invalid = core.collectSearchMatches('abc', '[', true, 20)
  assert.ok(invalid.error)
  assert.equal(invalid.matches.length, 0)
})

test('detects and decodes UTF-8, UTF-16, UTF-32, GB18030 and Big5', () => {
  const cases = [
    ['sample-utf8.txt', 'UTF-8', simplified],
    ['sample-gb18030.txt', 'GB18030', simplified],
    ['sample-big5.txt', 'Big5', traditional],
    ['sample-utf16le-bom.txt', 'UTF-16 LE', simplified],
    ['sample-utf16be-bom.txt', 'UTF-16 BE', simplified],
    ['sample-utf32le-bom.txt', 'UTF-32 LE', simplified],
    ['sample-utf32be-bom.txt', 'UTF-32 BE', simplified],
  ]
  for (const [file, label, expected] of cases) {
    const bytes = bytesOf(file)
    const encoding = core.detectEncoding(bytes)
    assert.equal(encoding.label, label, `${file} label`)
    const decoded = core.decodeAll(bytes, encoding)
    assert.equal(core.normalizeText(decoded), expected, `${file} text`)
  }
})

test('stream decoding survives arbitrary chunk boundaries', () => {
  for (const [file, label] of [
    ['sample-utf8.txt', 'UTF-8'],
    ['sample-gb18030.txt', 'GB18030'],
    ['sample-big5.txt', 'Big5'],
    ['sample-utf16le-bom.txt', 'UTF-16 LE'],
    ['sample-utf32le-bom.txt', 'UTF-32 LE'],
    ['sample-utf32be-bom.txt', 'UTF-32 BE'],
  ]) {
    const bytes = bytesOf(file)
    const encoding = core.detectEncoding(bytes)
    assert.equal(encoding.label, label)
    const text = core.normalizeText(decodeStream(bytes, encoding, 7))
    assert.ok(text.includes('第一章'), `${file} stream text`)
  }
})

test('reads an EPUB through the ZIP container and OPF spine', async () => {
  const bytes = bytesOf('sample.epub')
  const entries = core.parseZipEntries(bytes)
  assert.ok(entries.some((entry) => entry.name === 'META-INF/container.xml'))
  assert.ok(entries.some((entry) => entry.name === 'OEBPS/ch1.xhtml'))
  const result = await core.epubToText(bytes)
  assert.equal(result.chapterCount, 2)
  assert.equal(result.encoding, 'EPUB')
  assert.match(result.text, /第一章 起点/)
  assert.match(result.text, /第二章 继续/)
  assert.match(result.text, /加粗/)
  assert.match(result.text, /& 符号/)
  assert.ok(result.text.indexOf('第一章 起点') < result.text.indexOf('第二章 继续'))
  assert.ok(!result.text.includes('nav.xhtml'))
})

test('htmlToText keeps block breaks, inline text and entities', () => {
  const text = core.htmlToText('<h1>标题</h1><p>第一段<br/>换行 &amp; 实体</p><p>第二段</p>')
  assert.equal(text, '标题\n第一段\n换行 & 实体\n第二段')
})

test('EPUB path resolution handles relative OPF hrefs', () => {
  assert.equal(core.resolveHref('OEBPS/content.opf', 'ch1.xhtml'), 'OEBPS/ch1.xhtml')
  assert.equal(core.resolveHref('OEBPS/content.opf', '../text/ch1.xhtml'), 'text/ch1.xhtml')
  assert.equal(core.resolveHref('OEBPS/content.opf', 'ch1.xhtml#top'), 'OEBPS/ch1.xhtml')
})

test('custom shortcuts normalize, label and validate modifiers', () => {
  assert.equal(core.normalizeShortcut('Shift+Alt+KeyX', null), 'Alt+Shift+KeyX')
  assert.equal(core.normalizeShortcut('Ctrl+Comma', null), 'Ctrl+Comma')
  assert.equal(core.normalizeShortcut('KeyX', null), null)
  assert.equal(core.normalizeShortcut('Shift+KeyX', null), null)
  assert.equal(core.shortcutLabel('Alt+Comma'), 'Alt+,')
  assert.equal(core.shortcutLabel('Alt+Period'), 'Alt+.')
  assert.equal(core.shortcutLabel('Alt+Slash'), 'Alt+/')
  assert.equal(core.shortcutLabel('Alt+KeyF'), 'Alt+F')
  const settings = core.sanitizeSettings({ shortcuts: { prev: 'Shift+KeyX', next: 'Ctrl+Period' } })
  assert.equal(settings.shortcuts.prev, 'Alt+Comma')
  assert.equal(settings.shortcuts.next, 'Ctrl+Period')
  assert.equal(settings.shortcuts.boss, 'Alt+Slash')
  assert.equal(settings.shortcuts.search, 'Alt+KeyF')
})

test('shortcut events produce canonical combinations', () => {
  assert.equal(core.shortcutFromEvent({ code: 'KeyF', altKey: true }), 'Alt+KeyF')
  assert.equal(core.shortcutFromEvent({ code: 'Comma', altKey: true }), 'Alt+Comma')
  assert.equal(core.shortcutFromEvent({ code: 'KeyX', ctrlKey: true, shiftKey: true }), 'Ctrl+Shift+KeyX')
  assert.equal(core.shortcutFromEvent({ code: 'ShiftLeft', shiftKey: true }), null)
  assert.equal(core.shortcutFromEvent({ code: 'KeyF' }), '')
})

test('alias helpers keep names unique and readable', () => {
  assert.equal(core.stripExtension('C:\\books\\活着.txt'), '活着')
  assert.equal(core.stripExtension('no-extension'), 'no-extension')
  assert.equal(core.uniqueAlias('活着', []), '活着')
  assert.equal(core.uniqueAlias('活着', [{ alias: '活着' }]), '活着 (2)')
  assert.equal(core.uniqueAlias('活着', [{ alias: '活着' }, { alias: '活着 (2)' }]), '活着 (3)')
})

test('search scanning bails out when its deadline has passed', () => {
  const text = 'abc'.repeat(20000)
  const plain = core.collectSearchMatches(text, 'abc', false, 20000, Date.now() - 1)
  assert.equal(plain.timedOut, true)
  const regex = core.collectSearchMatches(text, 'a', true, 20000, Date.now() - 1)
  assert.equal(regex.timedOut, true)
  const normal = core.collectSearchMatches('abcabc', 'abc', false, 10)
  assert.equal(normal.matches.length, 2)
  assert.equal(normal.timedOut, undefined)
})

test('PLUGIN_VERSION matches package.json', () => {
  const packageJson = JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8'))
  const source = fs.readFileSync(path.join(here, '..', 'client.js'), 'utf8')
  const escaped = packageJson.version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  assert.match(source, new RegExp("var PLUGIN_VERSION = '" + escaped + "'"))
})

test('crc32 matches known vectors', () => {
  assert.equal(core.crc32(new TextEncoder().encode('123456789')), 0xCBF43926)
  assert.equal(core.crc32(new Uint8Array(0)), 0)
})

test('backup ZIP round-trips through the existing reader', async () => {
  const encoder = new TextEncoder()
  const entries = [
    { name: 'library.json', data: encoder.encode('{"format":"dsh-fish-reader/backup"}') },
    { name: 'books/a.txt', data: encoder.encode('中文正文'.repeat(200)) },
  ]
  for (const compress of [false, true]) {
    const zip = await core.buildZip(entries, { compress })
    const parsed = core.parseZipEntries(zip)
    assert.equal(parsed.length, 2)
    const manifest = new TextDecoder().decode(await core.readZipEntry(zip, parsed[0]))
    assert.match(manifest, /dsh-fish-reader\/backup/)
    const body = new TextDecoder().decode(await core.readZipEntry(zip, parsed[1]))
    assert.equal(body, '中文正文'.repeat(200))
    assert.equal(parsed[1].crc32, core.crc32(entries[1].data))
  }
})

function createFakeEnv() {
  const idb = {
    _data: new Map(),
    _created: new Set(),
    open(name) {
      const request = {}
      setTimeout(() => {
        const data = idb._data.get(name) || new Map()
        idb._data.set(name, data)
        const db = {
          objectStoreNames: { contains: () => idb._created.has(name) },
          createObjectStore: () => { idb._created.add(name) },
          close() {},
          transaction() {
            const tx = {}
            const objectStore = {
              put(record) { data.set(record.id, record) },
              get(id) {
                const req = {}
                setTimeout(() => { req.result = data.get(id); if (req.onsuccess) req.onsuccess() }, 0)
                return req
              },
              delete(id) { data.delete(id) },
              count() {
                const req = {}
                setTimeout(() => { req.result = data.size; if (req.onsuccess) req.onsuccess() }, 0)
                return req
              },
              getAll() {
                const req = {}
                setTimeout(() => { req.result = [...data.values()]; if (req.onsuccess) req.onsuccess() }, 0)
                return req
              },
            }
            tx.objectStore = () => objectStore
            setTimeout(() => { if (tx.oncomplete) tx.oncomplete() }, 0)
            return tx
          },
        }
        request.result = db
        request.transaction = { abort() {} }
        if (!idb._created.has(name) && request.onupgradeneeded) request.onupgradeneeded()
        if (request.onsuccess) request.onsuccess()
      }, 0)
      return request
    },
  }
  const ls = new Map()
  const captures = { blobs: [] }
  return {
    idb,
    ls,
    captures,
    windowObject: {
      localStorage: {
        getItem: key => (ls.has(key) ? ls.get(key) : null),
        setItem: (key, value) => { ls.set(key, String(value)) },
        removeItem: key => { ls.delete(key) },
      },
      indexedDB: idb,
      setTimeout: (fn, ms) => setTimeout(fn, ms),
      clearTimeout: id => clearTimeout(id),
      crypto: { randomUUID: () => 'id-' + Math.random().toString(36).slice(2) },
    },
    document: {
      body: { appendChild() {} },
      createElement: () => ({ style: {}, click() {}, remove() {} }),
    },
  }
}

test('search and percent jumps restart segment navigation at the jump target', async () => {
  const originalWindow = globalThis.window
  const originalDocument = globalThis.document
  let store
  try {
    const text = Array.from({ length: 10 }, (_, i) => 'line' + i + ' ' + 'x'.repeat(95)).join('\n')
    const meta = {
      id: 'book-1',
      alias: '书A',
      sourceName: 'a.txt',
      encoding: 'UTF-8',
      encodingKind: 'utf-8',
      format: 'txt',
      chapterCount: 0,
      uncertain: false,
      charCount: text.length,
      bytes: 100,
      importedAt: '2026-12-01T00:00:00.000Z',
    }
    const env = createFakeEnv()
    env.ls.set('dsh-fish-reader/library', JSON.stringify([meta]))
    env.ls.set('dsh-fish-reader/progress', JSON.stringify({}))
    env.ls.set('dsh-fish-reader/last', JSON.stringify('book-1'))
    env.idb._data.set('dsh-fish-reader', new Map([['book-1', { ...meta, text }]]))
    globalThis.window = env.windowObject
    globalThis.document = env.document

    store = plugin.__createStore(key => key)
    await store.init()
    await store.openBook('book-1')
    store.updateSettings({ pageSize: 50 })
    store.nextVisible()
    store.nextVisible()
    const beforeSearch = store.getSnapshot().cursor
    assert.ok(beforeSearch > 0)

    store.openSearch()
    const found = await store.search('line7', 'next', false)
    assert.equal(found.ok, true)
    const index = text.indexOf('line7')
    assert.equal(store.getSnapshot().cursor, index)
    assert.deepEqual(store.getSnapshot().history, [])

    store.previous()
    const expectedPrevious = core.readPage(
      text,
      core.previousPageStart(text, index, 50),
      50,
      false,
    ).start
    assert.equal(store.getSnapshot().cursor, expectedPrevious)
    assert.notEqual(store.getSnapshot().cursor, beforeSearch)

    store.openSearch()
    const foundAgain = await store.search('line7', 'next', false)
    assert.equal(foundAgain.ok, true)
    assert.equal(store.getSnapshot().cursor, index)
    store.nextVisible()
    assert.equal(store.getSnapshot().cursor, core.readPage(text, index, 50, false).rawEnd)

    store.openSearch()
    const jumped = await store.search('50%', 'next', false)
    assert.equal(jumped.ok, true)
    assert.deepEqual(store.getSnapshot().history, [])
  } finally {
    if (store) store.dispose()
    globalThis.window = originalWindow
    globalThis.document = originalDocument
  }
})

test('undo keeps aliases unique after the same file is imported again', async () => {
  const originalWindow = globalThis.window
  const originalDocument = globalThis.document
  let store
  try {
    const text = '第一章 测试\n这是正文。\n'
    const meta = {
      id: 'book-1',
      alias: '书A',
      sourceName: 'a.txt',
      encoding: 'UTF-8',
      encodingKind: 'utf-8',
      format: 'txt',
      chapterCount: 0,
      uncertain: false,
      charCount: text.length,
      bytes: 100,
      importedAt: '2026-12-01T00:00:00.000Z',
    }
    const env = createFakeEnv()
    env.ls.set('dsh-fish-reader/library', JSON.stringify([meta]))
    env.ls.set('dsh-fish-reader/progress', JSON.stringify({}))
    env.ls.set('dsh-fish-reader/last', JSON.stringify('book-1'))
    env.idb._data.set('dsh-fish-reader', new Map([['book-1', { ...meta, text }]]))
    globalThis.window = env.windowObject
    globalThis.document = env.document

    store = plugin.__createStore(key => key)
    await store.init()
    await store.deleteBook('book-1')
    const undo = store.getSnapshot().notice.action
    assert.equal(store.getSnapshot().books.length, 0)

    const imported = await store.importFiles([new File([text], '书A.txt', { type: 'text/plain' })])
    assert.equal(imported.imported, 1)
    assert.equal(store.getSnapshot().books[0].alias, '书A')

    await undo()
    const books = store.getSnapshot().books
    assert.equal(books.length, 2)
    assert.equal(new Set(books.map(book => book.alias)).size, 2)
    assert.ok(books.some(book => book.alias === '书A (2)'))
  } finally {
    if (store) store.dispose()
    globalThis.window = originalWindow
    globalThis.document = originalDocument
  }
})

test('library export and restore round-trip through the store', async () => {
  const originalWindow = globalThis.window
  const originalDocument = globalThis.document
  const originalCreate = URL.createObjectURL
  const originalRevoke = URL.revokeObjectURL
  try {
    const text = '第一章 测试\n这是正文。\n'
    const meta = {
      id: 'book-1',
      alias: '书A',
      sourceName: 'a.txt',
      encoding: 'UTF-8',
      encodingKind: 'utf-8',
      format: 'txt',
      chapterCount: 0,
      uncertain: false,
      charCount: text.length,
      bytes: 100,
      importedAt: '2026-12-01T00:00:00.000Z',
    }
    const env = createFakeEnv()
    env.ls.set('dsh-fish-reader/library', JSON.stringify([meta]))
    env.ls.set('dsh-fish-reader/progress', JSON.stringify({ 'book-1': { cursor: 2, history: [], percent: 10, updatedAt: 1 } }))
    env.ls.set('dsh-fish-reader/last', JSON.stringify('book-1'))
    env.idb._data.set('dsh-fish-reader', new Map([['book-1', { ...meta, text }]]))
    globalThis.window = env.windowObject
    globalThis.document = env.document
    URL.createObjectURL = blob => { env.captures.blobs.push(blob); return 'blob:fake' }
    URL.revokeObjectURL = () => {}

    const store = plugin.__createStore(key => key)
    await store.init()
    const exported = await store.exportLibrary()
    assert.equal(exported.ok, true)
    assert.equal(env.captures.blobs.length, 1)
    const zip = env.captures.blobs[0]
    assert.ok(zip.size > 0)

    const env2 = createFakeEnv()
    globalThis.window = env2.windowObject
    globalThis.document = env2.document
    URL.createObjectURL = blob => { env2.captures.blobs.push(blob); return 'blob:fake' }
    const store2 = plugin.__createStore(key => key)
    await store2.init()
    const prepared = await store2.prepareRestore({
      name: 'backup.zip',
      size: zip.size,
      arrayBuffer: () => zip.arrayBuffer(),
    })
    assert.equal(prepared.ok, true, prepared.message)
    assert.equal(prepared.prepared.plan.counts.add, 1)
    assert.equal(prepared.prepared.plan.counts.progress, 1)
    const applied = await store2.applyRestore(prepared.prepared)
    assert.equal(applied.ok, true)
    assert.equal(applied.added, 1)
    const books = store2.getSnapshot().books
    assert.equal(books.length, 1)
    assert.equal(books[0].alias, '书A')
    await store2.openBook(books[0].id)
    assert.equal(store2.getSnapshot().active.text, text)
    const progress = JSON.parse(env2.ls.get('dsh-fish-reader/progress'))
    assert.equal(progress[books[0].id].cursor, 2)

    // A second restore of the same backup is idempotent.
    const again = await store2.prepareRestore({
      name: 'backup.zip',
      size: zip.size,
      arrayBuffer: () => zip.arrayBuffer(),
    })
    assert.equal(again.ok, true)
    assert.equal(again.prepared.plan.counts.add, 0)
    assert.equal(again.prepared.plan.counts.skip, 1)
    const appliedAgain = await store2.applyRestore(again.prepared)
    assert.equal(appliedAgain.added, 0)
    assert.equal(appliedAgain.skipped, 1)
    assert.equal(store2.getSnapshot().books.length, 1)

    // Deleting offers an undo notice that restores the book and progress.
    const bookId = store2.getSnapshot().books[0].id
    await store2.deleteBook(bookId)
    assert.equal(store2.getSnapshot().books.length, 0)
    const undo = store2.getSnapshot().notice
    assert.equal(typeof undo.action, 'function')
    await undo.action()
    assert.equal(store2.getSnapshot().books.length, 1)
    assert.equal(store2.getSnapshot().books[0].id, bookId)
    const progressAfterUndo = JSON.parse(env2.ls.get('dsh-fish-reader/progress'))
    assert.equal(progressAfterUndo[bookId].cursor, 2)

    // A ZIP that is not a reader backup is rejected before writing anything.
    const notBackup = fs.readFileSync(path.join(fixtures, 'sample.epub'))
    const bad = await store2.prepareRestore({
      name: 'not-a-backup.zip',
      size: notBackup.byteLength,
      arrayBuffer: async () => notBackup.buffer.slice(notBackup.byteOffset, notBackup.byteOffset + notBackup.byteLength),
    })
    assert.equal(bad.ok, false)
  } finally {
    globalThis.window = originalWindow
    globalThis.document = originalDocument
    URL.createObjectURL = originalCreate
    URL.revokeObjectURL = originalRevoke
  }
})
test('backup manifest validates and restore plans resolve conflicts', () => {
  const manifest = {
    format: 'dsh-fish-reader/backup',
    version: 1,
    books: [{ id: 'a', alias: 'A', sourceName: 'a.txt', charCount: 10, entry: 'books/a.txt' }],
    progress: { a: { cursor: 5, percent: 50, history: [0] } },
    last: 'a',
  }
  const parsed = core.parseBackupManifest(manifest, ['books/a.txt'])
  assert.equal(parsed.ok, true)
  assert.equal(parsed.manifest.books.length, 1)
  assert.equal(core.parseBackupManifest({ ...manifest, version: 2 }, ['books/a.txt']).errorCode, 'version')
  assert.equal(core.parseBackupManifest({ ...manifest, format: 'x' }, ['books/a.txt']).errorCode, 'format')
  assert.equal(core.parseBackupManifest({ ...manifest, books: [{ ...manifest.books[0], entry: 'books/missing.txt' }] }, ['books/a.txt']).errorCode, 'entry')

  const fresh = core.planRestore(parsed.manifest, [], {})
  assert.equal(fresh.counts.add, 1)
  assert.equal(fresh.plans[0].id, 'a')
  assert.equal(fresh.plans[0].mergeProgress, true)

  const existingSame = [{ id: 'a', alias: 'A', sourceName: 'a.txt', charCount: 10, format: 'txt' }]
  assert.equal(core.planRestore(parsed.manifest, existingSame, {}).counts.skip, 1)

  const otherId = [{ id: 'b', alias: 'B', sourceName: 'a.txt', charCount: 10, format: 'txt' }]
  const adopted = core.planRestore(parsed.manifest, otherId, {})
  assert.equal(adopted.counts.adopt, 1)
  assert.equal(adopted.plans[0].mergeProgress, true)
  const adoptedWithProgress = core.planRestore(parsed.manifest, otherId, { b: { cursor: 1 } })
  assert.equal(adoptedWithProgress.plans[0].mergeProgress, false)

  const aliasTaken = [{ id: 'c', alias: 'A', sourceName: 'c.txt', charCount: 3, format: 'txt' }]
  const added = core.planRestore(parsed.manifest, aliasTaken, {})
  assert.equal(added.counts.add, 1)
  assert.equal(added.plans[0].alias, 'A (2)')
})

test('registers the settings page in the Plugin Manager too', () => {
  const entries = new Map()
  const injected = []
  const locale = { bind: () => (key) => key, register: () => () => {} }
  plugin.apply({
    locale,
    effect() {},
    slots: {
      inject(name, fn) {
        injected.push(name)
        if (['plugins.bundle.config', 'plugins.row.config', 'settings.section'].includes(name)) fn()
      },
      register(config, component) {
        entries.set(config.name, { config, component })
      },
    },
  })
  const bundle = entries.get('plugins.bundle.config')
  const row = entries.get('plugins.row.config')
  assert.equal(bundle.config.key, 'dsh-fish-reader')
  assert.equal(row.config.key, 'dsh-fish-reader#fish-reader')
  assert.equal(typeof bundle.component, 'function')
  assert.equal(bundle.component, row.component)
  const face = bundle.config.inject()
  assert.equal(face.locale, locale)
  assert.equal(typeof face.store.getSnapshot, 'function')
  assert.equal(bundle.component({ ...face, view: 'summary' }), 'section.description')
  assert.equal(injected.includes('settings.section'), false)
  assert.equal(entries.has('settings.section'), false)
})
