# Workspace design direction

References:
- [Linear](https://linear.app/) — restrained product-led landing page, compact navigation, clear typographic hierarchy, and an illustrative product preview.
- [RemNote](https://www.remnote.com/) — study workflow organized around source material, notes and active recall rather than a standalone chatbot.
- [Minimal Gallery](https://minimal.gallery/) — editorial reference collection.
- [JCodesMore AI website cloner template](https://github.com/JCodesMore/ai-website-cloner-template) — reference-first design workflow. StudyPilot retains its established esbuild stack rather than replacing it with a Next.js scaffold.

The implementation is original, not a pixel-perfect reproduction. The product's own features, source-review controls, local material budget, and original orange bookmark mascot remain. Pip follows the active pane locally, can be pinned and moved by pointer or keyboard, and stays visible inside review and recall dialogs. It does not inspect other apps or monitor student text to choose its position.

Validation: mobile and desktop browser workflow, including wardrobe, floating controls, recall, exact reviewed outbound data, and automatic expiry; existing API and storage regression tests.

## Course platform references and implementation

- [Coursera course structure](https://www.coursera.org/learn/pointers-arrays-recursion/) — modules, lessons, flexible pacing and embedded assessments.
- [Unacademy product guide](https://unacademy.com/helpcenter/category/81000195729/article/81000390282) — subject/syllabus organization, learning schedule, practice, doubt clearing, progress.
- [Unacademy practice flow](https://unacademy.com/helpcenter/category/81000187579/article/81000382735) — practice by subject and concept.

The course experience uses an original light reading surface, a course outline, active lesson and sidebar with today’s focus. It includes four introductory courses, 18 lessons with worked examples and original assessments; these are starter content, not complete accredited courses. Failed questions enter the review list and unfinished weak topics are prioritized in the local plan. Teachers author portable courses with editable plain-text content and quiz options; JSON export/import is intentionally local-first. No accounts, centralized gradebook or proctoring are represented as implemented.

Optional AI plan suggestions use the existing fixed inference worker and user-reviewed prompt. Suggestions are drafts, not an authority for course content. Dedicated worker tokens are held in memory and cleared after use. Progress is not persisted unless enabled, and saved data expires after seven days without use. The animated favicon is rendered locally; browser background throttling may pause animation.
