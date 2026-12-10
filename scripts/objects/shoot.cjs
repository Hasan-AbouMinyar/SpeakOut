const { chromium } = require('playwright'); const fs = require('fs')
const jobs = JSON.parse(process.argv[2])
;(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  const p = await b.newPage({ viewport: { width: 1200, height: 750 } })
  p.on('pageerror', e => console.log('ERR', e.message))
  for (const [name, m, q] of jobs) {
    await p.goto(`http://localhost:8766/render.html?m=${m}&${q || ''}`)
    await p.waitForFunction('window.__done', null, { timeout: 120000 })
    const d = await p.evaluate('window.__png'); fs.writeFileSync(`out/${name}.png`, Buffer.from(d.split(',')[1], 'base64')); console.log('ok', name)
  }
  await b.close()
})()
