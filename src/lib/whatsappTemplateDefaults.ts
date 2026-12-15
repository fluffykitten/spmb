export interface TemplateMeta {
  title: string;
  trigger: string;
  category: 'student' | 'group';
  defaultBody: string;
}

export const WHATSAPP_TEMPLATE_META: Record<string, TemplateMeta> = {
  registration_success: {
    title: 'Selamat Datang (Buat Akun)',
    trigger: 'Dikirim otomatis ke siswa saat baru saja membuat akun.',
    category: 'student',
    defaultBody:
      'Halo {{nama_lengkap}}, selamat datang di Portal SPMB! Akun Anda telah berhasil dibuat. Silakan login untuk melengkapi data pendaftaran Anda.'
  },
  application_submitted: {
    title: 'Formulir Berhasil Dikirim',
    trigger: 'Dikirim otomatis ke siswa saat selesai mengirim formulir pendaftaran.',
    category: 'student',
    defaultBody:
      'Halo {{nama_lengkap}}, formulir pendaftaran Anda (No. Registrasi: {{registration_number}}) telah berhasil disubmit dan saat ini sedang dalam proses verifikasi oleh panitia. Terima kasih.'
  },
  application_approved: {
    title: 'Pendaftaran Diterima',
    trigger: 'Dikirim ke siswa saat guru/admin menyetujui formulir pendaftaran.',
    category: 'student',
    defaultBody:
      'Selamat {{nama_lengkap}}! Pendaftaran Anda (No. Registrasi: {{registration_number}}) telah DISETUJUI oleh panitia. Silakan cek dashboard Anda untuk langkah selanjutnya.'
  },
  application_needs_revision: {
    title: 'Pendaftaran Perlu Revisi',
    trigger: 'Dikirim ke siswa saat formulir dikembalikan untuk dilengkapi/diperbaiki.',
    category: 'student',
    defaultBody:
      'Halo {{nama_lengkap}}, pendaftaran Anda (No. Registrasi: {{registration_number}}) memerlukan revisi. \n\nCatatan Admin:\n{{admin_comments}}\n\nSilakan login ke dashboard untuk memperbaiki data Anda.'
  },
  application_rejected: {
    title: 'Pendaftaran Ditolak',
    trigger: 'Dikirim ke siswa saat pendaftaran ditolak oleh panitia.',
    category: 'student',
    defaultBody:
      'Mohon maaf {{nama_lengkap}}, pendaftaran Anda (No. Registrasi: {{registration_number}}) DITOLAK. Silakan hubungi panitia untuk informasi lebih lanjut.'
  },
  application_unlocked: {
    title: 'Akses Formulir Dibuka Kembali',
    trigger: 'Dikirim ke siswa saat panitia membuka kembali formulir agar bisa diubah.',
    category: 'student',
    defaultBody:
      'Halo {{nama_lengkap}}, akses formulir pendaftaran Anda (No. Registrasi: {{registration_number}}) telah DIBUKA KEMBALI. Silakan perbarui data Anda sesuai dengan instruksi yang diberikan.'
  },
  interview_scheduled: {
    title: 'Jadwal Wawancara Siswa',
    trigger: 'Dikirim ke siswa saat jadwal wawancara ditetapkan atau disetujui.',
    category: 'student',
    defaultBody:
      'Halo {{nama_lengkap}}, jadwal interview Anda telah ditetapkan. \nTanggal: {{interview_date}}\nWaktu: {{interview_time}}\nLink/Lokasi: {{meeting_link}}\n\nMohon hadir tepat waktu. Terima kasih.'
  },
  exam_submitted: {
    title: 'Ujian Selesai Dikumpulkan',
    trigger: 'Dikirim ke siswa segera setelah mengumpulkan jawaban ujian.',
    category: 'student',
    defaultBody:
      'Halo {{nama_lengkap}},\n\nJawaban ujian *{{exam_title}}* (No. Registrasi: {{registration_number}}) telah berhasil disubmit pada {{tanggal_submit}}. Terima kasih telah mengikuti ujian.'
  },
  exam_submission_confirmation: {
    title: 'Konfirmasi Pengumpulan Ujian',
    trigger: 'Pesan konfirmasi cadangan saat ujian dikumpulkan.',
    category: 'student',
    defaultBody:
      'Halo {{nama_lengkap}}, jawaban ujian Anda (No. Registrasi: {{registration_number}}) telah berhasil disubmit. Nilai akan segera diproses oleh sistem.'
  },
  exam_graded: {
    title: 'Nilai Ujian Keluar',
    trigger: 'Dikirim ke siswa setelah guru selesai menilai hasil ujian.',
    category: 'student',
    defaultBody:
      'Halo {{nama_lengkap}},\n\nHasil ujian *{{exam_title}}* Anda sudah tersedia:\nSkor: {{total_points}}/{{max_points}} ({{percentage}}%)\nStatus: {{status_kelulusan}}'
  },
  exam_results_available: {
    title: 'Pengumuman Hasil Ujian',
    trigger: 'Notifikasi umum bahwa hasil ujian sudah bisa dilihat di portal.',
    category: 'student',
    defaultBody:
      'Halo {{nama_lengkap}}, hasil ujian untuk (No. Registrasi: {{registration_number}}) Anda telah keluar. Silakan login ke dashboard untuk melihat detail nilai Anda.'
  },
  payment_update: {
    title: 'Update Status Pembayaran',
    trigger: 'Dikirim ke siswa saat guru mencatat atau memperbarui pembayaran.',
    category: 'student',
    defaultBody:
      'Halo {{nama_lengkap}}, status pembayaran Anda senilai {{amount}} untuk biaya pendaftaran telah diperbarui menjadi: {{status}}. Terima kasih.'
  },
  documents_available: {
    title: 'Dokumen Pendaftaran Siap Diunduh',
    trigger: 'Dikirim ke siswa saat dokumen/berkas baru tersedia untuk diunduh.',
    category: 'student',
    defaultBody:
      'Halo {{nama_lengkap}},\n\nTerdapat {{document_count}} dokumen pendaftaran yang tersedia untuk Anda.\n{{access_instructions}}\n\nSilakan login ke portal SPMB untuk mengunduh.'
  },
  registration_documents_available: {
    title: 'Surat Resmi Pendaftaran Tersedia',
    trigger: 'Dikirim ke siswa saat surat resmi pendaftaran tersedia di portal.',
    category: 'student',
    defaultBody:
      'Halo {{nama_lengkap}}, dokumen resmi pendaftaran Anda (No. Registrasi: {{registration_number}}) kini telah tersedia untuk diunduh. Silakan login ke portal dan masuk ke menu Surat Pendaftaran.'
  },
  custom_message: {
    title: 'Pesan Manual / Pengumuman',
    trigger: 'Digunakan saat mengirim pesan manual atau tes kirim dari pengaturan.',
    category: 'student',
    defaultBody: 'Halo {{nama_lengkap}},\n\n{{message_content}}\n\n*SPMB Admin*'
  },
  test_message: {
    title: 'Pesan Tes Koneksi',
    trigger: 'Digunakan sistem untuk mengetes koneksi WhatsApp.',
    category: 'student',
    defaultBody:
      'Halo {{nama_lengkap}}, ini adalah pesan tes dari sistem SPMB. Jika Anda menerima pesan ini, berarti koneksi WhatsApp telah berhasil.'
  },
  group_new_registration: {
    title: 'Grup: Pendaftar Baru Masuk',
    trigger: 'Dikirim ke grup WhatsApp panitia setiap ada siswa mengirim formulir baru.',
    category: 'group',
    defaultBody:
      '📋 *Pendaftaran Baru*\nNama: {{nama_lengkap}}\nNo. Registrasi: {{registration_number}}\nTanggal: {{tanggal}}'
  },
  group_status_approved: {
    title: 'Grup: Siswa Diterima',
    trigger: 'Dikirim ke grup WhatsApp panitia saat pendaftaran siswa disetujui.',
    category: 'group',
    defaultBody:
      '✅ *Disetujui*\nNama: {{nama_lengkap}}\nNo. Registrasi: {{registration_number}}'
  },
  group_status_rejected: {
    title: 'Grup: Siswa Ditolak',
    trigger: 'Dikirim ke grup WhatsApp panitia saat pendaftaran siswa ditolak.',
    category: 'group',
    defaultBody:
      '❌ *Ditolak*\nNama: {{nama_lengkap}}\nNo. Registrasi: {{registration_number}}'
  },
  group_status_revision: {
    title: 'Grup: Siswa Perlu Revisi',
    trigger: 'Dikirim ke grup WhatsApp panitia saat formulir dikembalikan untuk revisi.',
    category: 'group',
    defaultBody:
      '🔄 *Perlu Revisi*\nNama: {{nama_lengkap}}\nNo. Registrasi: {{registration_number}}\nCatatan: {{admin_comments}}'
  },
  group_interview_scheduled: {
    title: 'Grup: Jadwal Wawancara Baru',
    trigger: 'Dikirim ke grup WhatsApp panitia saat siswa mengajukan jadwal wawancara.',
    category: 'group',
    defaultBody:
      '📅 *Interview Dijadwalkan*\nNama: {{nama_lengkap}}\nTanggal: {{interview_date}}\nWaktu: {{interview_time}}'
  }
};

export const VARIABLE_INFO: Record<string, { label: string; sample: string }> = {
  nama_lengkap: { label: 'Nama Siswa', sample: 'Budi Santoso' },
  registration_number: { label: 'No. Registrasi', sample: 'SPMB-2026-001' },
  tanggal: { label: 'Tanggal', sample: '15 Desember 2026' },
  tanggal_submit: { label: 'Tanggal Kirim', sample: '15/12/2026 10:30' },
  admin_comments: { label: 'Catatan Guru', sample: 'Mohon lengkapi scan Akta Kelahiran.' },
  interview_date: { label: 'Tanggal Wawancara', sample: '20 Desember 2026' },
  interview_time: { label: 'Waktu Wawancara', sample: '09:00 - 09:30' },
  meeting_link: { label: 'Lokasi / Link Meeting', sample: 'Ruang Wawancara Lt. 2' },
  exam_title: { label: 'Nama Ujian', sample: 'Tes Potensi Akademik' },
  total_points: { label: 'Skor Diperoleh', sample: '85' },
  max_points: { label: 'Skor Maksimal', sample: '100' },
  percentage: { label: 'Persentase Nilai', sample: '85.0' },
  status_kelulusan: { label: 'Status Kelulusan', sample: 'LULUS' },
  amount: { label: 'Nominal Bayar', sample: 'Rp 1.500.000' },
  status: { label: 'Status Bayar', sample: 'Lunas' },
  document_count: { label: 'Jumlah Dokumen', sample: '3' },
  access_instructions: { label: 'Instruksi Akses', sample: 'Unduh melalui menu Generate Dokumen.' },
  message_content: { label: 'Isi Pesan', sample: 'Harap hadir tepat waktu pukul 08.00 WIB.' }
};
