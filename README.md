# tin+topo

Studio site and parked Shopify theme for [tinandtopo.com](https://tinandtopo.com).

The public studio pages are `index.html`, `work/`, `services/`, and `contact/`. `scripts/build-studio-site.mjs` copies only those files into `dist/` so a Cloudflare Pages deploy does not publish the Shopify theme.

## Studio site on Cloudflare Pages Free

- Build command: `node scripts/build-studio-site.mjs`
- Build output directory: `dist`
- Root directory: `/`
- Functions: `functions/` (Pages reads this from the repository root)

Do not turn on paid Cloudflare products for this site. Custom domain and email wiring wait on Colin. See the pull request for the current setup notes.

Local preview after a build:

```bash
node scripts/build-studio-site.mjs
npx wrangler pages dev dist
```

## Shopify theme

The Horizon theme stays in this repository until print SKUs are ready. Do not commit Admin tokens or customer data. Theme authoring rules are in `AGENTS.md`.
