// Bundles src/ into one offline page: dist/index.html
import { build } from 'esbuild'
import fs from 'node:fs'

const js = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2020', write: false, legalComments: 'none' })
const font = fs.readFileSync('node_modules/@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2').toString('base64')
const css = fs.readFileSync('src/style.css', 'utf8').replace('FONT_DATA', `data:font/woff2;base64,${font}`)
const licence = fs.readFileSync('node_modules/three/LICENSE', 'utf8')
const page = fs.readFileSync('src/index.html', 'utf8')
  .replace('/*CSS*/', () => css)
  .replace('/*JS*/', () => `/* Three.js\n${licence}*/\n` + js.outputFiles[0].text.replaceAll('</script', '<\\/script'))
fs.mkdirSync('dist', { recursive: true })
fs.writeFileSync('dist/index.html', page)
// The copy for taftaras.com/ice-ice-baby/: the same page, plus what link previews need
fs.writeFileSync('web/index.html', page.replace('</title>\n', () => '</title>\n' + fs.readFileSync('web/head.html', 'utf8')))
console.log('dist/index.html', Math.round(page.length / 1024) + ' KB')
