# Jeonghyeon Moon

[Website](https://qxxiit.github.io/) · [Research](https://qxxiit.github.io/research.html) · [Notes](https://qxxiit.github.io/notes.html) · [Playground](https://qxxiit.github.io/playground.html) · [Studio](https://qxxiit.github.io/studio.html) · [Archive](https://qxxiit.github.io/about.html#archive) · [CV](https://qxxiit.github.io/cv.html) · [RSS](https://qxxiit.github.io/feed.xml)

I study Computer Science and Engineering at POSTECH. This is where I keep my research projects, course notes, interactive experiments, drawings and music.

## Source guide

| To work on | Start here |
| --- | --- |
| Profile, CV, projects and page layout | [Page content](_src/home.json) and [page templates](_src/home.mjs) |
| Static pages, search and feeds | [Site generator](_src/build.mjs) |
| Typography, diagrams and reader tools | [Styles and scripts](_src/assets) and [renderer](_src/render.mjs) |
| Writing, preview and publication | [Mac editor](_src/mac) and [editor guide](_src/README.md) |

GitHub Pages serves the repository root from `master`. The HTML, indexes, feeds and browser assets are generated from [`_src/`](_src). Stable article URLs also keep older bookmarks working.

## Local development

Use Node.js 22 or newer. The renderer includes its dependencies and fonts.

```sh
cd _src
npm test
```

The tests use disposable keys and a local Git repository. The author’s source key is required to run `npm start`, rebuild published posts or publish changes. See the [editor guide](_src/README.md) for local setup.

Use `npm run mac` on macOS 14 or newer with the Xcode Command Line Tools to build Qxxiit Editor. After changing the site, run `node publish.mjs` to refresh local static output and `npm run verify` to check publication, links, feeds, search and visibility. Review the diff before pushing.

The [article sources](_src/posts) are encrypted with AES-256-GCM. Public pages, search indexes and media remain readable, as do earlier revisions of the source files. Locked articles are stored in [`sealed/`](sealed) as encrypted files. Keep drafts, backups, passwords and built applications off GitHub. Changing a published article’s visibility does not erase previous commits or external copies.
