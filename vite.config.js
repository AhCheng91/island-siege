import { defineConfig } from 'vite'
import { readFile, writeFile } from 'node:fs/promises'

export default defineConfig({
  base: './',
  define: { __SIEGE_VERSION__: JSON.stringify('2.0.0') },
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: { output: { comments: { legal: false } } }
  },
  plugins: [{
    name: 'standalone-html',
    apply: 'build',
    async closeBundle() {
      const html = await readFile('dist/index.html', 'utf8')
      const js = html.match(/<script [^>]*src="\.\/(assets\/[\w.-]+\.js)"><\/script>/)
      const css = html.match(/<link [^>]*href="\.\/(assets\/[\w.-]+\.css)">/)
      if (!js || !css) throw Error('未找到主脚本或样式')
      const [code, style] = await Promise.all([js, css].map(m => readFile('dist/' + m[1], 'utf8')))
      const standalone = html.replace(js[0], () => '<script type="module">' + code + '</script>')
        .replace(css[0], () => '<style>' + style + '</style>')
      await writeFile('海岛石堡.html', standalone)
    }
  }]
})
