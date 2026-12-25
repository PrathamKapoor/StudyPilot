# Workspace design direction

References:
- [Linear](https://linear.app/) — restrained product-led landing page, compact navigation, clear typographic hierarchy, and an illustrative product preview.
- [RemNote](https://www.remnote.com/) — study workflow organized around source material, notes and active recall rather than a standalone chatbot.
- [Minimal Gallery](https://minimal.gallery/) — editorial reference collection.
- [JCodesMore AI website cloner template](https://github.com/JCodesMore/ai-website-cloner-template) — reference-first design workflow. StudyPilot retains its established esbuild stack rather than replacing it with a Next.js scaffold.

The implementation is original, not a pixel-perfect reproduction. The product's own features, source-review controls, local material budget, and original orange bookmark mascot remain. Pip follows the active pane locally, can be pinned and moved by pointer or keyboard, and stays visible inside review and recall dialogs. It does not inspect other apps or monitor student text to choose its position.

Validation: mobile and desktop browser workflow, including wardrobe, floating controls, recall, exact reviewed outbound data, and automatic expiry; existing API and storage regression tests.
