# Semester Workspace

The desktop stores a versioned academic record inside the encrypted profile. The record holds learner preferences, semesters, stable subjects, timetable revisions, approved policy fields, reference metadata, calendar entries, approved memories and independent sessions. Original files stay in the local filesystem. Deleting a reference clears its copied text and search results while retaining the original file. Local text matching has no separate persistent index to purge. The public inference gateway receives no automatic academic profile, document, memory or progress context.

| Area | Supported workflow | Scope |
| --- | --- | --- |
| Learner profile | Edit institution, programme, year, semester and study preferences | Used locally. Hosted email identity is a separate, optional link. |
| Semesters | Create, edit, archive and restore; open subject workspaces and global library | Archived records remain readable. |
| Timetable | Manual CSV text and editable CSV, XLSX, ICS and recognizable PDF rows | CSV and XLSX require Subject, Day, Start and End columns. XLSX reads the first worksheet and rejects formulas. ICS accepts same-day floating weekly events. PDF accepts weekday and time ranges on one line. Photos, free-form visual timetable OCR and direct official links remain open. |
| Course policy | Review labeled fields and import selected policy values | Original document name and extracted locator are preserved. Complex layouts need a cleaner source or manual transcription. |
| Textbooks | Policy-based reference entries, manual metadata and an authorized local reference copy | Bibliographic metadata remains user-provided. Publisher verification and OCR remain open. |
| Local memory | Search, edit, enable, disable, export and delete learner-approved entries | Search queries run locally and include approved policy and linked reference text. |
| Planning | Review weekly windows around recurring lectures, examination days and eligible lessons | Suggestions use actual progress, assessment outcomes, difficulty, recorded duration and due review. Elective and practical batch labels remain available for review. Calendar export, attendance projection and advanced rescheduling remain open. |
| Study sessions | Focus timer, pause, break reminder, reader, session history, quick revision, one-time learning, exam preparation and course conversion | Focus time measures activity within the application. Review recommendations reflect existing learning history. Full adaptive examination generation and private learner-context inference remain open. |

Use the [native semester smoke](../desktop/smoke_semester_student.py), the [desktop academic regression tests](../desktop/academic.test.cjs) and the [gateway verification report](GATEWAY-VERIFICATION.md) when checking a release. The native smoke uses a synthetic learner, a Windows file picker and local documents written to a temporary directory.
