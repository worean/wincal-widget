// 트레이 메뉴 아이콘(apps/desktop/resources/menu/*.png)을 생성한다. 사용: npm run menu-icons
// 화면과 같은 Lucide 선 아이콘(v0.460.0, ISC)을 Electron 으로 그려 PNG 로 저장한다(결과물은 커밋한다).
// 메뉴 배경은 Windows 테마를 따르므로 밝은 메뉴용(-light)과 어두운 메뉴용(-dark)을 따로 만든다.
const { app, BrowserWindow } = require('electron')
const { mkdirSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')

const ICONS = {
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  'lock-open': '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
  'rotate-ccw': '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  kanban: '<path d="M6 5v11"/><path d="M12 5v6"/><path d="M18 5v14"/>',
  power: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>'
}
// 디자인 토큰의 ink 색: 밝은 메뉴에는 어두운 선, 어두운 메뉴에는 밝은 선
const THEMES = { light: '#1a1f1c', dark: '#e6eaed' }
const RENDER = 128 // 크게 그린 뒤 줄여 가장자리를 부드럽게 한다.
const outDir = join(__dirname, '..', 'resources', 'menu')

app.disableHardwareAcceleration()
app.whenReady().then(async () => {
  mkdirSync(outDir, { recursive: true })
  const win = new BrowserWindow({ width: RENDER, height: RENDER, show: false, frame: false, transparent: true, webPreferences: { offscreen: true } })
  for (const [name, paths] of Object.entries(ICONS)) {
    for (const [theme, color] of Object.entries(THEMES)) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${RENDER}" height="${RENDER}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`
      const html = `<body style="margin:0;background:transparent;overflow:hidden">${svg}</body>`
      await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
      await new Promise((r) => setTimeout(r, 150))
      const shot = await win.webContents.capturePage()
      // 화면 배율과 무관하게 정확히 16px(100%)과 32px(200%)로 맞춘다. @2x 는 Electron 이 고배율 화면에서 고른다.
      writeFileSync(join(outDir, `${name}-${theme}.png`), shot.resize({ width: 16, height: 16, quality: 'best' }).toPNG())
      writeFileSync(join(outDir, `${name}-${theme}@2x.png`), shot.resize({ width: 32, height: 32, quality: 'best' }).toPNG())
    }
  }
  console.log(`메뉴 아이콘 ${Object.keys(ICONS).length * 4}개 생성: ${outDir}`)
  app.quit()
})
