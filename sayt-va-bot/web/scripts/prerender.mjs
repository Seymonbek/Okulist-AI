import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const rootDir = process.cwd()
const distDir = path.join(rootDir, 'dist')
const ssrDir = path.join(rootDir, 'dist-ssr')
const htmlPath = path.join(distDir, 'index.html')

const entryFile = fs
  .readdirSync(ssrDir)
  .find((file) => file.startsWith('entry-server.') && (file.endsWith('.mjs') || file.endsWith('.js')))

if (!entryFile) {
  throw new Error(`SSR entry file not found in ${ssrDir}`)
}

const { renderLandingHtml, renderHowItWorksHtml } = await import(
  pathToFileURL(path.join(ssrDir, entryFile)).href
)

const template = fs.readFileSync(htmlPath, 'utf-8')

// 1. Prerender "/" -> dist/index.html
const landingHtml = template.replace('<!--app-html-->', renderLandingHtml())
fs.writeFileSync(htmlPath, landingHtml, 'utf-8')

// 2. Prerender "/qanday-ishlaydi" -> dist/qanday-ishlaydi/index.html
const howDir = path.join(distDir, 'qanday-ishlaydi')
fs.mkdirSync(howDir, { recursive: true })
const howHtml = template.replace('<!--app-html-->', renderHowItWorksHtml())
fs.writeFileSync(path.join(howDir, 'index.html'), howHtml, 'utf-8')

fs.rmSync(ssrDir, { recursive: true, force: true })
console.log('Prerendered / and /qanday-ishlaydi HTML')
