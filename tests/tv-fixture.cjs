'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const root = path.join(__dirname, '../app');

// Exercise the shipped UI and remote handlers without any live website traffic.
module.exports = async function run(test, setup = () => {}) {
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH});
  try {
    const page = await browser.newPage({viewport: {width:1920,height:1080}});
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.setDefaultTimeout(4500);
    await page.route('**/*', route => {
      const u = new URL(route.request().url());
      if (u.hostname !== 'tv.test') return route.abort();
      const file = path.join(root, u.pathname === '/' ? 'index.html' : u.pathname.slice(1));
      if (u.pathname === '/js/catalogue-index.js')
        return route.fulfill({contentType:'text/javascript', body:'window.FL_CATALOGUE={movies:[],series:[]}'});
      if (u.pathname === '/js/app.js') {
        const prelude = "(" + function configure() {
          window.movie = i => ({url: 'https://farsiplex.com/movie/film-' + i + '/',title:'Film ' + i, image:''});
          window.show = i => ({url:'https://farsiplex.com/tvshow/show-' + i + '/', title:'Show ' + i, episodeCount:2, _datesCheckedAt: Date.now()});
          FP.catalogue = async () => ({posts:[show(1),movie(1),movie(2),show(2),movie(3)]});
          FP.detail = async p => ({...p, episodes:[],seasons:[],watch:'fixture',related:[movie(8),movie(9)]});
          TVExperience.checkFollowing = () => {};
        }.toString() + ")();\n(" + setup.toString() + ")();\n";
        return route.fulfill({contentType:'text/javascript',body:prelude + fs.readFileSync(file,'utf8')});
      }
      return fs.existsSync(file) ? route.fulfill({path:file}) : route.fulfill({status:404,body:''});
    });
    await page.goto('http://tv.test/');
    const key = code => page.evaluate(keyCode => document.dispatchEvent(new KeyboardEvent('keydown',{keyCode,bubbles:true,cancelable:true})),code);
    const focus = selector => page.evaluate(selector => FPTV.focus(document.querySelector(selector)),selector);
    await test({page,key,focus,errors});
    if(errors.length) throw Error(errors.join('\n'));
  } finally { await browser.close(); }
};
