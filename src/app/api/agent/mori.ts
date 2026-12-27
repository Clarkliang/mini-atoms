// 离线样例与模型生成物遵守同一份文件和沙箱协议。
const drinks = [
  { name: '燕麦拿铁', en: 'Oat Latte', price: 28 },
  { name: '冰美式', en: 'Iced Americano', price: 22 },
  { name: '抹茶拿铁', en: 'Matcha Latte', price: 30 },
]

const hills = `<svg class="hills" viewBox="-1600 0 2400 200" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
  <defs>
    <path id="fir" d="M0 0 -5 14 -3 13 -9 25 -5 24 -13 40 -8 38 -16 53 -2 51 -2 61 2 61 2 51 16 53 8 38 13 40 5 24 9 25 3 13 5 14Z"/>
    <g id="grove">
      <use href="#fir" transform="translate(0 24) scale(.62)"/>
      <use href="#fir" x="16"/>
      <use href="#fir" transform="translate(33 19) scale(.72)"/>
    </g>
  </defs>
  <circle cx="590" cy="82" r="46" fill="#eb925d"/>
  <path fill="#dde0c3" d="M-1600 145Q-470 95 -200 143T170 146T380 121Q405 115 455 96L477 93 531 76 553 85 571 86 649 108 800 80V200H-1600Z"/>
  <path fill="#aebea0" d="M-1600 162Q-340 121 -210 164T80 160T394 157L488 125 522 129 569 107 598 101 638 78 654 75 720 38 745 31 800 2V200H-1600Z"/>
  <path fill="#769782" d="M-1600 180Q-440 143 -205 178T100 173T378 161Q476 134 519 140T606 134L711 94 740 68 800 45V200H-1600Z"/>
  <path fill="#476e60" d="M-1600 159Q-690 202 -522 183T-146 194T203 194Q319 184 393 155T535 161Q601 182 680 120T800 97V200H-1600Z"/>
  <g fill="#476e60">
    <use href="#grove" transform="translate(411 121) scale(.56)"/>
    <use href="#grove" transform="translate(434 107) scale(.8)"/>
    <use href="#grove" transform="translate(462 119) scale(.6)"/>
    <use href="#grove" transform="translate(638 95) scale(.94)"/>
    <use href="#grove" transform="translate(673 83) scale(.72)"/>
    <use href="#grove" transform="translate(690 40) scale(1.3)"/>
  </g>
  <path fill="#1c493d" d="M-1600 182Q-598 205 -512 190T-264 202T25 205L337 202Q422 173 499 177T656 160Q731 124 800 106V200H-1600Z"/>
  <g fill="#1c493d">
    <use href="#grove" transform="translate(533 146) scale(.6)"/>
    <use href="#grove" transform="translate(561 127) scale(.93)"/>
    <use href="#grove" transform="translate(591 145) scale(.54)"/>
    <use href="#grove" transform="translate(670 109) scale(.7)"/>
    <use href="#grove" transform="translate(704 49) scale(1.66)"/>
    <use href="#grove" transform="translate(753 -6) scale(2.32)"/>
  </g>
  <path d="M442 53q8-2 14 4 1-7 11-10m18-10q4-2 10 2 1-4 6-5m-8 27q8-3 13 3 3-6 8-6" stroke="#365348" fill="none" stroke-width="2" stroke-linecap="round"/>
</svg>`

const cups = [
  `<defs>
    <linearGradient id="clay"><stop stop-color="#e4ae78"/><stop offset=".28" stop-color="#ffe6ba"/><stop offset="1" stop-color="#cf8656"/></linearGradient>
    <g id="bean" stroke="#713c27" fill="#95522c" stroke-width="1.5">
      <ellipse rx="11" ry="7"/><path d="M-10 0C1 5 -2-4 10 0" stroke="#f5c58c" fill="none"/>
    </g>
  </defs>
  <g stroke="#67442d" stroke-width="2" stroke-linejoin="round">
    <ellipse cx="98" cy="120" rx="73" ry="17" fill="#dcae77"/>
    <ellipse cx="98" cy="116" rx="74" ry="18" fill="#fff6db"/>
    <path d="M141 61C187 38 187 102 142 101L143 91C171 90 172 57 141 72Z" fill="#ffe6ba"/>
    <path d="M37 52C40 98 51 119 91 122S145 99 148 52Z" fill="url(#clay)"/>
    <ellipse cx="92.5" cy="52" rx="55.5" ry="18" fill="#fff8e5"/>
    <ellipse cx="92.5" cy="54" rx="49" ry="13" fill="#b86431" stroke-width="1.3"/>
  </g>
  <path fill="#fff2ce" d="M113 49Q103 43 93 49 83 43 73 49T93 64Q121 56 113 49Z"/>
  <path fill="#b86431" d="M119 52Q100 53 93 59 83 53 67 52 81 54 93 62 106 55 119 52"/>
  <path d="M48 75q3 17 14 27" stroke="#fff6dd" stroke-width="4" fill="none" stroke-linecap="round"/>
  <use href="#bean" transform="translate(150 124) rotate(-35)"/><use href="#bean" transform="translate(165 132) rotate(17)"/>`,
  `<defs>
    <linearGradient id="espresso" x2="0" y2="1"><stop stop-color="#ce7935"/><stop offset=".58" stop-color="#773217"/><stop offset="1" stop-color="#3e1e14"/></linearGradient>
    <rect id="ice" width="29" height="26" rx="6" fill="#f6ba6f" fill-opacity=".78" stroke="#ffdda5" stroke-width="2"/>
  </defs>
  <path d="M56 34Q95 16 144 34L136 122Q99 138 64 122Z" fill="#fff5da" stroke="#72492d" stroke-width="2"/>
  <path d="M60 46H140L132 117Q100 132 68 117Z" fill="url(#espresso)"/>
  <ellipse cx="100" cy="46" rx="40" ry="9" fill="#90401c"/>
  <use href="#ice" transform="translate(66 47) rotate(-19)"/>
  <use href="#ice" transform="translate(108 34) rotate(17)"/>
  <use href="#ice" transform="translate(94 60) rotate(-22)" opacity=".7"/>
  <use href="#ice" transform="translate(80 23) rotate(12)"/>
  <path d="M55 34Q80 47 144 34" stroke="#805b34" fill="none" stroke-width="2"/>
  <path d="M67 46L72 104M73 111L73 115M135 48L132 80" fill="none" stroke="#fff8e5" stroke-linecap="round" stroke-width="4" opacity=".74"/>`,
  `<defs>
    <linearGradient id="tea" x2="0" y2="1"><stop stop-color="#446531"/><stop offset=".4" stop-color="#8fa348"/><stop offset=".8" stop-color="#ebdca3"/><stop offset="1" stop-color="#fff3d6"/></linearGradient>
  </defs>
  <path d="M56 34Q95 16 144 34L136 122Q99 138 64 122Z" fill="#fffae8" stroke="#545631" stroke-width="2"/>
  <path d="M60 41H140L132 117Q100 132 68 117Z" fill="url(#tea)"/>
  <path d="M62 50C84 48 74 82 89 84S92 56 112 70 122 87 137 66L139 40H61Z" fill="#728637"/>
  <ellipse cx="100" cy="41" rx="40" ry="8" fill="#536823"/>
  <path d="M55 34Q80 47 144 34" stroke="#545631" fill="none" stroke-width="2"/>
  <path d="M67 46L72 104M73 111L73 115M135 48L132 80" fill="none" stroke="#fff8e5" stroke-linecap="round" stroke-width="4" opacity=".8"/>
  <path d="M128 129Q124 105 157 96Q158 123 128 129M128 129Q149 111 173 128Q152 139 128 129" fill="#728637" stroke="#384e29" stroke-width="1.5"/>
  <path d="M128 129L151 104M129 129L164 127" stroke="#eff1bf"/>`,
]

function card(item: (typeof drinks)[number], index: number) {
  const suffix = index ? '-' + index : ''
  return `<article>
    <svg class="drink" viewBox="0 0 200 160" aria-hidden="true">
      <ellipse cx="100" cy="130" rx="72" ry="9" fill="#765634" opacity=".12"/>
      ${cups[index]}
    </svg>
    <div class="name"><h3>${item.name}</h3><span lang="en">${item.en}</span></div>
    <strong>¥${item.price}</strong>
    <div class="stepper">
      <button id="less${suffix}" aria-label="减少一杯${item.name}">−</button>
      <span id="qty${index}">0</span>
      <button id="more${suffix}" aria-label="增加一杯${item.name}">+</button>
    </div>
  </article>`
}

const service = `<div class="service" role="radiogroup" aria-label="取餐方式">
    <label for="here"><input type="radio" id="here" name="service" checked>堂食</label>
    <label for="pack"><input type="radio" id="pack" name="service">外带</label>
  </div>`

const css = `* { box-sizing:border-box }
[hidden] { display:none !important }
body {
  margin:0;
  --pine:#143f32;
  --quiet:#687163;
  color:var(--pine);
  background:#faf7ee;
  font:15px/1.45 system-ui, sans-serif;
  font-variant-numeric:tabular-nums;
}
h1, h2, h3, p { margin:0 }
button { border:0; font:inherit; color:inherit; cursor:pointer; transition:transform .16s }
button:disabled { opacity:.48; cursor:default }
button:focus-visible, label:has(:focus-visible) { outline:3px solid #e49048; outline-offset:3px }
button:enabled:active { transform:scale(.95) }
header {
  position:relative;
  display:flex;
  align-items:center;
  isolation:isolate;
  background:#f6ecd5;
  height:clamp(142px,min(24vh,27vw),224px);
}
.hills { position:absolute; right:0; bottom:0; width:100%; height:100%; z-index:-1 }
.brand, main { width:min(100% - 9vw, 1040px); margin:auto }
.brand { padding-bottom:1.5em }
h1 { font:700 clamp(48px,min(8vw,10vh),86px)/.97 Georgia,serif; letter-spacing:-.06em }
.brand p { font:600 12px/1.5 system-ui; letter-spacing:.64em; margin:8px 0 0 .28em }
nav, footer, .stepper, .actions, .bill, .line { display:flex; justify-content:space-between; align-items:center }
nav { margin:clamp(18px,3.3vh,34px) 0 clamp(14px,2.6vh,24px); min-height:36px }
h2 { font-size:21px; letter-spacing:.02em }
.service { display:flex; background:#eae8db; padding:3px; border-radius:24px; font-size:13px }
.service label { position:relative; padding:6px 18px; border-radius:20px; cursor:pointer }
.service label:has(:checked) { color:white; background:var(--pine) }
.service input { position:absolute; inset:0; width:100%; height:100%; opacity:0; margin:0; cursor:pointer }
.menu { display:grid; gap:clamp(12px,2.2vw,26px); grid-template-columns:repeat(3,1fr) }
article {
  display:grid; align-items:center; grid-template-columns:1fr auto;
  gap:14px 5px; padding:clamp(13px,2.15vw,24px);
  background:#fffdf7; border:1px solid #e9e3d4; border-radius:19px;
  box-shadow:0 3px 6px #48300504;
}
.drink {
  grid-column:1/-1;
  border-radius:13px;
  width:100%; height:clamp(112px,21vh,208px);
  background:#f4e5d0;
}
article:nth-child(2) .drink { background:#f1dfcf }
article:nth-child(3) .drink { background:#e6ead6 }
.name { grid-column:1/-1 }
h3 { font-size:18px; margin-bottom:1px }
.name span { color:var(--quiet); font:italic 15px Georgia,serif }
strong { font-weight:650; font-size:21px }
.stepper { gap:4px; font-size:15px; font-weight:600 }
.stepper span { width:2ch; text-align:center }
.stepper button {
  display:grid; place-content:center; border-radius:50%; width:34px; height:34px;
  font-size:21px; font-weight:400; border:1px solid #c8cbbd;
  background:transparent; line-height:1;
}
.stepper button:last-child { background:var(--pine); color:#fff; border:0 }
.stepper button:enabled:hover { background:#35705a; color:#fff }
footer {
  position:sticky; bottom:12px; margin:clamp(20px,4vh,42px) 0 22px; padding:19px 23px;
  background:var(--pine); color:#fffdf4; border-radius:18px;
  gap:10px; box-shadow:0 8px 20px #20372019;
}
.bill { justify-content:flex-start; gap:15px }
#cups { font-size:14px; border-right:1px solid #ffffff50; padding-right:15px }
#total { font-size:21px; font-weight:600 }
#detail { font-size:13px; color:#d2e2d4; margin-top:3px }
#checkout, .actions button { font-size:15px; font-weight:600; border-radius:30px; padding:12px 22px }
#checkout { color:var(--pine); background:#fff7df; display:flex; align-items:center; gap:10px; white-space:nowrap }
#checkout:disabled { opacity:.7 }
#checkout:enabled:hover { background:#f4d599 }
dialog {
  width:min(92%,370px); border:0; padding:28px; background:#fffdf5;
  color:var(--pine); border-radius:22px; text-align:center;
}
dialog::backdrop { background:#10291f70; backdrop-filter:blur(3px) }
dialog p { color:var(--quiet); font-size:14px; margin:8px 0 18px }
.line { font-size:15px; margin:12px 0 }
#due { padding-top:14px; border-top:1px dashed #cdc7b9; margin-bottom:25px }
.actions { gap:10px }
.actions button { flex:1; padding-inline:9px; background:#eae8db }
.actions button:last-child { background:var(--pine); color:white }
.done { display:grid; place-items:center; margin:0 auto 20px; width:64px; aspect-ratio:1; border-radius:50%; background:#e6ead6 }
@media (min-width:641px) and (max-height:660px) {
  article { gap:10px 5px; padding:14px }
  footer { margin:18px 0; padding-block:14px }
}
@media (max-height:600px) {
  footer { position:static }
}
@media (max-width:640px) {
  header { height:clamp(96px,min(34vw,19vh),148px) }
  .brand { padding:0 0 1.2em 5px }
  h1 { font-size:min(10.5vw,41px) }
  .brand p { font-size:10px; letter-spacing:.56em; margin-top:5px }
  h2 { font-size:18px }
  .menu { grid-template-columns:1fr; gap:10px }
  article { padding:10px; grid-template-columns:clamp(68px,20vw,94px) 1fr auto; gap:4px 12px; border-radius:15px }
  .drink { grid-column:1; grid-row:1/3; height:auto; aspect-ratio:1; border-radius:10px }
  .name { grid-column:2; align-self:end }
  h3 { font-size:16px; margin:0 }
  .name span { font-size:13px }
  strong { font-size:17px; align-self:start }
  .stepper { grid-column:3; grid-row:1/3 }
  .stepper button { width:32px; height:32px }
  footer { padding:15px; border-radius:15px; bottom:8px }
  #total { font-size:18px }
  #checkout { padding:11px 16px }
  .bill { gap:10px }
  #cups { padding-right:10px; font-size:13px }
  #detail { font-size:12px }
}
@media (max-width:365px) {
  .name span { display:none }
  article { gap:2px 7px }
  .stepper { gap:1px }
  #checkout { padding-inline:13px }
  #checkout svg { display:none }
}
@media (max-width:290px) {
  .drink { display:none }
  article { grid-template-columns:0 1fr auto }
  #cups { display:none }
}`

export function mori(version: 1 | 2) {
  const html = `<header>
  ${hills}
  <div class="brand"><h1>MORI</h1><p>COFFEE</p></div>
</header>
<main>
  <nav><h2>今日菜单</h2>${version === 2 ? service : ''}</nav>
  <div class="menu">${drinks.map(card).join('\n')}</div>
  <footer>
    <div aria-live="polite">
      <div class="bill"><span id="cups"></span><span id="total"></span></div>
      ${version === 2 ? '<div id="detail"></div>' : ''}
    </div>
    <button id="checkout">去结算 <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg></button>
  </footer>
</main>
<dialog id="order" aria-labelledby="heading">
  <h2 id="heading"></h2>
  <section id="review">
    <p id="service"></p>
    ${drinks.map((d, i) => `<div class="line" id="line${i}"><span>${d.name} × <span id="n${i}"></span></span><b id="sub${i}"></b></div>`).join('\n    ')}
    ${version === 2 ? '<div class="line"><span>包装费</span><b id="fee"></b></div>' : ''}
    <div class="line" id="due"><b>合计</b><strong id="amount"></strong></div>
    <div class="actions"><button id="back">返回修改</button><button id="confirm">确认订单</button></div>
  </section>
  <section id="complete" hidden>
    <div class="done"><svg width="38" height="38" viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12 5 5 11-11" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg></div>
    <p>本次为模拟点单，未实际扣款。</p>
    <div class="actions"><button id="again">再点一单</button></div>
  </section>
</dialog>`

  const js = `const el = id => document.getElementById(id);
const price = ${JSON.stringify(drinks.map((d) => d.price))};
const qty = [0, 0, 0];

function draw() {
  let cups = 0, subtotal = 0;
  qty.forEach((count, i) => {
    const suffix = i === 0 ? '' : '-' + i;
    cups += count;
    subtotal += count * price[i];
    el('qty' + i).textContent = count;
    el('less' + suffix).disabled = count === 0;
    el('more' + suffix).disabled = count === 99;
    el('line' + i).hidden = count === 0;
    el('n' + i).textContent = count;
    el('sub' + i).textContent = '¥' + count * price[i];
  });
  ${
    version === 2
      ? `const pack = el('pack').checked;
  const fee = pack && cups > 0 ? 2 : 0;
  el('detail').textContent = '饮品 ¥' + subtotal + '  ·  包装费 ¥' + fee;
  el('service').textContent = (pack ? '外带' : '堂食') + ' · 共 ' + cups + ' 杯';
  el('fee').textContent = '¥' + fee;`
      : `const fee = 0;
  el('service').textContent = '共 ' + cups + ' 杯';`
  }
  el('cups').textContent = '共 ' + cups + ' 杯';
  el('total').textContent = '合计 ¥' + (subtotal + fee);
  el('amount').textContent = '¥' + (subtotal + fee);
  el('checkout').disabled = cups === 0;
}

qty.forEach((_, i) => {
  const suffix = i === 0 ? '' : '-' + i;
  el('less' + suffix).onclick = () => { if (qty[i] > 0) qty[i]--; draw(); };
  el('more' + suffix).onclick = () => { if (qty[i] < 99) qty[i]++; draw(); };
});
${version === 2 ? "el('pack').onchange = el('here').onchange = draw;" : ''}
el('checkout').onclick = () => {
  el('heading').textContent = '确认订单';
  el('review').hidden = false;
  el('complete').hidden = true;
  el('order').showModal();
};
el('back').onclick = () => el('order').close();
el('confirm').onclick = () => {
  el('heading').textContent = '订单已确认';
  el('review').hidden = true;
  el('complete').hidden = false;
  qty.fill(0);
  draw();
  el('again').focus();
};
el('again').onclick = () => el('order').close();
draw();`
  return { html, css, js }
}

// 所有环境都可看这两份固定样例。只接受明确的版本号，不尝试解释用户需求。
export function sample(version: 1 | 2) {
  const files = mori(version)
  return {
    mode: 'sample' as const,
    tool: 'write_files',
    version,
    summary:
      version === 1
        ? '完成 MORI 咖啡点单页，支持三款饮品、实时计价和订单确认。'
        : '新增堂食与外带切换。外带每单加收 2 元包装费，空单不收费。',
    files: (['html', 'css', 'js'] as const).map((name) => ({ name, content: files[name] })),
  }
}
