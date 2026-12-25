import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const DEFAULT_SITE_URL = 'https://nha33gamevui.vercel.app'

function resolveSiteUrl(): string {
  const configured = process.env.VITE_SITE_URL?.trim()
  if (configured) return configured.replace(/\/+$/, '')
  const vercelProductionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  if (vercelProductionHost) {
    return `https://${vercelProductionHost.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`
  }
  return DEFAULT_SITE_URL
}

function siteMetaUrlPlugin(): Plugin {
  const siteUrl = resolveSiteUrl()
  return {
    name: 'site-meta-url',
    transformIndexHtml(html) {
      return html.replaceAll('__SITE_URL__', siteUrl)
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), siteMetaUrlPlugin()],
})
