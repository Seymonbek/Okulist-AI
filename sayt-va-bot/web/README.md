# Okulist AI Web (`kozim-web`)

Landing page (`/`) with build-time SSG prerendering + Screening web application (`/skrining`).

## Development

```bash
npm install
npm run dev
```

## Build (with SSG Prerender) & Tests

```bash
npm run build
npm test
```

`npm run build` runs:
1. `tsc -b && vite build` (client bundle -> `dist/`)
2. `vite build --ssr src/entry-server.tsx --outDir dist-ssr` (SSR landing renderer)
3. `node scripts/prerender.mjs` (injects prerendered `/` HTML into `dist/index.html` and cleans `dist-ssr/`)

## Deploy to Nginx

Upload new hashed files from `dist/assets/` first, then atomically replace `index.html` and `qanday-ishlaydi/index.html` in `/var/www/okulist-web/`. Keep older hashed assets while open browser tabs may still reference them. Reload Nginx after updating its configuration:

```bash
sudo systemctl reload nginx
```

Ensure Nginx uses `try_files $uri $uri/ /index.html;` so `/skrining` resolves cleanly.
