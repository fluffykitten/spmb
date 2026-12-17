export interface EmailVariableDef {
  key: string;
  label: string;
  sample: string;
}

export interface EmailTemplateMetadata {
  description: string;
  variables: EmailVariableDef[];
  defaultSubject: string;
  defaultHtml: string;
  defaultText: string;
}

export const EMAIL_TEMPLATE_DEFAULTS: Record<string, EmailTemplateMetadata> = {
  interview_assigned: {
    description: 'Dikirim ke pewawancara saat ditugaskan jadwal wawancara calon siswa.',
    variables: [
      { key: 'interviewer_name', label: 'Nama Pewawancara', sample: 'Budi Santoso, S.Pd.' },
      { key: 'student_name', label: 'Nama Siswa', sample: 'Ahmad Fauzan' },
      { key: 'registration_number', label: 'No. Registrasi', sample: 'SPMB-2728-001' },
      { key: 'interview_date', label: 'Tanggal Interview', sample: 'Senin, 12 Januari 2027' },
      { key: 'interview_time', label: 'Waktu Interview', sample: '09:00 - 09:30 WIB' },
      { key: 'interview_type', label: 'Tipe', sample: 'Online' },
      { key: 'meeting_link', label: 'Link Meeting', sample: 'https://meet.google.com/abc-defg-hij' },
      { key: 'admin_notes', label: 'Catatan Admin', sample: 'Mohon fokus pada kesiapan akademik.' },
    ],
    defaultSubject: 'Penugasan Wawancara Calon Siswa {{student_name}}',
    defaultHtml:
      '<p>Halo {{interviewer_name}},</p><p>Anda telah ditugaskan untuk melakukan interview dengan calon siswa:</p><ul><li><strong>Nama Siswa:</strong> {{student_name}}</li><li><strong>No. Registrasi:</strong> {{registration_number}}</li><li><strong>Tanggal:</strong> {{interview_date}}</li><li><strong>Waktu:</strong> {{interview_time}}</li><li><strong>Tipe:</strong> {{interview_type}}</li></ul>{{#if meeting_link}}<p><strong>Link Meeting:</strong> <a href="{{meeting_link}}">{{meeting_link}}</a></p>{{/if}}{{#if admin_notes}}<p><strong>Catatan Admin:</strong> {{admin_notes}}</p>{{/if}}<p>Terima kasih atas dedikasi Anda!</p>',
    defaultText:
      'Halo {{interviewer_name}},\n\nAnda telah ditugaskan untuk melakukan interview dengan calon siswa:\n\nNama Siswa: {{student_name}}\nNo. Registrasi: {{registration_number}}\nTanggal: {{interview_date}}\nWaktu: {{interview_time}}\nTipe: {{interview_type}}\n{{#if meeting_link}}\nLink Meeting: {{meeting_link}}\n{{/if}}\n{{#if admin_notes}}\nCatatan Admin: {{admin_notes}}\n{{/if}}\n\nTerima kasih atas dedikasi Anda!',
  },
  registration_success: {
    description: 'Dikirim ke calon siswa saat pertama kali membuat akun pendaftaran.',
    variables: [
      { key: 'nama_lengkap', label: 'Nama Siswa', sample: 'Ahmad Fauzan' },
    ],
    defaultSubject: 'Selamat Datang di Portal SPMB',
    defaultHtml:
      '<p>Halo {{nama_lengkap}},</p><p>Akun SPMB Anda telah berhasil dibuat. Silakan login ke portal untuk melengkapi formulir pendaftaran dan memantau status seleksi Anda.</p><p>Terima kasih.</p>',
    defaultText:
      'Halo {{nama_lengkap}},\n\nAkun SPMB Anda telah berhasil dibuat. Silakan login ke portal untuk melengkapi formulir pendaftaran dan memantau status seleksi Anda.\n\nTerima kasih.',
  },
  application_approved: {
    description: 'Dikirim ke siswa saat status pendaftaran disetujui (Diterima).',
    variables: [
      { key: 'nama_lengkap', label: 'Nama Siswa', sample: 'Ahmad Fauzan' },
      { key: 'registration_number', label: 'No. Registrasi', sample: 'SPMB-2728-001' },
      { key: 'admin_comments', label: 'Catatan Panitia', sample: 'Silakan melengkapi berkas daftar ulang sebelum 30 Januari.' },
    ],
    defaultSubject: 'Selamat! Pendaftaran Anda Diterima ({{registration_number}})',
    defaultHtml:
      '<p>Halo {{nama_lengkap}},</p><p>Selamat! Pendaftaran Anda dengan nomor registrasi <strong>{{registration_number}}</strong> telah <strong>DITERIMA / DISETUJUI</strong> oleh panitia SPMB.</p>{{#if admin_comments}}<p><strong>Catatan Panitia:</strong> {{admin_comments}}</p>{{/if}}<p>Silakan login ke dashboard siswa untuk melihat langkah selanjutnya.</p>',
    defaultText:
      'Halo {{nama_lengkap}},\n\nSelamat! Pendaftaran Anda dengan nomor registrasi {{registration_number}} telah DITERIMA / DISETUJUI oleh panitia SPMB.\n{{#if admin_comments}}\nCatatan Panitia: {{admin_comments}}\n{{/if}}\nSilakan login ke dashboard siswa untuk melihat langkah selanjutnya.',
  },
  application_rejected: {
    description: 'Dikirim ke siswa apabila pendaftaran ditolak.',
    variables: [
      { key: 'nama_lengkap', label: 'Nama Siswa', sample: 'Ahmad Fauzan' },
      { key: 'registration_number', label: 'No. Registrasi', sample: 'SPMB-2728-001' },
      { key: 'admin_comments', label: 'Catatan Panitia', sample: 'Kuota gelombang saat ini telah terpenuhi.' },
    ],
    defaultSubject: 'Pemberitahuan Status Pendaftaran ({{registration_number}})',
    defaultHtml:
      '<p>Halo {{nama_lengkap}},</p><p>Terima kasih telah mendaftar di SPMB. Setelah dilakukan peninjauan, pendaftaran Anda dengan nomor registrasi <strong>{{registration_number}}</strong> saat ini <strong>belum dapat diterima</strong>.</p>{{#if admin_comments}}<p><strong>Catatan Panitia:</strong> {{admin_comments}}</p>{{/if}}<p>Silakan hubungi panitia apabila membutuhkan informasi lebih lanjut.</p>',
    defaultText:
      'Halo {{nama_lengkap}},\n\nTerima kasih telah mendaftar di SPMB. Setelah dilakukan peninjauan, pendaftaran Anda dengan nomor registrasi {{registration_number}} saat ini belum dapat diterima.\n{{#if admin_comments}}\nCatatan Panitia: {{admin_comments}}\n{{/if}}\nSilakan hubungi panitia apabila membutuhkan informasi lebih lanjut.',
  },
  application_needs_revision: {
    description: 'Dikirim ke siswa saat formulir dikembalikan untuk revisi atau dilengkapi.',
    variables: [
      { key: 'nama_lengkap', label: 'Nama Siswa', sample: 'Ahmad Fauzan' },
      { key: 'registration_number', label: 'No. Registrasi', sample: 'SPMB-2728-001' },
      { key: 'admin_comments', label: 'Catatan Panitia', sample: 'Mohon perbaiki scan Kartu Keluarga yang kurang jelas.' },
    ],
    defaultSubject: 'Formulir Pendaftaran Perlu Revisi ({{registration_number}})',
    defaultHtml:
      '<p>Halo {{nama_lengkap}},</p><p>Formulir pendaftaran Anda (No. Registrasi: <strong>{{registration_number}}</strong>) dikembalikan untuk dilengkapi / direvisi.</p>{{#if admin_comments}}<p><strong>Catatan Panitia:</strong> {{admin_comments}}</p>{{/if}}<p>Silakan login ke dashboard siswa untuk memperbarui data Anda.</p>',
    defaultText:
      'Halo {{nama_lengkap}},\n\nFormulir pendaftaran Anda (No. Registrasi: {{registration_number}}) dikembalikan untuk dilengkapi / direvisi.\n{{#if admin_comments}}\nCatatan Panitia: {{admin_comments}}\n{{/if}}\nSilakan login ke dashboard siswa untuk memperbarui data Anda.',
  },
  interview_scheduled: {
    description: 'Dikirim ke siswa saat jadwal wawancara telah disetujui atau ditetapkan admin.',
    variables: [
      { key: 'nama_lengkap', label: 'Nama Siswa', sample: 'Ahmad Fauzan' },
      { key: 'interview_date', label: 'Tanggal Interview', sample: 'Senin, 12 Januari 2027' },
      { key: 'interview_time', label: 'Waktu Interview', sample: '09:00 - 09:30 WIB' },
      { key: 'meeting_link', label: 'Lokasi / Link Meeting', sample: 'Ruang Wawancara Sekolah' },
    ],
    defaultSubject: 'Jadwal Wawancara SPMB - {{interview_date}}',
    defaultHtml:
      '<p>Halo {{nama_lengkap}},</p><p>Jadwal wawancara Anda telah ditetapkan:</p><ul><li><strong>Tanggal:</strong> {{interview_date}}</li><li><strong>Waktu:</strong> {{interview_time}}</li><li><strong>Lokasi / Link:</strong> {{meeting_link}}</li></ul><p>Mohon hadir tepat waktu. Terima kasih.</p>',
    defaultText:
      'Halo {{nama_lengkap}},\n\nJadwal wawancara Anda telah ditetapkan:\nTanggal: {{interview_date}}\nWaktu: {{interview_time}}\nLokasi / Link: {{meeting_link}}\n\nMohon hadir tepat waktu. Terima kasih.',
  },
  exam_graded: {
    description: 'Dikirim ke siswa saat ujian seleksi sudah selesai dinilai.',
    variables: [
      { key: 'nama_lengkap', label: 'Nama Siswa', sample: 'Ahmad Fauzan' },
      { key: 'exam_title', label: 'Judul Ujian', sample: 'Tes Potensi Akademik' },
      { key: 'total_points', label: 'Total Skor', sample: '85' },
      { key: 'max_points', label: 'Skor Maksimal', sample: '100' },
      { key: 'percentage', label: 'Persentase', sample: '85' },
      { key: 'status_kelulusan', label: 'Status Kelulusan', sample: 'Lulus' },
    ],
    defaultSubject: 'Hasil Ujian {{exam_title}} Sudah Tersedia',
    defaultHtml:
      '<p>Halo {{nama_lengkap}},</p><p>Hasil ujian <strong>{{exam_title}}</strong> Anda telah selesai dinilai:</p><ul><li><strong>Skor:</strong> {{total_points}} / {{max_points}} ({{percentage}}%)</li><li><strong>Status:</strong> {{status_kelulusan}}</li></ul><p>Silakan login ke dashboard siswa untuk melihat rincian hasil ujian Anda.</p>',
    defaultText:
      'Halo {{nama_lengkap}},\n\nHasil ujian {{exam_title}} Anda telah selesai dinilai:\nSkor: {{total_points}} / {{max_points}} ({{percentage}}%)\nStatus: {{status_kelulusan}}\n\nSilakan login ke dashboard siswa untuk melihat rincian hasil ujian Anda.',
  },
  payment_update: {
    description: 'Dikirim ke siswa saat status pembayaran diperbarui oleh admin.',
    variables: [
      { key: 'nama_lengkap', label: 'Nama Siswa', sample: 'Ahmad Fauzan' },
      { key: 'amount', label: 'Nominal', sample: 'Rp 500.000' },
      { key: 'status', label: 'Status Pembayaran', sample: 'Lunas' },
    ],
    defaultSubject: 'Update Status Pembayaran SPMB',
    defaultHtml:
      '<p>Halo {{nama_lengkap}},</p><p>Status pembayaran Anda senilai <strong>{{amount}}</strong> telah diperbarui menjadi: <strong>{{status}}</strong>.</p><p>Silakan login ke dashboard siswa untuk melihat riwayat pembayaran Anda.</p>',
    defaultText:
      'Halo {{nama_lengkap}},\n\nStatus pembayaran Anda senilai {{amount}} telah diperbarui menjadi: {{status}}.\n\nSilakan login ke dashboard siswa untuk melihat riwayat pembayaran Anda.',
  },
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderEmailPreview(
  template: string,
  variables: Record<string, string>,
  escapeValues = true,
): string {
  let output = template;

  output = output.replace(
    /\{\{#if\s+([a-zA-Z0-9_]+)\}\}([\s\S]*?)\{\{\/if\}\}/g,
    (_match, key, inner) => {
      const val = variables[key];
      return val !== undefined && val !== null && String(val).trim() !== '' ? inner : '';
    },
  );

  output = output.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_match, key) => {
    const raw = variables[key];
    if (raw === undefined || raw === null) return '';
    const str = String(raw);
    return escapeValues ? escapeHtml(str) : str;
  });

  return output;
}

export function htmlToPlainText(html: string): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<\/ul>|<\/ol>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
