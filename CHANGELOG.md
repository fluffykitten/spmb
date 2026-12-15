# Changelog

All notable changes to this project are documented in this file.

## [2026-12-15]

### Added
- **Multi-Theme UI System (`default`, `minimalist`, `heritage`)**:
  - Added theme context, registry, and admin theme selector (`src/contexts/ThemeContext.tsx`, `src/lib/themes.ts`, `src/components/admin/ThemeSettings.tsx`) with customizable accent color support.
  - Added `Plus Jakarta Sans` and `Newsreader` fonts and exposed `ui_theme` and `ui_accent_color` via public config (`app_config_public_read`).
  - Applied theme styling across landing, auth, admin, and student portal pages (`Landing`, `Login`, `Register`, `StudentLayout`, `StudentDashboard`, `ApplicationForm`, `DynamicFormRenderer`, `StatusBadge`).
- **Google Drive Backup & Restore ("Connect Once" OAuth)**:
  - Added `gdrive-backup` Supabase Edge Function (`supabase/functions/gdrive-backup/index.ts`), client service (`src/lib/gdriveBackup.ts`), and settings UI (`src/components/admin/GoogleDriveSettings.tsx`).
  - Integrated Google Drive backup/restore workflows into `DatabaseBackup`, `BackupHistory`, and `RestoreWizard`, while excluding sensitive OAuth/file metadata (`gdrive_file_id`, `gdrive_refresh_token`) from backup exports.
- **Passwordless Interviewer Portal & No-Typing Assessment Helpers**:
  - Added magic-link schema and RPCs (`supabase/migrations/20261215000001_interviewer_magic_link.sql`), portal helpers (`src/lib/interviewerPortal.ts`), and public interviewer pages (`src/pages/interviewer/`).
  - Added quick-tap note chips (`src/components/shared/QuickNoteChips.tsx`), voice dictation input (`src/components/shared/VoiceInputButton.tsx`), and interview helper utilities (`src/lib/interviewHelpers.ts`).
  - Added customizable `quick_tags` per criteria and per question in `InterviewCriteriaSettings`, plus seeded default interview questions.
- **Student Document Upload & Verification System**:
  - Added storage bucket `student-uploads`, `document_requirements` (seeded with standard requirements), and `student_document_submissions` (`supabase/migrations/20261215000002_student_document_uploads.sql`).
  - Added student upload page (`src/pages/student/StudentDocuments.tsx`), admin verification tab (`src/components/admin/StudentDocumentsVerificationTab.tsx`), and requirements manager (`src/components/admin/DocumentRequirementsManager.tsx`).
  - Integrated document status and previews into `ApplicantDocuments`, `StudentManagement`, `StudentDashboard`, and `StudentLayout`.
- **WhatsApp Fonnte Template Defaults**:
  - Added default notification templates (`src/lib/whatsappTemplateDefaults.ts`) for easier teacher/admin setup.
- **Registration Batch Helpers**:
  - Added shared batch schedule utilities (`src/lib/batchHelpers.ts`: `resolveActiveRegistrationBatch`, `getBatchScheduleState`, `formatBatchDate`).

### Changed
- **Revamped Excel Exports (`exceljs`)**:
  - Replaced legacy export implementation in `src/lib/excelExport.ts` with `exceljs` workbooks for Data Pendaftar, Monitoring Siswa, and Token Ujian, featuring structured headers, styling, currency formatting, `SUM` formulas, freeze panes, auto-filters, and formula-injection sanitization.
  - Updated `StudentManagement`, `UserMonitoringTab`, and `ExamTokenManagement` to use the new Excel exports.
- **WhatsApp Fonnte & Notification Templates**:
  - Updated individual and group notification handling and template management across `TemplateManagement`, `WhatsAppSettings`, `WhatsAppManagement`, `whatsappNotification.ts`, and `supabase/functions/send-whatsapp/index.ts`.
- **Image & File Upload Handling**:
  - Updated `src/lib/imageHelpers.ts` (1-hour signed URLs and PDF detection) and `src/components/shared/ImageUploadField.tsx` (PDF preview and orphan file cleanup).
- **Registration Batch (`Gelombang Pendaftaran`) Flow**:
  - Updated `RegistrationBatchManagement`, `ApplicationForm`, and database RPCs in `supabase/migrations/20261213000002_rls_and_rpcs.sql` for consistent active batch resolution and schedule handling.

### Fixed
- **Student Exam Portal & Exam Taking Reliability**:
  - Fixed `ExamTaking` (`src/components/student/ExamTaking.tsx`) with automatic resume for `in_progress` attempts, drift-free deadline-based countdown timer, anti-double-submit guard, 1500ms debounced autosave, `beforeunload` navigation warning, HTML-stripped `isEssayAnswered` validation, and a custom submit confirmation modal.
  - Fixed `ExamPortal` (`src/pages/student/ExamPortal.tsx`) by removing the hardcoded 5-character token length restriction and supporting the "Lanjutkan Ujian" resume flow.
