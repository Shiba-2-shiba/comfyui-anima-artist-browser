# ComfyUI compatibility implementation plan

**Goal:** Fix relative routing, slot summary rendering, and queue lifecycle without changing the main branch's public behavior.
**Architecture:** Keep the current Python node, browser modules, and data format; isolate host-facing code in a small adapter.
**Tech stack:** ComfyUI 0.47.0, Frontend 1.59.x, native JavaScript, Python, Playwright.
**Spec:** docs/superpowers/specs/2026-12-03-comfyui-compat-design.md

1. Baseline browser checks record path escapes, missing Nodes 2.0 slot summary and mutation after rejected Queue.
2. Route JSON through `api.fetchApi` and local previews through `api.fileURL`; leave the CDN and backend token policy unchanged.
3. Replace canvas-only slot display with a nonserialized DOM widget; refresh on node creation, workflow restore and selection. Keep existing persisted widgets in their original order.
4. Observe real frontend queue acceptance events and capture eligible nodes for each request. Never advance a different workflow or removed node after asynchronous artist/favorite reads. Check loop cancellation and unsuccessful automatic submission.
5. Run Python unit tests and real-browser checks for Classic/Modern, legacy JSON, accepted/rejected queues, and proxied URL requests. Review final diff and leave remote main unchanged unless requested.
