# StudyPilot chat-first desktop renderer

The default Electron window loads `desktop/student.html` using the existing isolated student preload. The React/TypeScript shell owns the conversation sidebar, empty state, planning dialogue and visual effects. The existing renderer still owns local profile unlock, the editable curriculum, the course player, assessments, material selection and communication through the student IPC bridge.

## Student flow

1. Create or unlock a local profile. New profiles open in dark mode. Existing profiles retain their appearance preference.
2. Describe what you want to learn in Home. Plan a course opens the same guided flow. Explore an idea starts a standalone conversation using the available help mode.
3. Check or edit the topic, experience, time, deadline and syllabus. Advanced settings shows all inputs together. Review course draft opens an editable curriculum and timetable preview. Approve course saves it through the existing local profile action.
4. Work in the course index, lesson reader and Pip conversation panes. Their default widths are 14%, 56% and 30% after gutters. The index and assistant become drawers at narrower widths. The composer remains at the bottom of the assistant pane.
5. Search recent chats with Ctrl+K and start a chat with Ctrl+N. Locking clears the renderer’s copy of the active profile. Unlocking reopens the last course or standalone conversation.

## Boundaries and integration

- Courses, approved curricula, progress, notes, settings and completed chat turns persist through the existing encrypted profile. The unapproved planning dialogue is held in renderer memory while the profile is open. It is cleared on lock and exit. Durable draft recovery needs an explicit profile draft contract.
- The renderer continues to use the existing student actions and chat stream. The proposed hosted v1 contract calls for a privileged adapter with an authenticated session token. The renderer neither requests these tokens nor calls the gateway directly. Google and GitHub signup require that adapter and configured providers.
- The built-in course and supplied-syllabus paths use current local generation. General model-backed course generation, broad-topic replies, and the hosted identity flow require a configured service. The existing public-only review remains in the optional online demo path.
- The assistant renders text, basic Markdown, code, MathML and registered source citations. Source links and file selection use their existing validated native actions.
- Grainient and optional Dark Veil are static shader treatments with a CSS fallback. They are mounted only for the visible login or empty chat. The 3D Pip remains in the lesson reader, reacts to actual lesson and quiz events, and keeps its existing motion, pin, visibility and wardrobe controls.

## Component sources

The JavaScript and CSS variants were copied from the [official React Bits registry](https://reactbits.dev/get-started/installation). The vendored files and their [license](../webchat/src/react-bits/LICENSE.md) pin the source used by this renderer. Grainient and Dark Veil provide the two background modes, Spotlight Card lights the empty-chat actions, Animated List presents searchable conversation history, and Stepper guides planning. Geist Sans and Geist Mono are copied from the pinned npm package at build time. Lucide supplies additional renderer icons. Native runtime requires no network downloads for these assets.

## Verification

Run `npm ci`, `npm run check:renderer`, `npm run build:renderer` and `npm start` at repository root. Run `npm test`, `python -m unittest -q` and `python desktop/smoke_student.py`. Set `PILOT_STUDENT_SCREENSHOTS` to an existing folder to record Windows Electron captures. The smoke uses synthetic local profiles and includes screenshots at 1366×768, 1440×900 and 1920×1080. By default it uses no model quota.
