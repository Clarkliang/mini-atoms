export type GalleryEntry = { id: string; title: string; description: string; sha?: string }
export const galleryMarker = '<!doctype html>\n<!-- mini-atoms-gallery:v1 -->\n'
const idPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/
const escape = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const decode = (s: string) =>
  s.replaceAll('&quot;', '"').replaceAll('&gt;', '>').replaceAll('&lt;', '<').replaceAll('&amp;', '&')

export function missingDescription({ id, description }: Pick<GalleryEntry, 'id' | 'description'>) {
  const text = description.trim()
  return !text || text === '应用简介' || text === id || text === '项目 ' + id || text === '项目 ID · ' + id
}

// 旧版广场的 catalog 可能仍含空串。卡片和导入列表共用同一显示规则。
export function galleryDescription(app: GalleryEntry) {
  if (!missingDescription(app)) return app.description.trim()
  return app.title === app.id || app.title === 'Mini Atoms · ' + app.id || app.title === '未命名应用'
    ? '在浏览器中直接体验，无需安装。'
    : '在浏览器中体验「' + app.title + '」，无需安装。'
}

// 旧 React 页面常只有挂载点和标题。只识别用户脚本中静态的说明段落，不运行代码或求值表达式。
function reactIntro(doc: string) {
  const script = doc.match(/<script defer src="data:text\/javascript;charset=utf-8;base64,([\w+/=]{1,220000})"><\/script>\s*<\/head>/i)
  if (!script) return ''
  try {
    const bytes = Uint8Array.from(atob(script[1]), (c) => c.charCodeAt(0))
    const js = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    const paragraphs = /\bReact\.createElement\(\s*['"]p['"]\s*,\s*(null|\{[^{}]{0,200}\})\s*,\s*(["'])([^"'\\\r\n]{4,240})\2\s*\)/g
    for (const [, props, , text] of js.matchAll(paragraphs)) {
      if (/\b(?:subtitle|description|tagline|intro|hint)\b/i.test(props) ||
          /^(?:使用|通过|支持|输入|选择|点击|记录|管理|拖动|按下|use |press |click )/i.test(text)) return text
    }
  } catch {
    // 无法识别的早期打包格式仍可展示标题。
  }
  return ''
}

// 只索引网页已公开的标题和简短介绍，不读取工作台中的命名、提示词和聊天记录。
export function galleryEntry(id: string, page: string, sha: string): GalleryEntry {
  const doc = decode(page.match(/\bsrcdoc="([^"]*)"/)?.[1] ?? '')
  const body = (doc.match(/<body\b[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? doc)
    .replace(/<!--[\s\S]*?-->|<(script|style|template)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
  const plain = (s: string) =>
    decode(s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]{1,500}>/g, '').replace(/&nbsp;/gi, ' ')).replace(/\s+/g, ' ').trim()
  const heading = body.match(/<h1\b([^>]*)>([\s\S]{1,500}?)<\/h1>/i)
  const afterTitle = heading ? body.slice((heading.index ?? 0) + heading[0].length) : ''
  const fallback = decode(page.match(/<title>([^<]+)<\/title>/)?.[1] ?? '')
  const title = plain(heading?.[2] ?? '') || (fallback === 'Mini Atoms · ' + id ? '' : fallback) || '未命名应用'
  const explicit = heading?.[1].match(/\sdata-description\s*=\s*(["'])(.{1,500}?)\1/i)?.[2]
  const subtitle = body.match(/<(p|div|span|small)\b[^>]{0,250}\b(?:subtitle|description|tagline|intro|lead)\b[^>]*>([\s\S]{1,500}?)<\/\1>/i)
  const first = afterTitle.match(/^\s*<p\b[^>]*>([\s\S]{1,500}?)<\/p>/i)
  const hint = body.match(/<p\b[^>]{0,250}\b(?:hint|instructions|tips)\b[^>]*>([\s\S]{1,500}?)<\/p>/i)
  const intro = [explicit, subtitle?.[2], first?.[1], hint?.[1]]
    .map((s) => plain(s ?? ''))
    .find((text) => text !== title && !missingDescription({ id, description: text }))
  const entry = { id, title: [...title].slice(0, 72).join(''), description: intro || reactIntro(doc), sha }
  return { ...entry, description: [...galleryDescription(entry)].slice(0, 120).join('') }
}

function checked(entries: GalleryEntry[]) {
  if (!Array.isArray(entries)) throw new Error('无法读取应用列表')
  const ids = new Set<string>()
  for (const app of entries) {
    if (
      !app ||
      typeof app.id !== 'string' ||
      !idPattern.test(app.id) ||
      ids.has(app.id) ||
      typeof app.title !== 'string' ||
      !app.title ||
      app.title.length > 160 ||
      typeof app.description !== 'string' ||
      app.description.length > 250 ||
      (app.sha !== undefined && (typeof app.sha !== 'string' || !/^[a-f0-9]{40}$/.test(app.sha)))
    )
      throw new Error('应用列表条目无效')
    ids.add(app.id)
  }
  return entries
}

// 缓存随静态首页一起发布，下一次仅需读取内容发生变化的项目。访客不需要 GitHub API。
export function readGallery(html: string): GalleryEntry[] {
  const data = html.match(/<script type="application\/json" id="catalog">([^<]+)<\/script>/)
  if (!html.startsWith(galleryMarker) || !data) throw new Error('无法确认首页归属')
  return checked(JSON.parse(data[1]))
}

const logo = `<svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="12" fill="#182323"/><g fill="none" stroke="white" stroke-width="2.1"><ellipse cx="20" cy="20" rx="14.8" ry="6"/><ellipse cx="20" cy="20" rx="14.8" ry="6" transform="rotate(60 20 20)"/><ellipse cx="20" cy="20" rx="14.8" ry="6" transform="rotate(120 20 20)"/></g><circle cx="20" cy="20" r="2.5" fill="#fff"/></svg>`
const arrow =
  '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 18 18 6M6 6h12v12"/></svg>'

// 封面仅使用内置矢量图案。列表不加载应用脚本、外部图片或嵌套预览。
function artwork() {
  const trees = Array.from({ length: 30 }, (_, i) => {
    const x = 10 + i * 20
    const y = 220 - Math.cos(i * 0.2) * 19 + 8 * Math.sin(i * 0.7)
    const scale = (0.32 + Math.cos(i * 0.84) * 0.13).toFixed(2)
    return `<use href="#fir" transform="translate(${x} ${Math.round(y)}) scale(${scale})"/>`
  }).join('')
  const books = [
    [162, 190, 253, 34, -3, '#224e49', '#33786b', '#e9bd65'],
    [186, 148, 222, 37, 2, '#cd5635', '#f48148', '#ffdb93'],
    [171, 109, 200, 34, -6, '#214364', '#39678c', '#f9c979'],
  ]
    .map(([x, y, w, h, deg, color, light, accent]) => {
      const width = Number(w),
        height = Number(h)
      return `<g transform="translate(${x} ${y}) rotate(${deg} ${width / 2} 18)">
      <path fill="${light}" d="M10 1 42 -11H${width + 26}L${w} 4Z"/>
      <path fill="${color}" d="M${w} 0H16Q-3 0 0 19Q1 ${h} 16 ${h}H${w}l27 -13V-11Z"/>
      <path fill="#fff0ca" d="M${w} 4l26 -12v25l-26 12h-60V4Z"/>
      <path fill="#e5bd8a" d="M${w} 4l26 -12v25l-26 12Z"/>
      <path stroke="#c49668" stroke-width="1.4" d="M${width - 57} 10h57m-57 6h57m-57 6h57" opacity=".6"/>
      <rect x="5" y="2" width="${width - 53}" height="${height - 5}" rx="9" fill="${color}"/>
      <path d="M20 3v${height - 6}m7 0V3m${width - 99} 0v${height - 6}" stroke="${accent}" stroke-width="2.4"/>
      <path d="M55 14h${width - 145}M69 21h${width - 174}" stroke="${accent}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M9 5h${width - 68}" stroke="white" opacity=".22" stroke-width="3"/>
    </g>`
    })
    .join('')
  return `<svg class="art" width="0" height="0" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#9bdae2"/><stop offset="1" stop-color="#ffefc4"/></linearGradient>
    <linearGradient id="paper" x1="0" x2="1" y1=".7" y2=".2"><stop stop-color="#ffd59f"/><stop offset="1" stop-color="#fff0cb"/></linearGradient>
    <path id="fir" d="M0 -88 -16 -53 -8 -55 -24 -30 -13 -33 -30 -4 -4 -7V2H4V-6L29 -3 13 -31 23 -29 8 -55 15 -52Z"/>
    <path id="star" d="M0-13Q1-1 11 0Q1 1 0 13Q-1 1-11 0Q-1-1 0-13"/>
    <g id="branch" fill="#387965">
      <path d="M0 0Q8-49-53-115" stroke="#315d50" stroke-width="3" fill="none"/>
      <path d="M-3-24Q-51-29-49-63Q-13-60-3-24M-19-66Q-52-59-67-89Q-33-94-19-66M-36-94Q-73-107-63-136Q-35-126-36-94"/>
      <path d="M-3-32Q-12-75 15-86Q22-54-3-32M-25-75Q-39-105-17-126Q-2-101-25-75" fill="#66935e"/>
    </g>
    <symbol id="travel" viewBox="0 0 600 280">
      <path fill="url(#sky)" d="M0 0h600v280H0z"/>
      <circle cx="385" cy="85" r="49" fill="#fff6c4"/><circle cx="385" cy="85" r="39" fill="#ffd27a"/>
      <path fill="#fffbeb" d="M15 63q4-12 26-10q19-28 47-5q18-11 32 7q23-4 31 8ZM443 44q6-8 19-6q13-19 33-3q14-3 23 9Z"/>
      <path d="m0 160 88-67 42 25 102-82 62 52 20-10 77 60 77-56 64 38 68-39v137H0Z" fill="#7badb2"/>
      <path d="m232 36 62 52 20-10 77 60 77-56 64 38 68-39v120H137Z" fill="#55969f"/>
      <path d="m169 87 63-51 62 52 20-10 36 28-36-13-17 11-37-21 3 11-29-26-10 20-8-13-34 24 8-16ZM419 118l49-36 38 23-36-9-7 14-7-6Z" fill="#fffae5"/>
      <path fill="#3c8083" d="m0 77 39 22 33-4 73 45 87-20 42 18 36-4 65 26 125-38 100-36v120H0z"/>
      <path fill="#1d6369" d="M0 126q125 3 214 46l86 7 98-19 74-25 128-19v89H0z"/>
      <path fill="#70bec2" d="M0 177h600v103H0z"/>
      <path d="M311 185h103m-86 6h60m-45 8h63m-75 11h36m-185-8h57m-24 8h52" stroke="#ffe9ab" stroke-width="3" stroke-linecap="round"/>
      <path d="M0 148 110 174 230 185 268 207 0 233ZM600 142 425 185 407 200 600 236Z" fill="#285f5e"/>
      <g fill="#174e50">${trees}</g>
      <path d="M0 227H600V280H0Z" fill="#20494b"/>
      <g fill="#d4ab79">${Array.from({ length: 9 }, (_, i) => `<path transform="translate(${i * 72 - 20} 234)" d="M0 0h72v46H62V30a26 26 0 0 0-52 0v16H0Z"/>`).join('')}</g>
      <path d="M0 232H600" stroke="#183e40" stroke-width="7"/>
      <g transform="translate(184 191)"><path d="M0 8h233q20 1 35 21l-5 8H0Z" fill="#c04935"/>
      <path d="M1 5h228q19 1 29 14H0Z" fill="#fff2cb"/>
      <path d="M1 21h262" stroke="#ffd87c" stroke-width="4"/>
      <path d="M0 5h229q14 1 22 8" stroke="#264d51" stroke-width="4" fill="none"/>
      ${Array.from({ length: 15 }, (_, i) => `<rect x="${6 + i * 15}" y="10" width="10" height="9" rx="1.5" fill="#26545d"/>`).join('')}
      <path d="M231 10h11l10 9h-21ZM77 4h5v33h-5ZM156 4h5v33h-5Z" fill="#203f46"/>
      <circle cx="261" cy="29" r="3" fill="#ffdd7c"/></g>
      <g fill="#143f42"><use href="#fir" transform="translate(60 287) scale(1.95)"/><use href="#fir" transform="translate(113 285) scale(1.27)"/><use href="#fir" transform="translate(545 286) scale(1.8)"/><use href="#fir" transform="translate(489 282) scale(.85)"/></g>
      <path d="M290 38q10 0 14 6q1-7 11-9m2-13q7 0 9 5q1-6 9-7M120 83q7 0 10 5q2-6 9-7" stroke="#335b62" stroke-width="2.3" stroke-linecap="round" fill="none"/>
    </symbol>
    <symbol id="reading" viewBox="0 0 600 280">
      <path fill="url(#paper)" d="M0 0h600v280H0z"/>
      <circle cx="292" cy="151" r="128" fill="#fff1ca"/>
      <path d="M0 224Q252 187 600 214V280H0Z" fill="#eeb16d"/>
      <path d="M0 235Q327 214 600 259V280H0Z" fill="#e49b62"/>
      <ellipse cx="321" cy="230" rx="211" ry="14" fill="#ab5634" opacity=".32"/>
      <use href="#branch" transform="translate(182 226) rotate(-10) scale(1.1)"/>
      <use href="#branch" transform="translate(422 204) scale(-1.18 1.18) rotate(-8)"/>
      ${books}
      <path d="M330 151h16v38l-8-6-8 6Z" fill="#f8c753"/>
      <g transform="translate(387 164)">
        <path d="M57 12q43-16 35 12Q89 45 61 43" fill="none" stroke="#fff9df" stroke-width="10"/>
        <path d="M0 0h74L69 53Q68 67 38 67T5 53Z" fill="#fff8dd"/>
        <path d="M51 4h23l-5 49q-1 12-28 14Z" fill="#f2d39f"/>
        <ellipse cx="37" cy="0" rx="37" ry="9" fill="#fffbea"/><ellipse cx="37" cy="1" rx="31" ry="6" fill="#955735"/>
        <use href="#star" transform="translate(31 35) scale(1.15)" fill="#d46133"/>
        <path d="M29 -19c-24-24 24-26 4-54m12 52c-12-17 13-21 6-37" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/>
      </g>
      <g fill="#c37c2f"><use href="#star" x="151" y="69"/><use href="#star" x="361" y="48"/><use href="#star" x="527" y="158"/></g>
      <g fill="#fffbea"><use href="#star" x="81" y="155"/><use href="#star" x="280" y="53"/><use href="#star" x="485" y="49"/></g>
      <path d="M167 250l133-9 24 4-23 6-133 10Z" fill="#f4cb51"/><path d="m167 250 15-1 1 11-15 1Z" fill="#a63b2f"/><path d="m300 241 24 4-23 6Z" fill="#fae3b5"/>
    </symbol>
    <symbol id="studio" viewBox="0 0 600 280">
      <path fill="var(--paper)" d="M0 0h600v280H0z"/>
      <circle cx="300" cy="140" r="125" fill="#fff" opacity=".34"/>
      <g transform="rotate(-9 300 140)">
        <rect x="180" y="66" width="244" height="162" rx="20" fill="var(--ink)" opacity=".27"/>
        <rect x="178" y="53" width="244" height="162" rx="20" fill="#fffdf8"/>
        <path d="M178 88h244" stroke="var(--paper)" stroke-width="3"/>
        <path d="M196 70h32" stroke="var(--ink)" stroke-dasharray=".1 12" stroke-width="7" stroke-linecap="round"/>
        <rect x="197" y="109" width="69" height="86" rx="11" fill="var(--paper)"/>
        <path d="M286 119h90m-90 19h108m-108 19h68" stroke="var(--ink)" opacity=".5" stroke-width="7" stroke-linecap="round"/>
        <path d="M397 210l-5-55 48 29-23 4Z" stroke="var(--ink)" fill="var(--ink)" stroke-width="5" stroke-linejoin="round"/>
      </g>
      <g fill="var(--ink)"><use href="#star" x="120" y="106"/><use href="#star" x="464" y="181"/><use href="#star" x="389" y="51"/></g>
    </symbol>
  </defs></svg>`
}

function card(app: GalleryEntry) {
  const { id, title } = app
  const description = galleryDescription(app)
  const text = title + ' ' + description
  const cover = /旅[行游]|行程|trip|travel/i.test(text)
    ? 'travel'
    : /书|阅读|读书|book|reading/i.test(text)
      ? 'reading'
      : 'studio'
  const colors = [
    '#dfd8ff;--ink:#554796',
    '#c1ead4;--ink:#247967',
    '#f9cdc9;--ink:#a04459',
    '#c6e0ff;--ink:#325787',
  ]
  const hash = [...id].reduce((a, b) => (31 * a + b.charCodeAt(0)) >>> 0, 0)
  return `<a class="card" data-id="${id}" href="./${id}/">
    <div class="cover"><svg aria-hidden="true" viewBox="0 0 600 280" style="--paper:${colors[hash % colors.length]}"><use href="#${cover}"/></svg></div>
    <div class="info"><div><h2>${escape(title)}</h2><p>${escape(description)}</p></div><span class="open">${arrow}</span></div>
  </a>`
}

const styles = `
*{box-sizing:border-box}
:root{color-scheme:light;font:16px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;color:#192827;background:#f8f9f6}
body,h1,h2,p{margin:0}
a{color:inherit;text-decoration:none}
button,input{font:inherit;color:inherit}
[hidden]{display:none!important}
.art{position:absolute;overflow:hidden}
.wrap{width:min(1080px,89%);margin:auto}
header{border-bottom:1px solid #e2e6e1}
nav,.brand,.repo,.heading,h1,label,.info,.open,footer{display:flex;align-items:center}
nav,.heading,.info,footer{justify-content:space-between}
nav{height:82px}
.brand{gap:12px;font-size:21px;letter-spacing:-.8px;font-weight:700}
.repo{gap:7px;color:#52605e;font-size:14px;font-weight:500}
.repo svg:last-child{width:16px;height:16px}
.repo:hover{text-decoration:underline;text-underline-offset:4px}
.heading{margin:57px 0 29px;gap:20px;flex-wrap:wrap}
h1{font-size:36px;letter-spacing:-1.6px;line-height:1.35;gap:14px;font-weight:700}
#count{background:#e7ece6;color:#52615b;border-radius:10px;font-size:16px;line-height:30px;text-align:center;padding:0 10px;min-width:30px;letter-spacing:0;font-weight:600}
label{width:294px;max-width:100%;gap:10px;background:#fff;color:#7c8683;padding:0 13px 0 15px;height:44px;border:1px solid #dfe4de;border-radius:13px;box-shadow:0 2px 3px #18292703}
label:focus-within{border-color:#708e85;box-shadow:0 0 0 3px #dceae3}
input{flex:1;font-size:14px;border:0;outline:0;min-width:0;color:#192827;background:transparent}
input::placeholder{color:#87908c}
kbd{font-family:inherit;font-size:13px;line-height:20px;border:1px solid #e2e7e1;min-width:21px;text-align:center;border-radius:5px;background:#f8f9f6}
input:not(:placeholder-shown)+kbd{display:none}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:28px}
.card{display:flex;flex-direction:column;min-width:0;border-radius:21px;background:white;overflow:hidden;box-shadow:0 4px 11px #19252306,0 1px 3px #19252306;border:1px solid #e1e5df;transition:box-shadow .22s,transform .22s}
.cover{overflow:hidden}
.cover svg{display:block;width:100%;height:auto;transition:transform .35s}
.info{flex:1;align-items:flex-start;padding:23px 24px 27px;gap:17px}
.info>div{min-width:0}
h2,p{overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
h2{font-size:22px;line-height:1.45;letter-spacing:-.4px}
p{margin-top:5px;color:#68736f;font-size:14px;line-height:1.7}
.open{flex:none;justify-content:center;width:39px;height:39px;margin-top:2px;border:1px solid #e5e8e2;border-radius:50%;transition:background .18s,color .18s}
@media(hover:hover){.card:hover{transform:translateY(-4px);box-shadow:0 12px 26px #19252310,0 3px 5px #19252305}.card:hover .cover svg{transform:scale(1.025)}.card:hover .open{background:#192827;color:white}}
a:focus-visible,button:focus-visible{outline:3px solid #36816e;outline-offset:4px}
#empty{text-align:center;padding:72px 10px;color:#596761}
button{display:block;margin:14px auto;background:white;padding:7px 16px;border-radius:10px;border:1px solid #dbe2da;font-size:14px;cursor:pointer}
footer{margin-top:60px;padding:22px 0 35px;border-top:1px solid #e1e6df;color:#74817c;font-size:13px}
footer a:hover{text-decoration:underline}
@media(min-width:960px){.many{grid-template-columns:repeat(3,minmax(0,1fr));gap:24px}.many .info{padding:18px 20px 23px;gap:10px}.many h2{font-size:20px}}
@media(max-width:800px){.grid{gap:18px}.info{padding:17px 17px 21px;gap:9px}.info p{font-size:13px}h2{font-size:20px}}
@media(max-width:680px){.wrap{width:90%}nav{height:66px}.brand{font-size:18px;gap:9px}.brand svg{width:31px}.repo{font-size:13px;gap:5px}.heading{margin:29px 0 19px;gap:17px}h1{font-size:28px;gap:10px}#count{font-size:14px;line-height:24px;min-width:24px;padding:0 7px;border-radius:7px}label{width:100%}kbd{display:none}input{font-size:16px}.grid{grid-template-columns:minmax(0,1fr)}.card{border-radius:17px}.open{width:34px;height:34px}footer{margin-top:34px}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
`

const search = `
const field = document.querySelector('input')
const cards = [...document.querySelectorAll('.card')]
const empty = document.querySelector('#empty')
const count = document.querySelector('#count')
function filter() {
  const query = field.value.trim().toLowerCase()
  let shown = 0
  for (const card of cards) {
    card.hidden = !(card.dataset.id + ' ' + card.textContent).toLowerCase().includes(query)
    if (!card.hidden) shown++
  }
  count.textContent = String(shown)
  empty.hidden = shown > 0
}
function reset() { field.value = ''; filter(); field.focus() }
document.querySelector('button').addEventListener('click',reset)
field.addEventListener('input',filter)
document.addEventListener('keydown',e=>{
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
  if (e.key === '/' && e.target !== field) { e.preventDefault(); field.focus() }
  if (e.key === 'Escape' && e.target === field) reset()
})
window.addEventListener('pageshow',filter)
filter()`

export function galleryDocument(entries: GalleryEntry[], repo = 'Clarkliang/mini-atoms-projects') {
  checked(entries)
  if (!/^[A-Za-z0-9-]+\/mini-atoms-projects$/.test(repo)) throw new Error('无效仓库')
  const data = JSON.stringify(entries).replaceAll('<', '\\u003c')
  return (
    galleryMarker +
    `<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<title>应用广场 · Mini Atoms</title>
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(logo.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '))}">
<style>${styles}</style></head>
<body>${artwork()}
<header><nav class="wrap"><a class="brand" href="./">${logo}Mini Atoms</a>
<a class="repo" href="https://github.com/${repo}" target="_blank" rel="noreferrer">
<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 6-6 6 6 6m10-12 6 6-6 6M14 3l-4 18"/></svg>应用源码${arrow}</a></nav></header>
<main class="wrap">
  <div class="heading"><h1>应用广场<span id="count" aria-live="polite">${entries.length}</span></h1>
  <label><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/></svg>
  <input type="search" aria-label="搜索应用" placeholder="搜索应用" autocomplete="off" aria-keyshortcuts="/"><kbd aria-hidden="true">/</kbd></label></div>
  <div class="grid${entries.length >= 3 ? ' many' : ''}">${entries.map(card).join('\n')}</div>
  <section id="empty" hidden>${entries.length ? '没有找到匹配的应用' : '还没有已发布的应用'}<button type="button" ${entries.length ? '' : 'hidden'}>清空搜索</button></section>
  <footer><span>由 Mini Atoms 生成</span><a href="https://github.com/${repo.split('/')[0]}/mini-atoms#readme" target="_blank" rel="noreferrer">了解工作台 ↗</a></footer>
</main>
<script type="application/json" id="catalog">${data}</script>
<script>${search}</script></body></html>
`
  )
}
