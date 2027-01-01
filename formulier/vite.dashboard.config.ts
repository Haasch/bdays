import { fileURLToPath } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"

// Zet alles in één bestand, want een Apps Script-project kent geen losse js- en css-bestanden.
const eenBestand: Plugin = {
  name: "een-bestand",
  enforce: "post",
  generateBundle(_, bundel) {
    let js = "", css = ""
    for (const [naam, deel] of Object.entries(bundel)) {
      if (deel.type === "chunk") js += deel.code
      else if (naam.endsWith(".css")) css += deel.source
      else if (naam.endsWith(".md")) continue
      else this.error("Onverwacht bestand: " + naam)
      delete bundel[naam]
    }
    // Apps Script kan de code na :// als commentaar zien, en een sluittag zou het script afbreken.
    js = js.replaceAll("://", ":\\/\\/").replace(/<\/(script)/gi, "<\\/$1").replaceAll("<!--", "<\\!--")
    this.emitFile({ type: "asset", fileName: "Dashboard.html", source: `<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="utf-8">
<!-- Gemaakt met npm run build vanuit formulier/src/dashboard. Wijzig hier niets. -->
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400..700&display=swap">
<style>${css.trim()}</style>
</head>
<body>
<div id="root"></div>
<script>${js.trim()}</script>
</body>
</html>
` })
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss(), eenBestand],
  publicDir: false,
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: {
    outDir: "../apps-script", emptyOutDir: false, cssCodeSplit: false, modulePreload: false,
    rollupOptions: { input: "src/dashboard/main.tsx", output: { format: "iife" } },
  },
})
