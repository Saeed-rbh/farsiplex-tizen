'use strict';
const assert = require('node:assert/strict');
const run = require('./tv-fixture.cjs');

run(async ({page, key, focus}) => {
  const press = async (...codes) => { for (const code of codes) await key(code); };
  const active = () => page.evaluate(() => FPTV.focused.dataset.searchAction || FPTV.focused.textContent);
  const input = page.locator('.search-box input');
  const output = async query => {
    await page.waitForSelector('#view .grid .tile');
    assert.equal(await page.evaluate(() => FPTV.screen.path), '/?s=' + encodeURIComponent(query));
    await key(10009);
    assert.equal(await input.inputValue(), query, 'Back restores the exact query');
  };
  async function checkRows(count) {
    const layout = await page.locator('.keyboard-row').evaluateAll(rows => rows.map(row => row.children.length));
    assert.deepEqual(layout, Array(count).fill(13));
    assert.equal(await page.locator('.search-panel button:text-is("Search")').count(), 1);
    const bounds = await page.locator('.search-panel button').evaluateAll(keys => keys.map(k => {
      const r = k.getBoundingClientRect();
      return r.left >= 0 && r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && k.scrollWidth <= k.clientWidth + 1;
    }));
    assert.ok(bounds.every(Boolean), 'all keyboard labels fit on screen');
    for (let i=(count-1)*13; i<count*13; i++) {
      await focus('.key[data-index="' + i + '"]');
      await press(40, 40);
      assert.equal(await active(), 'submit', 'Down reaches Search and stays there');
      await key(38);
      assert.equal(await page.evaluate(() => +FPTV.focused.dataset.index), i, 'Up returns to the previous key');
    }
    await key(39);
    assert.equal(await active(), 'submit', 'Right at the edge also reaches Search');
  }

  await page.waitForSelector('.home-row button');
  await press(10252, 38, 13);
  await page.waitForSelector('.keyboard');
  assert.equal(await active(), 'a');
  await checkRows(3);
  await key(13);
  assert.equal(await page.locator('#notice').textContent(), 'Enter a title to search.');
  await press(38, 38, 38, 38);
  assert.equal(await page.evaluate(() => document.activeElement.tagName), 'INPUT');
  await input.dispatchEvent('keydown', {keyCode:65385});
  assert.equal(await active(), 'm', 'Samsung Cancel returns to the keyboard');
  await press(13, 39, 37, 13);
  assert.equal(await input.inputValue(), 'm ');
  await press(37, 13, 37, 37, 13);
  assert.equal(await input.inputValue(), 'm', 'changing language preserves text');
  assert.equal(await active(), 'ا');
  await checkRows(4);
  await press(37, 37, 37, 13);
  assert.equal(await input.inputValue(), '');
  await press(38, 13);
  assert.equal(await input.inputValue(), '\u200c');
  await press(40, 13);
  assert.equal(await active(), 'submit', 'invisible queries are not submitted');
  await press(37, 37, 13, 38, 38, 38, 38);
  for (let i=0; i<11; i++) await key(37);
  assert.equal(await active(), 'آ');
  await press(13, 40, 40, 40, 40, 13);
  await output('آ');
  await input.fill('تاكسي');
  await input.dispatchEvent('keydown', {keyCode:65376});
  await output('تاكسي');
  await input.fill('Shah Gol');
  await input.dispatchEvent('keydown',{keyCode:13,isComposing:true});
  assert.equal(await active(), '', 'IME composition leaves focus inside the input');
  await input.press('Enter');
  await output('Shah Gol');
  console.log('PASS remote search, all columns, language, half-space, editing, Samsung Done/Cancel, Enter and Back');
}).catch(e => {console.error(e); process.exitCode = 1;});
