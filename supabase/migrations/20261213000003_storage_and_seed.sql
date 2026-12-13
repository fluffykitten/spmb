-- ============================================================
-- SPMB Storage Buckets, Storage Policies & Fresh Seed Data
-- ============================================================

-- 1. STORAGE BUCKETS
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('letterhead-images', 'letterhead-images', TRUE),
  ('letterhead-assets', 'letterhead-assets', TRUE),
  ('exam-images', 'exam-images', TRUE),
  ('generated-letters', 'generated-letters', TRUE),
  ('applicant-documents', 'applicant-documents', FALSE),
  ('applicant-images', 'applicant-images', FALSE),
  ('docx-templates', 'docx-templates', FALSE),
  ('database-backups', 'database-backups', FALSE)
ON CONFLICT (id) DO NOTHING;

-- 2. STORAGE RLS POLICIES
-- Public-read buckets (letterhead-images, letterhead-assets, exam-images, generated-letters)
DROP POLICY IF EXISTS "public_buckets_select" ON storage.objects;
CREATE POLICY "public_buckets_select" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id IN ('letterhead-images', 'letterhead-assets', 'exam-images', 'generated-letters'));

-- Admin full control over all buckets (including SELECT + INSERT + UPDATE + DELETE for upsert)
DROP POLICY IF EXISTS "admin_buckets_all" ON storage.objects;
CREATE POLICY "admin_buckets_all" ON storage.objects
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

-- Students: read active applicant-documents & docx-templates
DROP POLICY IF EXISTS "auth_read_shared_docs_and_templates" ON storage.objects;
CREATE POLICY "auth_read_shared_docs_and_templates" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id IN ('applicant-documents', 'docx-templates'));

-- Students: upload/update/delete/read own files in applicant-images
-- (ImageUploadField stores files as `<userId>_<fieldName>_<timestamp>.<ext>` or `<userId>/...`)
DROP POLICY IF EXISTS "student_applicant_images_select" ON storage.objects;
CREATE POLICY "student_applicant_images_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'applicant-images'
    AND (
      name LIKE ((SELECT auth.uid())::text || '%')
      OR private.is_admin()
    )
  );

DROP POLICY IF EXISTS "student_applicant_images_insert" ON storage.objects;
CREATE POLICY "student_applicant_images_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'applicant-images'
    AND (
      name LIKE ((SELECT auth.uid())::text || '%')
      OR private.is_admin()
    )
  );

DROP POLICY IF EXISTS "student_applicant_images_update" ON storage.objects;
CREATE POLICY "student_applicant_images_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'applicant-images'
    AND (
      name LIKE ((SELECT auth.uid())::text || '%')
      OR private.is_admin()
    )
  )
  WITH CHECK (
    bucket_id = 'applicant-images'
    AND (
      name LIKE ((SELECT auth.uid())::text || '%')
      OR private.is_admin()
    )
  );

DROP POLICY IF EXISTS "student_applicant_images_delete" ON storage.objects;
CREATE POLICY "student_applicant_images_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'applicant-images'
    AND (
      name LIKE ((SELECT auth.uid())::text || '%')
      OR private.is_admin()
    )
  );

-- 3. SEED DEFAULT DATA (Idempotent)

-- Default active academic year
INSERT INTO public.academic_years (name, code, start_date, end_date, is_active)
VALUES ('2025/2026', '2526', '2025-07-01', '2026-06-30', TRUE)
ON CONFLICT (code) DO NOTHING;

-- Default public app_config placeholders
INSERT INTO public.app_config (key, value) VALUES
  ('school_name', '"Sekolah SPMB"'::jsonb),
  ('academic_year', '"2025/2026"'::jsonb),
  ('show_statistics', 'true'::jsonb),
  ('stat_students', '"500+"'::jsonb),
  ('stat_teachers', '"40+"'::jsonb),
  ('stat_graduation', '"98%"'::jsonb),
  ('fonnte_enabled', 'false'::jsonb),
  ('fonnte_country_code', '"62"'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Default email templates (interviewer + student notifications)
INSERT INTO public.email_templates (template_key, name, subject, html_body, text_body) VALUES
  (
    'interview_assigned',
    'Penugasan Wawancara',
    'Penugasan Wawancara Calon Siswa {{student_name}}',
    '<p>Halo {{interviewer_name}},</p><p>Anda telah ditugaskan untuk melakukan interview dengan calon siswa:</p><ul><li><strong>Nama Siswa:</strong> {{student_name}}</li><li><strong>No. Registrasi:</strong> {{registration_number}}</li><li><strong>Tanggal:</strong> {{interview_date}}</li><li><strong>Waktu:</strong> {{interview_time}}</li><li><strong>Tipe:</strong> {{interview_type}}</li></ul>{{#if meeting_link}}<p><strong>Link Meeting:</strong> <a href="{{meeting_link}}">{{meeting_link}}</a></p>{{/if}}{{#if admin_notes}}<p><strong>Catatan Admin:</strong> {{admin_notes}}</p>{{/if}}<p>Terima kasih atas dedikasi Anda!</p>',
    E'Halo {{interviewer_name}},\n\nAnda telah ditugaskan untuk melakukan interview dengan calon siswa:\n\nNama Siswa: {{student_name}}\nNo. Registrasi: {{registration_number}}\nTanggal: {{interview_date}}\nWaktu: {{interview_time}}\nTipe: {{interview_type}}\n{{#if meeting_link}}\nLink Meeting: {{meeting_link}}\n{{/if}}\n{{#if admin_notes}}\nCatatan Admin: {{admin_notes}}\n{{/if}}\n\nTerima kasih atas dedikasi Anda!'
  ),
  (
    'registration_success',
    'Selamat Datang - Akun Terdaftar',
    'Selamat Datang di Portal SPMB',
    '<p>Halo {{nama_lengkap}},</p><p>Akun SPMB Anda telah berhasil dibuat. Silakan login ke portal untuk melengkapi formulir pendaftaran dan memantau status seleksi Anda.</p><p>Terima kasih.</p>',
    E'Halo {{nama_lengkap}},\n\nAkun SPMB Anda telah berhasil dibuat. Silakan login ke portal untuk melengkapi formulir pendaftaran dan memantau status seleksi Anda.\n\nTerima kasih.'
  ),
  (
    'application_approved',
    'Pendaftaran Disetujui (Approved)',
    'Selamat! Pendaftaran Anda Diterima ({{registration_number}})',
    '<p>Halo {{nama_lengkap}},</p><p>Selamat! Pendaftaran Anda dengan nomor registrasi <strong>{{registration_number}}</strong> telah <strong>DITERIMA / DISETUJUI</strong> oleh panitia SPMB.</p>{{#if admin_comments}}<p><strong>Catatan Panitia:</strong> {{admin_comments}}</p>{{/if}}<p>Silakan login ke dashboard siswa untuk melihat langkah selanjutnya.</p>',
    E'Halo {{nama_lengkap}},\n\nSelamat! Pendaftaran Anda dengan nomor registrasi {{registration_number}} telah DITERIMA / DISETUJUI oleh panitia SPMB.\n{{#if admin_comments}}\nCatatan Panitia: {{admin_comments}}\n{{/if}}\nSilakan login ke dashboard siswa untuk melihat langkah selanjutnya.'
  ),
  (
    'application_rejected',
    'Pendaftaran Ditolak (Rejected)',
    'Pemberitahuan Status Pendaftaran ({{registration_number}})',
    '<p>Halo {{nama_lengkap}},</p><p>Terima kasih telah mendaftar di SPMB. Setelah dilakukan peninjauan, pendaftaran Anda dengan nomor registrasi <strong>{{registration_number}}</strong> saat ini <strong>belum dapat diterima</strong>.</p>{{#if admin_comments}}<p><strong>Catatan Panitia:</strong> {{admin_comments}}</p>{{/if}}<p>Silakan hubungi panitia apabila membutuhkan informasi lebih lanjut.</p>',
    E'Halo {{nama_lengkap}},\n\nTerima kasih telah mendaftar di SPMB. Setelah dilakukan peninjauan, pendaftaran Anda dengan nomor registrasi {{registration_number}} saat ini belum dapat diterima.\n{{#if admin_comments}}\nCatatan Panitia: {{admin_comments}}\n{{/if}}\nSilakan hubungi panitia apabila membutuhkan informasi lebih lanjut.'
  ),
  (
    'application_needs_revision',
    'Pendaftaran Perlu Revisi',
    'Formulir Pendaftaran Perlu Revisi ({{registration_number}})',
    '<p>Halo {{nama_lengkap}},</p><p>Formulir pendaftaran Anda (No. Registrasi: <strong>{{registration_number}}</strong>) dikembalikan untuk dilengkapi / direvisi.</p>{{#if admin_comments}}<p><strong>Catatan Panitia:</strong> {{admin_comments}}</p>{{/if}}<p>Silakan login ke dashboard siswa untuk memperbarui data Anda.</p>',
    E'Halo {{nama_lengkap}},\n\nFormulir pendaftaran Anda (No. Registrasi: {{registration_number}}) dikembalikan untuk dilengkapi / direvisi.\n{{#if admin_comments}}\nCatatan Panitia: {{admin_comments}}\n{{/if}}\nSilakan login ke dashboard siswa untuk memperbarui data Anda.'
  ),
  (
    'interview_scheduled',
    'Jadwal Wawancara Siswa',
    'Jadwal Wawancara SPMB - {{interview_date}}',
    '<p>Halo {{nama_lengkap}},</p><p>Jadwal wawancara Anda telah ditetapkan:</p><ul><li><strong>Tanggal:</strong> {{interview_date}}</li><li><strong>Waktu:</strong> {{interview_time}}</li><li><strong>Lokasi / Link:</strong> {{meeting_link}}</li></ul><p>Mohon hadir tepat waktu. Terima kasih.</p>',
    E'Halo {{nama_lengkap}},\n\nJadwal wawancara Anda telah ditetapkan:\nTanggal: {{interview_date}}\nWaktu: {{interview_time}}\nLokasi / Link: {{meeting_link}}\n\nMohon hadir tepat waktu. Terima kasih.'
  ),
  (
    'exam_graded',
    'Hasil Ujian Seleksi Tersedia',
    'Hasil Ujian {{exam_title}} Sudah Tersedia',
    '<p>Halo {{nama_lengkap}},</p><p>Hasil ujian <strong>{{exam_title}}</strong> Anda telah selesai dinilai:</p><ul><li><strong>Skor:</strong> {{total_points}} / {{max_points}} ({{percentage}}%)</li><li><strong>Status:</strong> {{status_kelulusan}}</li></ul><p>Silakan login ke dashboard siswa untuk melihat rincian hasil ujian Anda.</p>',
    E'Halo {{nama_lengkap}},\n\nHasil ujian {{exam_title}} Anda telah selesai dinilai:\nSkor: {{total_points}} / {{max_points}} ({{percentage}}%)\nStatus: {{status_kelulusan}}\n\nSilakan login ke dashboard siswa untuk melihat rincian hasil ujian Anda.'
  ),
  (
    'payment_update',
    'Update Status Pembayaran',
    'Update Status Pembayaran SPMB',
    '<p>Halo {{nama_lengkap}},</p><p>Status pembayaran Anda senilai <strong>{{amount}}</strong> telah diperbarui menjadi: <strong>{{status}}</strong>.</p><p>Silakan login ke dashboard siswa untuk melihat riwayat pembayaran Anda.</p>',
    E'Halo {{nama_lengkap}},\n\nStatus pembayaran Anda senilai {{amount}} telah diperbarui menjadi: {{status}}.\n\nSilakan login ke dashboard siswa untuk melihat riwayat pembayaran Anda.'
  )
ON CONFLICT (template_key) DO NOTHING;

-- Default WhatsApp templates (single + group)
INSERT INTO public.whatsapp_templates (template_key, template_name, description, message_body, variables, is_active) VALUES
  ('custom_message', 'Pesan Kustom', 'Template pesan kustom untuk tes dan pengumuman', E'Halo {{nama_lengkap}},\n\n{{message_content}}\n\n*SPMB Admin*', '["nama_lengkap", "message_content"]'::jsonb, TRUE),
  ('test_message', 'Test Message', 'Pesan tes koneksi WhatsApp', 'Halo {{nama_lengkap}}, ini adalah pesan tes dari sistem SPMB. Jika Anda menerima pesan ini, berarti koneksi WhatsApp telah berhasil.', '["nama_lengkap"]'::jsonb, TRUE),
  ('registration_success', 'Welcome Message - Registration Success', 'Pesan selamat datang saat siswa berhasil membuat akun', 'Halo {{nama_lengkap}}, selamat datang di Portal SPMB! Akun Anda telah berhasil dibuat. Silakan login untuk melengkapi data pendaftaran Anda.', '["nama_lengkap"]'::jsonb, TRUE),
  ('application_submitted', 'Pendaftaran Disubmit (Submitted)', 'Notifikasi saat formulir pendaftaran berhasil disubmit', 'Halo {{nama_lengkap}}, formulir pendaftaran Anda (No. Registrasi: {{registration_number}}) telah berhasil disubmit dan saat ini sedang dalam proses verifikasi oleh panitia. Terima kasih.', '["nama_lengkap", "registration_number"]'::jsonb, TRUE),
  ('application_approved', 'Pendaftaran Disetujui (Approved)', 'Notifikasi saat pendaftaran disetujui', 'Selamat {{nama_lengkap}}! Pendaftaran Anda (No. Registrasi: {{registration_number}}) telah DISETUJUI oleh panitia. Silakan cek dashboard Anda untuk langkah selanjutnya.', '["nama_lengkap", "registration_number"]'::jsonb, TRUE),
  ('application_needs_revision', 'Pendaftaran Perlu Revisi (Needs Revision)', 'Notifikasi saat pendaftaran dikembalikan ke draft untuk revisi', E'Halo {{nama_lengkap}}, pendaftaran Anda (No. Registrasi: {{registration_number}}) memerlukan revisi. \n\nCatatan Admin:\n{{admin_comments}}\n\nSilakan login ke dashboard untuk memperbaiki data Anda.', '["nama_lengkap", "registration_number", "admin_comments"]'::jsonb, TRUE),
  ('application_rejected', 'Pendaftaran Ditolak (Rejected)', 'Notifikasi saat pendaftaran ditolak', 'Mohon maaf {{nama_lengkap}}, pendaftaran Anda (No. Registrasi: {{registration_number}}) DITOLAK. Silakan hubungi panitia untuk informasi lebih lanjut.', '["nama_lengkap", "registration_number"]'::jsonb, TRUE),
  ('application_unlocked', 'Pendaftaran Dibuka Kembali (Unlocked)', 'Notifikasi saat pendaftaran di-unlock untuk revisi', 'Halo {{nama_lengkap}}, akses formulir pendaftaran Anda (No. Registrasi: {{registration_number}}) telah DIBUKA KEMBALI. Silakan perbarui data Anda sesuai dengan instruksi yang diberikan.', '["nama_lengkap", "registration_number"]'::jsonb, TRUE),
  ('exam_results_available', 'Hasil Ujian Keluar (Exam Results Available)', 'Notifikasi saat hasil ujian sudah keluar', 'Halo {{nama_lengkap}}, hasil ujian untuk (No. Registrasi: {{registration_number}}) Anda telah keluar. Silakan login ke dashboard untuk melihat detail nilai Anda.', '["nama_lengkap", "registration_number"]'::jsonb, TRUE),
  ('exam_submitted', 'Ujian Selesai (Exam Submitted)', 'Notifikasi saat peserta menyelesaikan ujian', E'Halo {{nama_lengkap}},\n\nJawaban ujian *{{exam_title}}* (No. Registrasi: {{registration_number}}) telah berhasil disubmit pada {{tanggal_submit}}. Terima kasih telah mengikuti ujian.', '["nama_lengkap", "exam_title", "tanggal_submit", "registration_number"]'::jsonb, TRUE),
  ('exam_graded', 'Nilai Ujian Tersedia (Exam Graded)', 'Notifikasi saat ujian selesai dinilai', E'Halo {{nama_lengkap}},\n\nHasil ujian *{{exam_title}}* Anda sudah tersedia:\nSkor: {{total_points}}/{{max_points}} ({{percentage}}%)\nStatus: {{status_kelulusan}}', '["nama_lengkap", "exam_title", "total_points", "max_points", "percentage", "status_kelulusan"]'::jsonb, TRUE),
  ('exam_submission_confirmation', 'Konfirmasi Pengumpulan Ujian (Exam Submission)', 'Notifikasi konfirmasi ujian disubmit', 'Halo {{nama_lengkap}}, jawaban ujian Anda (No. Registrasi: {{registration_number}}) telah berhasil disubmit. Nilai akan segera diproses oleh sistem.', '["nama_lengkap", "registration_number"]'::jsonb, TRUE),
  ('interview_scheduled', 'Jadwal Interview (Interview Scheduled)', 'Notifikasi pengaturan jadwal interview', E'Halo {{nama_lengkap}}, jadwal interview Anda telah ditetapkan. \nTanggal: {{interview_date}}\nWaktu: {{interview_time}}\nLink/Lokasi: {{meeting_link}}\n\nMohon hadir tepat waktu. Terima kasih.', '["nama_lengkap", "interview_date", "interview_time", "meeting_link"]'::jsonb, TRUE),
  ('payment_update', 'Update Pembayaran (Payment Status Update)', 'Notifikasi saat status pembayaran diperbarui', 'Halo {{nama_lengkap}}, status pembayaran Anda senilai {{amount}} untuk biaya pendaftaran telah diperbarui menjadi: {{status}}. Terima kasih.', '["nama_lengkap", "amount", "status"]'::jsonb, TRUE),
  ('documents_available', 'Dokumen Pendaftaran Tersedia', 'Notifikasi saat dokumen pendaftaran tersedia untuk diunduh', E'Halo {{nama_lengkap}},\n\nTerdapat {{document_count}} dokumen pendaftaran yang tersedia untuk Anda.\n{{access_instructions}}\n\nSilakan login ke portal SPMB untuk mengunduh.', '["nama_lengkap", "document_count", "access_instructions"]'::jsonb, TRUE),
  ('registration_documents_available', 'Dokumen Tersedia (Documents Available)', 'Notifikasi ketersediaan surat/dokumen untuk didownload', 'Halo {{nama_lengkap}}, dokumen resmi pendaftaran Anda (No. Registrasi: {{registration_number}}) kini telah tersedia untuk diunduh. Silakan login ke portal dan masuk ke menu Surat Pendaftaran.', '["nama_lengkap", "registration_number"]'::jsonb, TRUE),
  ('group_new_registration', 'Grup - Pendaftaran Baru', 'Notifikasi grup saat ada pendaftaran baru', E'📋 *Pendaftaran Baru*\nNama: {{nama_lengkap}}\nNo. Registrasi: {{registration_number}}\nTanggal: {{tanggal}}', '["nama_lengkap", "registration_number", "tanggal"]'::jsonb, TRUE),
  ('group_status_approved', 'Grup - Pendaftaran Disetujui', 'Notifikasi grup saat pendaftaran disetujui', E'✅ *Disetujui*\nNama: {{nama_lengkap}}\nNo. Registrasi: {{registration_number}}', '["nama_lengkap", "registration_number"]'::jsonb, TRUE),
  ('group_status_rejected', 'Grup - Pendaftaran Ditolak', 'Notifikasi grup saat pendaftaran ditolak', E'❌ *Ditolak*\nNama: {{nama_lengkap}}\nNo. Registrasi: {{registration_number}}', '["nama_lengkap", "registration_number"]'::jsonb, TRUE),
  ('group_status_revision', 'Grup - Perlu Revisi', 'Notifikasi grup saat pendaftaran perlu revisi', E'🔄 *Perlu Revisi*\nNama: {{nama_lengkap}}\nNo. Registrasi: {{registration_number}}\nCatatan: {{admin_comments}}', '["nama_lengkap", "registration_number", "admin_comments"]'::jsonb, TRUE),
  ('group_interview_scheduled', 'Grup - Interview Dijadwalkan', 'Notifikasi grup saat interview dijadwalkan', E'📅 *Interview Dijadwalkan*\nNama: {{nama_lengkap}}\nTanggal: {{interview_date}}\nWaktu: {{interview_time}}', '["nama_lengkap", "interview_date", "interview_time"]'::jsonb, TRUE)
ON CONFLICT (template_key) DO NOTHING;

-- Default wawancara criteria & question bank (only seed if table is empty)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.wawancara_criteria LIMIT 1) THEN
    INSERT INTO public.wawancara_criteria (name, description, weight, sort_order) VALUES
      ('Motivasi Belajar', 'Penilaian terhadap semangat dan alasan siswa ingin bersekolah di sini', 8, 1),
      ('Kemampuan Komunikasi', 'Kemampuan siswa dalam menyampaikan pikiran dan menjawab pertanyaan', 7, 2),
      ('Pengetahuan Umum', 'Wawasan umum siswa tentang pendidikan dan lingkungan sekitar', 6, 3),
      ('Sikap dan Perilaku', 'Kesopanan, kepercayaan diri, dan sikap selama wawancara', 8, 4),
      ('Dukungan Orang Tua', 'Keterlibatan dan dukungan orang tua terhadap pendidikan anak', 5, 5),
      ('Kesiapan Akademik', 'Kesiapan dasar akademik siswa untuk mengikuti pembelajaran', 6, 6);

    INSERT INTO public.wawancara_question_bank (criteria_id, question_text, answer_guide, sort_order)
    SELECT c.id, q.question_text, q.answer_guide, q.sort_order
    FROM public.wawancara_criteria c
    CROSS JOIN LATERAL (
      VALUES
        (CASE c.name
          WHEN 'Motivasi Belajar' THEN 'Mengapa kamu ingin bersekolah di sini?'
          WHEN 'Kemampuan Komunikasi' THEN 'Ceritakan tentang dirimu, keluargamu, dan hobimu!'
          WHEN 'Pengetahuan Umum' THEN 'Siapa nama presiden Indonesia saat ini?'
          WHEN 'Sikap dan Perilaku' THEN 'Apa yang akan kamu lakukan jika melihat temanmu kesulitan?'
          WHEN 'Dukungan Orang Tua' THEN 'Siapa yang paling mendukungmu untuk bersekolah di sini?'
          WHEN 'Kesiapan Akademik' THEN 'Mata pelajaran apa yang paling kamu sukai? Mengapa?'
        END,
        CASE c.name
          WHEN 'Motivasi Belajar' THEN 'Jawaban ideal menunjukkan pengetahuan tentang sekolah dan motivasi intrinsik'
          WHEN 'Kemampuan Komunikasi' THEN 'Perhatikan kelancaran, struktur cerita, dan kepercayaan diri'
          WHEN 'Pengetahuan Umum' THEN 'Perhatikan ketepatan pengetahuan kewarganegaraan dan wawasan tambahan'
          WHEN 'Sikap dan Perilaku' THEN 'Jawaban ideal menunjukkan empati dan keinginan membantu'
          WHEN 'Dukungan Orang Tua' THEN 'Perhatikan kehadiran orang tua dan keterlibatan mereka'
          WHEN 'Kesiapan Akademik' THEN 'Perhatikan antusiasme dan kemampuan menjelaskan alasan'
        END, 1),
        (CASE c.name
          WHEN 'Motivasi Belajar' THEN 'Apa cita-citamu ketika besar nanti?'
          WHEN 'Kemampuan Komunikasi' THEN 'Jika kamu bisa pergi ke mana saja, ke mana kamu akan pergi dan mengapa?'
          WHEN 'Pengetahuan Umum' THEN 'Apa ibu kota provinsi tempat tinggalmu?'
          WHEN 'Sikap dan Perilaku' THEN 'Bagaimana sikapmu ketika ada teman yang berbeda pendapat denganmu?'
          WHEN 'Dukungan Orang Tua' THEN 'Bagaimana orang tuamu membantumu belajar di rumah?'
          WHEN 'Kesiapan Akademik' THEN 'Ceritakan satu hal baru yang kamu pelajari minggu ini!'
        END,
        CASE c.name
          WHEN 'Motivasi Belajar' THEN 'Perhatikan kejelasan visi dan hubungannya dengan pendidikan'
          WHEN 'Kemampuan Komunikasi' THEN 'Perhatikan imajinasi, logika, dan kemampuan berargumen'
          WHEN 'Pengetahuan Umum' THEN 'Perhatikan pengetahuan geografi dasar'
          WHEN 'Sikap dan Perilaku' THEN 'Jawaban ideal menunjukkan toleransi dan kemampuan menghargai perbedaan'
          WHEN 'Dukungan Orang Tua' THEN 'Perhatikan pola belajar di rumah dan peran orang tua'
          WHEN 'Kesiapan Akademik' THEN 'Perhatikan rasa ingin tahu dan kemampuan mengingat pelajaran'
        END, 2)
    ) AS q(question_text, answer_guide, sort_order)
    WHERE q.question_text IS NOT NULL;
  END IF;
END $$;
