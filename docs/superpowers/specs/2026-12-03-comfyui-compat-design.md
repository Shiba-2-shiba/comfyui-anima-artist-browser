# ComfyUI compatibility refactor

Preserve the published main branch: node ID, positional workflow widget values, Mixer output, bundled artist database, local favorites and preview/update controls. Do not merge the dev snapshot mode or add runtime dependencies. Keep the present look and controls in both Classic and Nodes 2.0.

Use ComfyUI's URL helpers for API requests and local image paths. Preserve local-token restrictions. Mount the nonserialized slot summary as a DOM widget instead of canvas-only drawing. Use ComfyUI queue lifecycle events to advance once per successfully accepted submission (not a rejected queue request), and keep loop and manual advance separate.

Alternatives: a dev-based snapshot migration changes the data and installation contract; a Vue rewrite changes the build and maintenance surface. Neither is needed to solve the verified compatibility problems. Keep this as a small integration-layer refactor.

Validation: ComfyUI 0.47.0 with bundled Frontend 1.59.15 and independent 1.59.18; browser tests on Classic, Nodes 2.0, a simulated Paperspace subpath, and save/reload of legacy positional workflows. No model/checkpoint or real cloud service is required for these checks.
