'use strict';
const assert = require('node:assert/strict');
const run = require('./tv-fixture.cjs');

run(async ({page,key,focus}) => {
  const records = () => page.evaluate(() => JSON.parse(localStorage.getItem('farsiplex.saved')));
  const toggle = page.locator('.actions button').filter({hasText:/Save/});
  await page.waitForSelector('.home-row .tile');
  await page.evaluate(() => {
    const hidden = {...show(3),episodeCount:0};
    localStorage.setItem('farsiplex.saved',JSON.stringify([hidden,movie('1-ab12cd34')]));
    FPTV.detail(movie(2),true);
  });
  await toggle.click();
  assert.deepEqual((await records()).map(x => x.title),['Film 2','Show 3','Film 1-ab12cd34'],'saving must preserve a temporarily empty series');
  await key(10009);
  await page.evaluate(() => FPTV.detail(movie('1-ff99aabb'),true));
  assert.equal(await toggle.textContent(),'♥ Saved','a changed permalink must keep its saved marker');
  await toggle.click();
  assert.deepEqual((await records()).map(x => x.title),['Film 2','Show 3']);
  await key(10009);
  await page.locator('#nav button').nth(5).click();
  await page.waitForSelector('.grid .tile');
  assert.equal(await page.locator('.grid .tile').count(),1);
  await focus('.grid .tile');
  await key(13);
  await toggle.click();
  await key(10009);
  assert.equal(await page.locator('.grid .tile').count(),0,'Back must reflect removal immediately');
  assert.equal(await page.evaluate(() => FPTV.focused.textContent),'Refresh');
  assert.deepEqual((await records()).map(x => x.title),['Show 3']);
  await page.evaluate(() => {
    localStorage.setItem('farsiplex.saved', JSON.stringify([null,{},movie(5),movie('5-11111111'),movie(6)]));
  });
  await key(13);
  assert.deepEqual(await page.locator('.grid .caption').allTextContents(),['Film 5','Film 6']);
  console.log('PASS saved list retention, moved pages, unsave, malformed records and duplicates');
}).catch(err => { console.error(err); process.exitCode=1; });
