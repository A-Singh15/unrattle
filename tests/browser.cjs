// Optional end-to-end build check. Requires Playwright + Chromium on the development machine.
const { chromium } = require('playwright')
const { pathToFileURL } = require('node:url')
const { join } = require('node:path')
const assert = require('node:assert/strict')
async function check() {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_BIN || undefined,
    args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
  })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 930 } })
    page.setDefaultTimeout(4500)
    const errors = []
    page.on('pageerror', (e) => {
      console.error('PAGE', e)
      errors.push(e.message)
    })
    page.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 200))
    })
    const snap = async (name) => {
      if (process.env.SNAPSHOT_DIR)
        await page.screenshot({ path: join(process.env.SNAPSHOT_DIR, name + '.png') })
    }
    await page.goto(process.env.APP_URL || pathToFileURL(join(__dirname, '../dist/index.html')).href)
    await page.waitForSelector('#begin')
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(1200)
    await snap('welcome')
    if (process.env.SNAPSHOT_DIR)
      await page.screenshot({ path: join(process.env.SNAPSHOT_DIR, 'full.png'), fullPage: true })
    console.log('WebGL', await page.locator('#screen').getAttribute('class'))
    await page.click('#quick')
    await page.waitForSelector('#log .status')
    await snap('editor')
    assert.match(await page.innerText('#log'), /Double 21 is 42/)
    await page.click('#load')
    await page.waitForSelector('#jump')
    await page.click('.suggestions button:first-child')
    assert.match(await page.innerText('#chat'), /parenthesis/)
    const editor = page.locator('.cm-content')
    await editor.click()
    await page.keyboard.press('Control+a')
    await page.keyboard.insertText('#[unconfined]\nfn main() {\n    println!("Hello, Rattle!");\n}\n')
    await page.click('#run')
    await page.waitForSelector('#log .notice')
    assert.match(await page.innerText('#progress'), /1 \/ 3/)
    await page.reload()
    await page.waitForSelector('#log .notice')
    assert.match(await page.innerText('#progress'), /1 \/ 3/)
    await page.click('#docs')
    await page.fill('#doc-search', 'borrow')
    assert.ok((await page.locator('#matches a').count()) > 0)
    await page.click('#close')
    await page.click('#guide')
    await snap('reader')
    await page.click('#answer-1')
    assert.match(await page.innerText('#verdict'), /Correct/)
    await page.click('#chapter-6')
    assert.match(await page.innerText('article'), /actual=/)
    await page.click('#close')
    await page.click('#examples')
    await page.click('#ex-06_rack_budget')
    await page.click('#open')
    await page.waitForSelector('#log .status')
    assert.match(await page.innerText('#log'), /5400 W/)
    await page.setViewportSize({ width: 390, height: 844 })
    await snap('phone')
    await page.click('#run')
    await page.waitForSelector('#log .status')
    assert.match(await page.innerText('#log'), /Within budget\? true/)
    await page.click('#home')
    await page.waitForSelector('#screen')
    await page.waitForTimeout(600)
    await snap('phone-home')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    assert.deepEqual(errors, [])
    console.log('Passed browser workflow.')
  } finally {
    await browser.close()
  }
}
check().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
