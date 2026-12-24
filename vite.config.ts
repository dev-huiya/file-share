import fs from "node:fs"
import path from "node:path"
import { brotliCompressSync, gzipSync } from "node:zlib"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"

/** 요청마다 압축하지 않도록 화면 파일을 미리 압축해 둔다 */
const precompress: Plugin = {
  name: "precompress",
  apply: "build",
  writeBundle({ dir }, bundle) {
    for (const name of Object.keys(bundle)) {
      if (!/^assets\/.*\.(js|css)$/.test(name)) continue
      const file = path.join(dir!, name)
      const data = fs.readFileSync(file)
      fs.writeFileSync(`${file}.br`, brotliCompressSync(data))
      fs.writeFileSync(`${file}.gz`, gzipSync(data, { level: 9 }))
    }
  },
}

export default defineConfig({
  root: "web",
  plugins: [react(), tailwindcss(), precompress],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "web/src") } },
  build: { outDir: "../dist", emptyOutDir: true },
  server: { proxy: { "/api": "http://localhost:8080" } },
})
