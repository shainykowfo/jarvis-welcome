// Pictures of the window for a check: electron . --hidden-test --out=<folder>. The window is drawn in memory.
const fs = require('fs'), path = require('path'), out = process.argv.find(a => a.startsWith('--out=')).slice(6), wait = ms => new Promise(r => setTimeout(r, ms));
module.exports = async (win, app) => {
  fs.mkdirSync(out, { recursive: true }); win.setContentSize(...(process.argv.find(a => a.startsWith('--size=')) || '--size=1120,720').slice(7).split(',').map(Number)); await wait(6000);
  for (const l of ['en', 'ru']) {
    await win.webContents.executeJavaScript(`send({ do: 'set', key: 'lang', value: '${l}' })`); await wait(900);
    const r = await win.webContents.executeJavaScript(`({ text: document.body.innerText + [...document.querySelectorAll('[aria-label],[placeholder]')].map(e => e.ariaLabel + ' ' + (e.placeholder || '')).join(' '), over: [...document.querySelectorAll('.row,#live,#set,button')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.id || e.textContent.slice(0, 40)), scroll: document.querySelector('#set').scrollHeight - document.querySelector('#set').clientHeight })`);
    const cyr = l === 'en' ? (r.text.match(/[А-Яа-яЁё]+/g) || []) : []; console.log(l, 'russian in english:', cyr.length, cyr.join(' '), '| overflow:', r.over.join(';') || 'none', '| scroll', r.scroll);
    fs.writeFileSync(path.join(out, `window-${l}.png`), (await win.webContents.capturePage()).toPNG());
  }
  app.quit();
};
