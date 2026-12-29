import { createCapture, posthogConfig } from '../lib/posthog.ts'

// 独立站点需要发布者单独开启。只在发布的外层页面运行，不修改源码与应用沙箱。
export function withPageMetrics(html: string, page: 'gallery' | 'published_app', publicUrl: string) {
  if (process.env.ATOMS_POSTHOG_PUBLIC_PAGES !== '1') return html
  const config = posthogConfig(
    process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN,
    process.env.NEXT_PUBLIC_POSTHOG_HOST,
    process.env.NEXT_PUBLIC_POSTHOG_GEOIP,
  )
  if (!config) return html
  const origin = new URL(publicUrl).origin
  const script = `<script data-mini-atoms="metrics">
(() => {
  if (location.origin !== ${JSON.stringify(origin)} || window !== window.top) return;
  try {
    const capture = (${createCapture.toString().replace(/[ \t]+$/gm, '')})(${JSON.stringify(config)});
    if (!capture) return;
    const page = '${page}';
    capture('$pageview', page);
    if (page === 'gallery') document.addEventListener('click', event => {
      if (event.target.closest('a.card')) capture('gallery_card_click', page);
    });
  } catch {}
})();
</script>`
  if (page === 'gallery')
    html = html.replace("default-src 'none';", "default-src 'none'; connect-src " + config.host + ";")
  return html.replace(/<\/body><\/html>\s*$/, end => script + end)
}
