# TapLu

> Drop-in interactive product tours for any web page. One script + one JSON. No backend, no browser extension, no platform account.

**Status: designing (v0.1).** The data model and runtime API are settled in the [contract document](01-契约-数据模型与API.md) (Chinese). Code has not started. Nothing here is publishable yet.

## Why

Screenshot docs rot. Platforms (Userflow, Appcues) own your data and charge by MAU. Frontend libraries (driver.js, Intro.js, Shepherd) can only walk the elements that already exist on the current page — they break on a route change, and they break silently when your DOM changes.

TapLu targets the gap in between: a library-sized install with platform-sized reach.

- **Self-healing targets.** A step stores a *chain* of candidate selectors (`data-guide` → `id` → stable text → structural path). When the DOM shifts, the next candidate takes over. When all of them miss, it **reports** the miss instead of dying quietly.
- **Cross-page flows.** Steps never span routes; flows chain into each other, with a 30-minute sessionStorage resume window.
- **Real action gating.** `advance.mode: 'action'` waits for the user to actually click / type / navigate, with a timeout policy.
- **In-page picker.** `guide.enterPickMode()` — click the element, get a step. No Chrome extension.
- **iframe / `<web-view>` first class.**

## Two forms, one core

```html
<!-- any backend, no build step -->
<script src="https://unpkg.com/@liuqinhang/taplu/dist/taplu.iife.js"></script>
<script>TapLu.start({ store: TapLu.httpStore('/api/guides') })</script>
```

```bash
pnpm add @liuqinhang/taplu
```

```js
import { createGuide, memoryStore, historyRouter } from '@liuqinhang/taplu'
```

The core is framework-agnostic TypeScript with zero runtime dependencies. A `useGuide` adapter per framework is deliberately *not* in v1.

## License

[Apache-2.0](../LICENSE). Renderer layer uses [driver.js](https://driver.js.org) (MIT). Intro.js and Shepherd.js 16.x are AGPL-3.0 and are **not** used or referenced.

---

中文说明见 [根目录 README](../README.md)。
