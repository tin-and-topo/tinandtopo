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

The shared preview used by the dev container and cloud agents is:

```bash
bash scripts/setup.sh
bash scripts/preview.sh
```

That serves `dist/` at http://127.0.0.1:8080/. Node is pinned to 26.15.1 in `.nvmrc` and `.node-version`.

## Development environments

The same setup script, `scripts/setup.sh`, prepares Codespaces, Cursor cloud agents, CI, and a local dev container. The contact-form secrets are not needed to build or preview the static site.

### Phone: GitHub Codespaces

1. In the phone browser, open this repository on GitHub.
2. Choose **Code**, then **Codespaces**, then create a codespace on the branch you want.
3. Wait for the container to finish `scripts/setup.sh`. The studio preview starts on port 8080.
4. Open the **Ports** tab and open port 8080 in the browser. The forwarded address looks like `https://<codespace>-8080.app.github.dev`.

Codespaces uses `.devcontainer/devcontainer.json`. Keep the codespace stopped when you are not using it.

### Cursor cloud agents

`.cursor/environment.json` runs `scripts/setup.sh` and starts the studio preview on port 8080. Agents can rebuild with `bash scripts/with-node.sh node scripts/build-studio-site.mjs` and recheck with `bash scripts/with-node.sh node scripts/check-studio-site.mjs`.

### Windows PC: WSL2 and Reopen in Container

1. Install Docker Desktop with the WSL2 backend, plus VS Code or Cursor with the Dev Containers extension.
2. Clone this repository inside the WSL2 filesystem, not under `/mnt/c`.
3. Open that folder and run **Dev Containers: Reopen in Container**.
4. After the container starts, open the forwarded port 8080 preview.

The Windows host does not need a separate Node install for this path.

### Secrets

Do not commit secrets, `.env`, or `.dev.vars`.

- Production and preview values live only in the Cloudflare Pages project variables: `CF_ACCOUNT_ID`, `CONTACT_FROM_EMAIL`, and `CF_EMAIL_TOKEN`.
- `.dev.vars.example` lists those names with empty values. Copy it to `.dev.vars` only if you run Wrangler locally.
- GitHub Codespaces, Cursor cloud agents, and CI do not need these values for the studio build.

## Shopify theme

The Horizon theme stays in this repository until print SKUs are ready. Do not commit Admin tokens or customer data. Theme authoring rules are in `AGENTS.md`.
