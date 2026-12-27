# qxxiit blog and Mac editor

This directory contains the source of qxxiit.github.io. The parent directory is the static Pages output, served from master.

- Start by checking the current remote revision. The Mac app publishes from a separate Git checkout, so this copy may lag behind the live site. Preserve independently published posts and settings.
- Edit build.mjs, home.mjs, home.json, assets, render.mjs or mac as appropriate. Avoid editing generated HTML directly.
- The public catalog, activity calendar, RSS and CV use public data only. The original archive, local drafts, .private, passwords and compiled app stay outside the public tree. A locked article publishes the selected encrypted file and protected-index.json only. Hits is limited to public articles on the production hostname.
- Public manuscripts in posts/ are authenticated .md.enc files. Use the local key and post-source.mjs when building. Keep keys, raw exports and backups out of Git. The rendered site and public search index stay readable. Never create a replacement key when the original is missing.
- Use Node 22+ from _src. Run node publish.mjs after source changes to regenerate static pages locally. Run npm run verify to check tests, stale output, asset paths, visibility and publication against a disposable Git repository. For Mac UI or engine changes, run npm run mac and verify the app opens.
- Check desktop and narrow layouts, keyboard access, reduced motion, long articles and math. When a deployment is requested, verify the live site after Pages succeeds. Report untested parts and account steps.
- Treat personal facts in the CV as author content. Do not infer achievements, contact details or private facts from unpublished drafts.
