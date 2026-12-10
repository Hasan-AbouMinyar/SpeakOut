const { chromium } = require('playwright')
;(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  const p = await b.newPage({ viewport: { width: 768, height: 768 } })
  p.on('console', m => console.log('console', m.text())); p.on('pageerror', e => console.log('err', e.message))
  const color = process.argv[2] || '#2b4c78', out = process.argv[3] || 'robot.png'
  await p.goto('http://localhost:8765/render.html?color=' + encodeURIComponent(color))
  await p.waitForFunction(() => window.__done, null, { timeout: 60000 })
  const data = await p.evaluate(() => document.querySelector('canvas').toDataURL('image/png'))
  require('fs').writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'))
  console.log(JSON.stringify(await p.evaluate(() => window.__screen)))
  await b.close()
})()
