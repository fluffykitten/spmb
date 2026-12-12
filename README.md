# SPMB - Sistem Penerimaan Murid Baru

Aplikasi web manajemen penerimaan siswa baru (PPDB/SPMB) dengan pendaftaran online dinamis, ujian seleksi berbasis token, penjadwalan & penilaian wawancara, generator dokumen DOCX/PDF, dan notifikasi WhatsApp/Email otomatis.

**Tech Stack:** React + TypeScript (Vite + Tailwind CSS) · Supabase (Postgres, Auth, RLS, Storage, Edge Functions) · Cloudflare Workers Static Assets

---

## ✨ Fitur Utama

### 👨‍🎓 Portal Siswa
- **Pendaftaran Online** — Formulir dinamis yang dapat dikustomisasi admin
- **Dashboard Siswa** — Status pendaftaran, pembayaran, ujian, dan langkah selanjutnya
- **Ujian Online** — Portal ujian berbasis token, timer otomatis, proctoring log, dan auto-submit
- **Penjadwalan Interview** — Pengajuan jadwal wawancara (online/offline)
- **Dokumen & Surat** — Unduh dokumen dan surat keputusan (DOCX/PDF)

### 🛠️ Panel Admin
- **Dashboard & Analitik** — Statistik pendaftaran dan monitoring pendaftar
- **Manajemen Siswa & Gelombang** — Kelola pendaftar, tahun pelajaran, batch pendaftaran, dan status pembayaran
- **Manajemen & Penilaian Wawancara** — Jadwal interview, kriteria penilaian berbobot, dan laporan PDF
- **Exam Builder & Token** — Bank soal (PG/Benar-Salah/Esai), token single/batch, dan koreksi esai
- **Template DOCX/PDF & Form Builder** — Kustomisasi formulir, kop surat, dan template surat otomatis
- **Notifikasi WhatsApp & Email** — Terintegrasi dengan Fonnte (WhatsApp) dan Resend (Email) melalui Supabase Edge Functions

---

## 🚀 Setup Database Supabase Baru (Fresh Project)

1. Buat project baru di [Supabase Dashboard](https://supabase.com/dashboard).
2. Install [Supabase CLI](https://supabase.com/docs/guides/cli) dan login:
   ```bash
   npx supabase login
   npx supabase link --project-ref <PROJECT_REF>
   ```
3. Push skema database, RLS policies, RPC functions, storage buckets, dan seed data awal:
   ```bash
   npx supabase db push
   ```
4. Deploy semua Supabase Edge Functions:
   ```bash
   npx supabase functions deploy setup-admin --no-verify-jwt
   npx supabase functions deploy admin-users --no-verify-jwt
   npx supabase functions deploy send-whatsapp --no-verify-jwt
   npx supabase functions deploy notify-interviewer --no-verify-jwt
   ```
   *(Catatan: verifikasi JWT ditangani langsung di dalam Edge Functions melalui `supabase.auth.getUser()` sehingga kompatibel dengan signing keys modern Supabase.)*
5. *(Opsional)* Set secret untuk pengiriman email interviewer via Resend:
   ```bash
   npx supabase secrets set RESEND_API_KEY=re_xxxxxxxxx EMAIL_FROM=spmb@domain-sekolah.com
   ```
6. Konfigurasi token Fonnte WhatsApp dilakukan langsung dari UI Admin (**WhatsApp Management → Settings**).

---

## 💻 Menjalankan secara Lokal

1. Install dependencies:
   ```bash
   npm install
   ```
2. Salin `.env.example` menjadi `.env` dan isi dengan URL & Publishable Key dari **Supabase Dashboard → Project Settings → API**:
   ```env
   VITE_SUPABASE_URL=https://<PROJECT_REF>.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY>
   ```
3. Jalankan dev server:
   ```bash
   npm run dev
   ```
4. Buka `http://localhost:5173`. Pada kunjungan pertama (saat belum ada akun admin), aplikasi akan otomatis mengarahkan ke halaman `/setup` untuk membuat akun Super Admin pertama.

---

## ☁️ Deploy ke Cloudflare Workers

Proyek ini sudah dikonfigurasi di `wrangler.jsonc` menggunakan **Workers Static Assets** dengan `single-page-application` routing.

### Deploy via Wrangler CLI
1. Pastikan `.env` (atau environment CI) berisi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY`.
2. Build aplikasi:
   ```bash
   npm run build
   ```
3. Deploy ke Cloudflare Workers:
   ```bash
   npx wrangler deploy
   ```

### Deploy via Cloudflare Git Integration
- **Build command:** `npm run build`
- **Deploy command:** `npx wrangler deploy`
- **Build environment variables:** tambahkan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY` di Cloudflare Dashboard.
