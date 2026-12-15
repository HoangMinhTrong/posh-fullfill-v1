/* posh-lib.js — in-page helper for Poshmark (listing, share, offer).
   Injected once per browser profile: localStorage.PA = <this file>, localStorage.PA_v = VERSION.
   Every call afterwards: eval(localStorage.PA); PA.<fn>(...)
   Long jobs run in the background (PA.run) and are polled with PA.st(), so no call exceeds ~45 s.
   All returns are short strings to keep tokens low. */
(() => {
const VERSION = '1.1.4';
if (window.PA && window.PA.v === VERSION) return;
const S = sessionStorage;
// Tab ở nền: Chrome hãm chuỗi setTimeout nối nhau (>=5 tầng) còn 1 lần/phút. Báo xong qua MessageChannel
// để mỗi lần chờ bắt đầu một lượt mới (tầng 0) → chỉ bị làm tròn ~1s, không bị kẹt.
const sleep = ms => new Promise(r => setTimeout(() => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); }, ms));
const rnd = (a, b) => a + Math.random() * (b - a);
const pause = (a, b) => sleep(rnd(a, b));
const vis = e => !!(e && e.offsetParent);
const txt = e => ((e && (e.innerText || e.value)) || '').trim();
const norm = s => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const all = sel => [...document.querySelectorAll(sel)];
const findT = (sel, t) => all(sel).filter(e => vis(e) && (t instanceof RegExp ? t.test(txt(e)) : txt(e) === t));
const btn = t => findT('button', t)[0];
const J = (k, d) => { try { const v = JSON.parse(S.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
const W = (k, v) => S.setItem(k, JSON.stringify(v));
const captcha = () => /captcha|verify you are human|are you a robot|unusual activity/i.test(document.body.innerText);
const st = o => { const n = Object.assign(J('pa_st', {}), o, { t: Date.now() }); W('pa_st', n); return n; };
const waitFor = async (fn, ms = 15000, step = 400) => { const end = Date.now() + ms; while (Date.now() < end) { const r = fn(); if (r) return r; await sleep(step); } return null; };
const setV = (el, v) => {
  const p = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(p, 'value').set.call(el, v);
  ['input', 'change', 'blur'].forEach(n => el.dispatchEvent(new Event(n, { bubbles: true })));
};
// Type like a person: grows the value in small chunks with uneven delays.
const typeLike = async (el, v, fast) => {
  el.focus(); let cur = '';
  const p = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const set = Object.getOwnPropertyDescriptor(p, 'value').set;
  while (cur.length < v.length) {
    cur = v.slice(0, cur.length + Math.ceil(rnd(fast ? 4 : 1, fast ? 12 : 5)));
    set.call(el, cur); el.dispatchEvent(new Event('input', { bubbles: true }));
    await pause(fast ? 15 : 40, fast ? 60 : 160);
    if (Math.random() < 0.04) await pause(300, 900);
  }
  ['change', 'blur'].forEach(n => el.dispatchEvent(new Event(n, { bubbles: true })));
};
const humanScroll = async (times) => {
  for (let i = 0; i < times; i++) { window.scrollBy(0, rnd(250, 700)); await pause(500, 1400); }
};
const loadAll = async (countFn, maxRounds = 12) => {
  let last = -1;
  for (let i = 0; i < maxRounds; i++) {
    window.scrollTo(0, document.body.scrollHeight); await pause(1100, 2200);
    const c = countFn(); if (c === last) break; last = c;
  }
  window.scrollTo(0, 0); await pause(400, 900); return last;
};
const closet = () => { const a = document.querySelector('header a[href*="/closet/"]') || all('a[href*="/closet/"]')[0]; return a ? (a.getAttribute('href').match(/\/closet\/([^/?#]+)/) || [])[1] : null; };
const selCount = () => +((document.body.innerText.match(/(\d+) Listings? Selected/) || [])[1] || 0);
// Bulk "Select Listings" page. /bulk-action/share-to-followers now redirects to /closet/<shop> (still bulk UI), so accept either.
const onBulk = () => /share-to-followers/.test(location.href) || findT('h5', /^Select All/).length > 0;
const clickSelectAll = async (preferCloset) => {
  const h = findT('h5', preferCloset ? 'Select All in My Closet' : 'Select All')[0] || findT('h5', /^Select All/)[0];
  if (!h) return false;
  const box = h.parentElement.querySelector('.tile__checkbox') || h;
  box.scrollIntoView({ block: 'center' }); await pause(300, 800); box.click(); await pause(900, 1600); return true;
};

/* ---------- background job runner ---------- */
const jobs = {};
const run = (name, arg) => {
  if (window.__paBusy) return 'busy ' + window.__paBusy;
  if (!jobs[name]) return 'no job ' + name;
  window.__paBusy = name; W('pa_st', {}); st({ job: name, phase: 'start', done: false, err: null });
  jobs[name](arg).then(r => st(Object.assign({ phase: 'end', done: true }, r || {})))
    .catch(e => st({ phase: 'error', done: true, err: String(e).slice(0, 160) }))
    .finally(() => { window.__paBusy = null; });
  return 'started ' + name;
};
const stStr = () => { const s = J('pa_st', {}); const o = Object.assign({}, s); delete o.t; return JSON.stringify(o); };

/* ---------- self share (bulk page) ---------- */
jobs.selfShare = async () => {
  if (!onBulk() && !(await waitFor(onBulk, 8000))) return { err: 'open /bulk-action/share-to-followers first' };
  await waitFor(() => findT('h5', /^Select All/)[0], 15000);
  await pause(1500, 3500);
  await loadAll(() => all('.tile__checkbox').length);
  await clickSelectAll(false);
  const n = selCount(); st({ phase: 'selected', n });
  if (!n) return { err: 'nothing selected' };
  await pause(1200, 3000);
  const b = findT('button', 'Share to Followers')[0]; if (!b) return { err: 'no share button', n };
  b.click(); st({ phase: 'sharing', n });
  // wait until the bulk UI finishes (no "Sharing..." left for a while)
  let quiet = 0; const end = Date.now() + 6 * 60000;
  while (Date.now() < end && quiet < 4) {
    await sleep(3000);
    if (captcha()) return { err: 'CAPTCHA', n };
    quiet = /Sharing\.\.\./.test(document.body.innerText) ? 0 : quiet + 1;
  }
  return { n, ok: quiet >= 4 };
};

/* ---------- Posh Party ---------- */
// Share options offered by the bulk page dropdown: [et-name, text, visible]. Used to discover the live party.
const shareOpts = () => all('[class*=dropdown__link], [data-et-name^="share"]').map(e => [e.getAttribute('data-et-name') || '', txt(e).slice(0, 60), vis(e)]).filter(x => x[0] || x[1]);
const partyOpt = () => document.querySelector('[data-et-name=share_to_party]') || all('[class*=dropdown__link], [data-et-name^="share"]').find(e => { const et = e.getAttribute('data-et-name') || ''; const t = txt(e); return (/party/i.test(et) || /party/i.test(t)) && !/followers/i.test(t); });
// Name of the party that is live now, read from /parties (call on that page). Returns '' when none is live.
// The page shows an h4 "Happening Now" section title; the party name is the first line of the block after it.
const partyNow = () => {
  const h = all('h1, h2, h3, h4, h5').find(e => vis(e) && /^(live now|happening now|now live)$/i.test(txt(e)));
  const nx = h && h.nextElementSibling; const name = nx ? txt(nx).split('\n')[0].trim() : '';
  if (name) return name.replace(/\s+/g, ' ').slice(0, 120);
  const live = all('a, div, h1, h2, h3, h4').filter(e => vis(e) && /live now|happening now|now live/i.test(txt(e)) && txt(e).length < 160);
  return live.length ? txt(live[0]).replace(/\s+/g, ' ').slice(0, 120) : '';
};
// Party sharing (UI as of 2026-11-27): on the plain /closet/<shop> page, the bulk-tools icon menu
// (.closet__header__info__user-details__actions__seller-tools) holds "Share to <party>". Clicking it opens a
// "Select Listings" view holding only listings eligible for that party, with Cancel + "Share to Party" buttons;
// it shows "No listings found." when nothing qualifies.
// o = {go:false} -> dry: only reports the party option and its name. Clicks nothing.
// o = {go:true}  -> opens that view, selects all eligible listings, clicks "Share to Party".
jobs.partyShare = async (o) => {
  o = o || {};
  const inParty = () => btn('Share to Party');
  if (!inParty()) {
    if (!/\/closet\//.test(location.pathname)) return { err: 'open /closet/<shop> first' };
    const p0 = await waitFor(partyOpt, 8000);
    const opts = shareOpts().slice(0, 8);
    if (!p0) return { party: null, opts, dry: !o.go };
    const party = txt(p0).replace(/^Share to\s*/i, '').slice(0, 120);
    if (!o.go) return { party, opts, dry: true };
    if (all('h1, h2, h3, h4, h5').some(e => vis(e) && txt(e) === 'Select Listings')) return { err: 'in another bulk mode; open /closet/<shop> (not /bulk-action) first', party };
    st({ party });
    const sel = document.querySelector('.closet__header__info__user-details__actions__seller-tools .dropdown__selector');
    if (!sel) return { err: 'no bulk tools menu', party };
    sel.scrollIntoView({ block: 'center' }); await pause(600, 1500); sel.click(); await pause(700, 1500);
    const p1 = partyOpt(); if (!vis(p1)) return { err: 'party menu item not visible', party };
    p1.click();
    if (!(await waitFor(inParty, 15000))) return { err: 'party select view did not open', party };
  }
  const party = J('pa_st', {}).party || null;
  // wait for the eligible listings (or the empty message)
  await waitFor(() => findT('h5', /^Select All/)[0] || /No listings found/.test(document.body.innerText), 15000);
  await pause(1500, 3000);
  if (!findT('h5', /^Select All/)[0]) { const c = btn('Cancel'); c && c.click(); return { n: 0, party, note: 'no eligible listings for this party' }; }
  await loadAll(() => all('.tile__checkbox').length);
  await clickSelectAll(false);
  const n = selCount(); if (!n) { const c = btn('Cancel'); c && c.click(); return { err: 'nothing selected', party }; }
  await pause(1200, 2600);
  const b = inParty(); if (!b || b.disabled) return { err: 'Share to Party button disabled', n, party };
  b.click(); st({ phase: 'party-sharing', n, party });
  let quiet = 0; const end = Date.now() + 6 * 60000;
  while (Date.now() < end && quiet < 4) {
    await sleep(3000);
    if (captcha()) return { err: 'CAPTCHA', n, party };
    quiet = /Sharing\.\.\./.test(document.body.innerText) ? 0 : quiet + 1;
  }
  // a confirm dialog was never observed (no eligible listings at test time): report any visible buttons instead of clicking them
  const left = all('[role=dialog] button, .modal button').filter(vis).map(txt).filter(Boolean).slice(0, 4);
  return { n, party, ok: quiet >= 4, dialog: left.length ? left : undefined };
};

/* ---------- community share (share back to people who shared you) ---------- */
// csInit: run on /news/share. skip = list of own usernames. limit = total shares. per=[min,max]. gap=[min,max] seconds.
const csInit = async (o) => {
  const skip = new RegExp('^(' + (o.skip || []).join('|') + '|[0-9a-f]{24})$', 'i');
  await pause(1500, 3000);
  for (let i = 0; i < 4; i++) { window.scrollTo(0, document.body.scrollHeight); await pause(1200, 2600); }
  const u = [...new Set(all('a[href*="/closet/"]').map(a => (a.getAttribute('href').match(/\/closet\/([^/?#]+)/) || [])[1]).filter(x => x && !skip.test(x)))];
  W('cs', { users: u, idx: 0, total: 0, limit: o.limit || 100, per: o.per || [3, 5], gap: o.gap || [3, 8], log: [], stop: null });
  return 'users=' + u.length + ' first=' + (u[0] || '') ;
};
// csTick: idempotent, call every ~20 s from browser_batch. Starts the work for the current closet once.
const csTick = () => {
  const c = J('cs', null); if (!c) return 'no cs state';
  if (c.stop) return 'STOPPED ' + c.stop + ' total=' + c.total;
  if (c.total >= c.limit || c.idx >= c.users.length) return 'DONE total=' + c.total + ' closets=' + c.log.length;
  const user = c.users[c.idx];
  if (window.__csRunning) return 'running ' + user + ' total=' + c.total;
  if (!location.pathname.startsWith('/closet/' + user)) return 'wrong page, go ' + '/closet/' + user + '?availability=available';
  window.__csRunning = true;
  (async () => {
    let btns = await waitFor(() => { const b = all('[data-et-name="share"]').filter(vis); return b.length ? b : null; }, 9000) || [];
    const c2 = J('cs', c);
    if (captcha()) { c2.stop = 'CAPTCHA'; W('cs', c2); return; }
    await pause(1500, 4000); await humanScroll(Math.floor(rnd(0, 3)));
    btns = all('[data-et-name="share"]').filter(vis);
    // pick a random subset among the first ~12 listings instead of strictly the first N
    const pool = btns.slice(0, 12).map((b, i) => [Math.random(), b]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const want = Math.min(Math.floor(rnd(c2.per[0], c2.per[1] + 1)), c2.limit - c2.total);
    let shared = 0;
    for (const b of pool) {
      if (shared >= want) break;
      b.scrollIntoView({ block: 'center' }); await pause(600, 1500);
      b.click(); await pause(900, 2000);
      const f = document.querySelector('[data-et-name="share_poshmark"]');
      if (!f) { document.body.click(); await pause(600, 1200); continue; }
      f.click(); shared++;
      await pause(c2.gap[0] * 1000, c2.gap[1] * 1000);
      if (Math.random() < 0.15) await pause(5000, 12000);
      if (captcha()) { c2.stop = 'CAPTCHA'; break; }
    }
    c2.log.push([user, shared]); c2.total += shared; c2.idx++; W('cs', c2);
    if (!c2.stop && c2.total < c2.limit && c2.idx < c2.users.length) {
      await pause(3000, 10000); location.href = '/closet/' + c2.users[c2.idx] + '?availability=available';
    }
  })();
  return 'started ' + user + ' total=' + c.total;
};
const csLog = () => { const c = J('cs', null); return c ? JSON.stringify({ total: c.total, stop: c.stop, log: c.log }) : 'none'; };

/* ---------- offer to likers (bulk page) ---------- */
// o = {pct:10, dry:false}. Shipping discount is never touched.
jobs.offer = async (o) => {
  o = o || {}; const pct = o.pct || 10;
  await waitFor(() => btn(pct + '% off') || btn('Next'), 15000);
  await pause(1200, 2500);
  const p = btn(pct + '% off'); if (!p) return { err: 'only 10/20/30% supported by buttons' };
  p.click(); await pause(800, 1800);
  btn('Next').click();
  await waitFor(() => findT('h5', /^Select All/)[0], 20000);
  await pause(1200, 2500);
  await loadAll(() => (document.body.innerText.match(/Offer Price:/g) || []).length);
  // price pairs: listing price -> offer price
  const lines = document.body.innerText.split('\n').map(x => x.trim()).filter(Boolean);
  const agg = {};
  for (let k = 0; k < lines.length; k++) if (lines[k] === 'Offer Price:') {
    for (let m = k - 1; m > k - 8 && m > 0; m--) if (/^\$\d/.test(lines[m]) && /^\$\d/.test(lines[m + 1] || '')) { const key = lines[m] + '>' + lines[k + 1]; agg[key] = (agg[key] || 0) + 1; break; }
  }
  await clickSelectAll(true);
  const n = selCount(); st({ phase: 'selected', n, prices: agg });
  if (!n) return { n: 0, prices: agg, note: 'no listing with likers' };
  if (o.dry) { const c = btn('Cancel'); c && c.click(); return { n, prices: agg, dry: true }; }
  await pause(1500, 3500);
  btn('Submit Offer to Likers').click();
  const conf = await waitFor(() => btn('Submit Offers'), 10000); if (!conf) return { err: 'no confirm dialog', n };
  await pause(800, 2000); conf.click();
  const ok = await waitFor(() => btn('OK') || btn('Continue'), 180000, 1500);
  if (ok) { await pause(800, 1800); ok.click(); }
  return { n, prices: agg, ok: !!ok };
};

/* ---------- listing ---------- */
const openDD = async re => { const s = all('.dropdown__selector').find(x => vis(x) && re.test(txt(x))); if (!s) return false; s.scrollIntoView({ block: 'center' }); await pause(300, 800); s.click(); await pause(700, 1300); return true; };
const pickItem = async t => {
  const c = all('li a, a.dropdown__link, li').filter(e => vis(e) && norm(txt(e)) === norm(t));
  const el = c.find(e => e.tagName === 'A') || c[0]; if (!el) return false;
  el.click(); await pause(700, 1400); return true;
};
const applyCrops = async () => { let n = 0; for (let i = 0; i < 8; i++) { const a = await waitFor(() => btn('Apply'), i ? 2500 : 6000); if (!a) break; await pause(500, 1300); a.click(); n++; await pause(800, 1500); } return n; };
// d = {title, desc, cat:['Women','Tops'], sub, sizes:{S:3,...}, cond:'NWT', brand, tags:[], price, orig}
jobs.fill = async (d) => {
  if (!/create-listing|edit-listing/.test(location.href)) return { err: 'open /create-listing first' };
  const miss = [];
  const crops = await applyCrops();
  const t = document.querySelector('[data-vv-name=title]'); t.scrollIntoView({ block: 'center' }); await pause(600, 1500);
  await typeLike(t, d.title, false); await pause(800, 2000);
  const ds = document.querySelector('[data-vv-name=description]'); ds.scrollIntoView({ block: 'center' });
  await typeLike(ds, d.desc, true); await pause(1000, 2500);
  // category
  if (!(await openDD(/Category/)) || !(await pickItem(d.cat[0])) || !(await pickItem(d.cat[1]))) miss.push('category');
  // the subcategory list is only ready a moment after the category is set
  await waitFor(() => all('.dropdown__selector').some(x => vis(x) && norm(txt(x)).includes(norm(d.cat[1]))), 5000);
  document.body.click(); await pause(1200, 2200);
  if (d.sub) {
    let ok = false;
    for (let i = 0; i < 3 && !ok; i++) {
      if (await openDD(/Subcategory/)) ok = await pickItem(d.sub);
      ok = ok && all('.dropdown__selector').some(x => vis(x) && norm(txt(x)) === norm(d.sub));
      if (!ok) { document.body.click(); await pause(1000, 2000); }
    }
    if (!ok) miss.push('subcategory');
  }
  // multi item sizes
  const mi = btn('Multi Item'); if (mi) { mi.click(); await pause(700, 1500); }
  const sizes = Object.keys(d.sizes);
  if (await openDD(/Select Size|Add another size/)) {
    for (const s of sizes) { const b = all('button[class*=multi-size-selector__button]').find(x => vis(x) && txt(x) === s); if (b && !/selected|active/.test(b.className)) { b.click(); await pause(250, 700); } }
    const dn = btn('Done'); dn && dn.click(); await pause(800, 1500);
  } else miss.push('size dropdown');
  // the first row may already hold one size; make sure every wanted size has a row
  const rowSizes = () => (document.body.innerText.match(/Size\s+Available\s+Sold([\s\S]*?)Add another size/) || ['', ''])[1];
  for (const s of sizes) if (!new RegExp('(^|\\n)\\s*' + s + '\\s*(\\n|$)').test(rowSizes())) {
    if (await openDD(/Add another size/)) { const b = all('button[class*=multi-size-selector__button]').find(x => vis(x) && txt(x) === s); b && b.click(); await pause(300, 700); const dn = btn('Done'); dn && dn.click(); await pause(700, 1300); }
  }
  // quantities follow the row order shown on the page
  const rows = rowSizes().split('\n').map(x => x.trim()).filter(x => /^[A-Z0-9]+$/.test(x) && isNaN(+x));
  rows.forEach((s, i) => { const el = document.querySelector('[data-vv-name=quantityAvailable' + i + ']'); if (el && d.sizes[s] != null) setV(el, String(d.sizes[s])); });
  await pause(800, 1600);
  // condition
  if (await openDD(/Select Condition|Condition/)) {
    const want = d.cond === 'NWT' ? /^New With Tags/ : new RegExp('^' + d.cond);
    const it = all('li, a, div').filter(e => vis(e) && e.children.length < 4 && want.test(txt(e))).pop();
    if (it) { it.click(); await pause(700, 1400); } else miss.push('condition');
  } else miss.push('condition');
  // brand
  const br = document.querySelector('input[placeholder^="Enter the Brand"]');
  if (br) {
    br.scrollIntoView({ block: 'center' }); br.click(); await typeLike(br, d.brand, false);
    const sug = await waitFor(() => all('li a, a.dropdown__link, li').filter(e => vis(e) && txt(e) === d.brand && e !== br)[0], 5000);
    if (sug) { await pause(400, 1000); sug.click(); await pause(600, 1200); } else miss.push('brand suggestion');
  }
  // tags
  const tg = document.querySelector('[data-vv-name=style-tag-input]');
  if (tg) for (const t2 of (d.tags || []).slice(0, 3)) {
    tg.scrollIntoView({ block: 'center' }); await typeLike(tg, t2, false); await pause(300, 800);
    ['keydown', 'keyup'].forEach(n => tg.dispatchEvent(new KeyboardEvent(n, { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true })));
    await pause(500, 1200);
  }
  // prices last: the listing price field opens a price dialog
  const op = document.querySelector('[data-vv-name=originalPrice]'); const lp = document.querySelector('[data-vv-name=listingPrice]');
  lp.scrollIntoView({ block: 'center' }); await pause(500, 1200);
  setV(lp, String(d.price)); await pause(700, 1500);
  const op2 = all('[data-vv-name=originalPrice]').find(vis) || op; if (op2) setV(op2, String(d.orig));
  await pause(600, 1300);
  const dn = btn('Done'); dn && dn.click(); await pause(800, 1500);
  return { crops, miss, check: check() };
};
// read back what the form holds, for a quick verification
const check = () => {
  const v = s => (document.querySelector(s) || {}).value || '';
  const sel = all('.dropdown__selector').map(x => txt(x).replace(/\s+/g, ' ')).filter(Boolean).slice(0, 6).join('|');
  const q = all('[data-vv-name^=quantityAvailable]').map(i => i.value).join(',');
  const imgs = all('img.listing-editor__image').length;
  return { title: v('[data-vv-name=title]').slice(0, 40), price: v('[data-vv-name=listingPrice]'), orig: v('[data-vv-name=originalPrice]'), brand: v('input[placeholder^="Enter the Brand"]'), qty: q, sel, imgs };
};
jobs.publish = async () => {
  const nx = btn('Next'); if (!nx) return { err: 'no Next button' };
  await pause(1500, 4000); nx.click();
  const li = await waitFor(() => btn('List This Item') || btn('List'), 20000); if (!li) return { err: 'no List button', page: location.pathname };
  // Clicking List navigates away and ends this job, so record the click first.
  // Afterwards confirm with PA.found(title) on the closet page.
  await pause(1500, 3500); st({ phase: 'list-clicked', done: true, title: txt(document.querySelector('[data-vv-name=title]')) }); li.click();
  const moved = () => (/\/listing\//.test(location.pathname) || /\/closet\//.test(location.pathname)) ? location.href : null;
  // Poshmark may answer List with a warning dialog instead of leaving the page: keep its text so the caller can log it.
  const url = await waitFor(() => { const w = moved() ? '' : warn(); if (w) st({ warn: w }); return moved(); }, 60000, 1000);
  return { url: url || location.href, ok: !!url, warn: url ? undefined : (warn() || undefined) };
};
// Visible warning/dialog/error text on the page ('' if none). Hidden modals in the DOM are ignored.
const warn = () => [...new Set(all('[role=dialog], [role=alertdialog], .modal, .modal__body, .form__error-message, .error-message, [class*=alert]')
  .filter(vis).map(e => txt(e).replace(/\s+/g, ' ')).filter(x => x && x.length > 3))].join(' | ').slice(0, 400);
// After publish: on /closet/<shop>, returns the listing URL whose title matches, or 'not found'.
const found = t => { const a = all('a[href*="/listing/"]').find(x => norm(txt(x)).includes(norm(t).slice(0, 30))); return a ? 'https://poshmark.com' + a.getAttribute('href').split('?')[0] : 'not found'; };
// titles in a closet (for the ledger seed / duplicate check). Run on /closet/<shop>?availability=all
// Stores titles in sessionStorage 'pa_out' and returns only the count; read them with PA.part(i).
const closetTitles = async () => { await loadAll(() => all('a[href*="/listing/"]').length, 20); const t = [...new Set(all('a.tile__title, a[href*="/listing/"]').map(a => txt(a).split('\n')[0]).filter(x => x && x.length > 8))]; S.setItem('pa_out', t.join('\n')); return t.length + ' titles, ' + Math.ceil(t.join('\n').length / 900) + ' parts'; };
// Tool output is cut near 1000 chars: read long results in 900-char parts (i = 0, 1, 2...).
const part = (i, key) => (S.getItem(key || 'pa_out') || '').slice(i * 900, (i + 1) * 900);

window.PA = { v: VERSION, run, st: stStr, closet, csInit, csTick, csLog, check, closetTitles, part, found, partyNow, shareOpts, captcha, warn };
})();
