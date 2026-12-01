# AethexFlow

This repository is the update pipeline for the AethexFlow frontend. Its first release mirrors the reviewed site with **Peace be upon you**, **Ask Aethi**, **Download Aethi**, and **Clip Launch Kit**. Local execution history lives inside Aethi.

## Run and build

Use Node.js 22 or newer.

```sh
npm ci
npm run build
```

The build writes `dist/`. Serve that folder as a static site. The build verifies the restored PDF worker, ONNX runtime, and background-removal model against their pinned SHA-256 hashes.

## Cloudflare Pages configuration

| Setting | Value |
| --- | --- |
| Git repository | `aethexflow/Aethexflow-Latest-site-and-Updates` |
| Production branch | `main` |
| Framework preset | None |
| Root directory | Repository root |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node version | `22` or newer |

The active build is account-free. Aethi creates a random ID on the user's browser and uses it to label the local run history. Local data operations, media tools, and task previews run in the browser. The device ID is not sent to a service and is not an authentication credential.

The [previous Aethi cloud runner](aethi-cloud/README.md) is retained as inactive source. It requires authenticated identity and is not enabled by the Pages build. Do not use the local device ID to authorize cloud access.

## Where to update

- `site/` contains the deployable frontend, including a bundled snapshot of the existing workspace.
- `site/aethi/` and `site/launch-kit/` contain the editable browser modules.
- `aethi-local/` contains the Python source and launcher for the optional Ollama companion. The site's copy of its release ZIP and checksum lives under `site/downloads/`.
- `aethi-cloud/` contains the inactive background data-task Worker and its D1 migration.

The original React workspace source was outside the preview checkout. Its current compiled files are in `site/assets/`.
