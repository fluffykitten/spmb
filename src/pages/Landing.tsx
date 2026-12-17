import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { supabase } from '../lib/supabase';
import { HeroSlideshow } from '../components/HeroSlideshow';
import {
  School,
  LogIn,
  UserPlus,
  FileEdit,
  Calendar,
  CheckCircle,
  ArrowRight,
  MapPin,
  Phone,
  Mail,
  Globe,
  Users,
  GraduationCap,
  Award,
  Facebook,
  Instagram,
  Twitter
} from 'lucide-react';

interface Slide {
  id: string;
  title: string | null;
  description: string | null;
  image_url: string;
  order_index: number;
}

interface SchoolConfig {
  school_name: string;
  academic_year: string;
  school_logo: string;
  school_motto: string;
  school_description: string;
  school_address: string;
  school_phone: string;
  school_email: string;
  school_website: string;
  social_facebook: string;
  social_instagram: string;
  social_twitter: string;
  show_statistics: boolean;
  stat_students: string;
  stat_teachers: string;
  stat_graduation: string;
  registration_open?: boolean | string;
}

export const Landing: React.FC = () => {
  const { user, profile } = useAuth();
  const { isMinimalist, isHeritage } = useTheme();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isAdminPreview = profile?.role === 'admin' && searchParams.get('preview') === '1';
  const [slides, setSlides] = useState<Slide[]>([]);
  const [config, setConfig] = useState<SchoolConfig>({
    school_name: 'SMA Negeri 1 Jakarta',
    academic_year: '2027/2028',
    school_logo: '',
    school_motto: '',
    school_description: '',
    school_address: '',
    school_phone: '',
    school_email: '',
    school_website: '',
    social_facebook: '',
    social_instagram: '',
    social_twitter: '',
    show_statistics: true,
    stat_students: '1000+',
    stat_teachers: '50+',
    stat_graduation: '95%'
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user && profile) {
      if (profile.role === 'admin') {
        if (!isAdminPreview) {
          navigate('/admin/dashboard');
        }
      } else {
        navigate('/student/dashboard');
      }
    }
  }, [user, profile, navigate, isAdminPreview]);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);

      const [slidesResult, configResult] = await Promise.all<any>([
        supabase
          .from('slideshow_images')
          .select('*')
          .eq('is_active', true)
          .order('order_index', { ascending: true }),
        supabase
          .from('app_config')
          .select('*')
          .in('key', [
            'school_name',
            'academic_year',
            'school_logo',
            'school_motto',
            'school_description',
            'school_address',
            'school_phone',
            'school_email',
            'school_website',
            'social_facebook',
            'social_instagram',
            'social_twitter',
            'show_statistics',
            'stat_students',
            'stat_teachers',
            'stat_graduation',
            'registration_open'
          ])
      ]);

      if (slidesResult.data) {
        setSlides(slidesResult.data);
      }

      if (configResult.data) {
        const configMap: any = {};
        configResult.data.forEach((item: any) => {
          configMap[item.key] = item.value;
        });
        setConfig((prev) => ({ ...prev, ...configMap }));
      }
    } catch (error) {
      console.error('Error fetching landing page data:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    if (isMinimalist || isHeritage) {
      return (
        <div className={`min-h-screen flex items-center justify-center ${isHeritage ? 'bg-[#FAF8F5]' : 'bg-white'}`}>
          <div className="text-center space-y-2">
            <div className="h-5 w-5 border-2 border-[#1C1917] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm text-[#666666]">Memuat...</p>
          </div>
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-600 to-blue-800 flex items-center justify-center">
        <div className="text-white text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-white mx-auto mb-4"></div>
          <p className="text-xl">Memuat...</p>
        </div>
      </div>
    );
  }

  if (isHeritage) {
    const isRegOpen = config.registration_open !== false && config.registration_open !== 'false';
    const featuredSlide = slides.length > 0 ? slides[0] : null;
    const prospectusSteps = [
      {
        num: '01',
        title: 'Registrasi Akun Resmi',
        desc: 'Daftarkan email aktif dan nomor WhatsApp orang tua/wali untuk mengakses portal penerimaan.',
      },
      {
        num: '02',
        title: 'Pengisian Berkas Calon Siswa',
        desc: 'Lengkapi formulir biodata dan unggah dokumen persyaratan secara bertahap dengan auto-simpan.',
      },
      {
        num: '03',
        title: 'Verifikasi, Wawancara & Seleksi',
        desc: 'Panitia memeriksa berkas sebelum menjadwalkan sesi wawancara dan ujian masuk sekolah.',
      },
      {
        num: '04',
        title: 'Penetapan & Surat Penerimaan',
        desc: 'Pantau hasil kelulusan resmi dan cetak surat penerimaan langsung melalui portal siswa.',
      },
    ];

    return (
      <div className="min-h-screen bg-[#FAF8F5] text-[#1C1917] flex flex-col">
        {/* Formal Masthead */}
        <header className="bg-white border-b border-[#E7E2D8]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <Link to="/" className="flex items-center gap-3 min-w-0">
              {config.school_logo ? (
                <img
                  src={config.school_logo}
                  alt={config.school_name}
                  className="h-9 w-9 object-contain flex-shrink-0"
                />
              ) : (
                <div
                  className="h-8 w-8 rounded border border-[#E7E2D8] bg-[#FAF8F5] flex items-center justify-center flex-shrink-0"
                  style={{ color: '#B08D57' }}
                >
                  <School className="h-4 w-4" />
                </div>
              )}
              <div className="min-w-0">
                <span className="font-serif-editorial font-semibold text-base sm:text-lg tracking-tight block truncate">
                  {config.school_name}
                </span>
              </div>
            </Link>

            <div className="flex items-center gap-2.5 flex-shrink-0">
              <Link
                to="/login"
                className="px-4 py-2 text-sm font-medium text-[#1C1917] border border-[#E7E2D8] bg-white rounded-md hover:bg-[#F5F1E8] transition-colors"
              >
                Masuk
              </Link>
              <Link
                to="/register"
                className="px-4 py-2 text-sm font-medium rounded-md transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: 'var(--theme-accent)',
                  color: 'var(--theme-accent-fg)',
                }}
              >
                Daftar
              </Link>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-14">
          {/* Editorial Intro + Framed Campus Photo */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className={`${featuredSlide ? 'lg:col-span-7' : 'lg:col-span-9'} space-y-5`}>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#E7E2D8] bg-white text-xs font-medium text-[#1C1917]">
                <span
                  className={`h-2 w-2 rounded-full ${isRegOpen ? 'bg-emerald-600' : 'bg-amber-500'}`}
                />
                <span className="tabular-nums">
                  {isRegOpen ? 'Pendaftaran Dibuka' : 'Pendaftaran Ditutup'} · Tahun Pelajaran{' '}
                  {config.academic_year}
                </span>
              </div>

              <div className="space-y-3">
                <h1 className="font-serif-editorial text-3xl sm:text-4xl lg:text-[42px] font-semibold leading-tight text-[#1C1917]">
                  Penerimaan Peserta Didik Baru {config.school_name}
                </h1>
                <div className="h-[1.5px] w-16" style={{ backgroundColor: '#B08D57' }} />
                <p className="text-base text-[#57534E] leading-relaxed pt-1">
                  {config.school_description ||
                    config.school_motto ||
                    `Informasi resmi pendaftaran murid baru ${config.school_name} tahun pelajaran ${config.academic_year}.`}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center px-6 py-3 rounded-md text-sm font-semibold transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--theme-accent)',
                    color: 'var(--theme-accent-fg)',
                  }}
                >
                  Daftar Calon Siswa Baru
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center px-6 py-3 rounded-md text-sm font-medium border border-[#E7E2D8] bg-white text-[#1C1917] hover:bg-[#F5F1E8] transition-colors"
                >
                  Masuk ke Portal Pendaftar
                </Link>
              </div>
            </div>

            {featuredSlide && (
              <div className="lg:col-span-5">
                <div className="bg-white border border-[#E7E2D8] p-2.5 rounded-lg">
                  <div className="aspect-[4/3] overflow-hidden rounded bg-[#F5F1E8]">
                    <img
                      src={featuredSlide.image_url}
                      alt={featuredSlide.title || config.school_name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  {(featuredSlide.title || featuredSlide.description) && (
                    <div className="pt-2.5 px-1 flex items-center justify-between gap-2 text-xs text-[#57534E]">
                      <span className="font-medium text-[#1C1917] truncate">
                        {featuredSlide.title || config.school_name}
                      </span>
                      <span className="h-1.5 w-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: '#B08D57' }} />
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Optional School Statistics */}
          {config.show_statistics && (
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-[#E7E2D8] rounded-lg p-5 space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: '#B08D57' }}>
                  Peserta Didik Aktif
                </span>
                <p className="font-serif-editorial text-3xl font-semibold text-[#1C1917] tabular-nums">
                  {config.stat_students}
                </p>
              </div>
              <div className="bg-white border border-[#E7E2D8] rounded-lg p-5 space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: '#B08D57' }}>
                  Tenaga Pendidik
                </span>
                <p className="font-serif-editorial text-3xl font-semibold text-[#1C1917] tabular-nums">
                  {config.stat_teachers}
                </p>
              </div>
              <div className="bg-white border border-[#E7E2D8] rounded-lg p-5 space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: '#B08D57' }}>
                  Tingkat Kelulusan
                </span>
                <p className="font-serif-editorial text-3xl font-semibold text-[#1C1917] tabular-nums">
                  {config.stat_graduation}
                </p>
              </div>
            </section>
          )}

          {/* Prospectus Steps */}
          <section className="pt-8 border-t border-[#E7E2D8] space-y-5">
            <div className="flex items-baseline justify-between">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: '#B08D57' }}>
                  Prospektus Penerimaan
                </span>
                <h2 className="font-serif-editorial text-2xl font-semibold text-[#1C1917] mt-0.5">
                  Tahapan Seleksi Resmi
                </h2>
              </div>
              <span className="text-xs text-[#57534E] tabular-nums">04 Tahap</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {prospectusSteps.map((step) => (
                <div
                  key={step.num}
                  className="p-5 rounded-lg border border-[#E7E2D8] bg-white space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold tabular-nums" style={{ color: '#B08D57' }}>
                      TAHAP {step.num}
                    </span>
                    <span className="h-[1px] w-8 bg-[#E7E2D8]" />
                  </div>
                  <h3 className="font-serif-editorial text-lg font-semibold text-[#1C1917]">
                    {step.title}
                  </h3>
                  <p className="text-sm text-[#57534E] leading-relaxed">{step.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {(config.school_address || config.school_phone || config.school_email) && (
            <section className="pt-8 border-t border-[#E7E2D8]">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] mb-4">
                Sekretariat Penerimaan
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm bg-white border border-[#E7E2D8] rounded-lg p-5">
                {config.school_address && (
                  <div>
                    <p className="text-xs text-[#57534E] mb-1">Alamat Sekolah</p>
                    <p className="text-[#1C1917]">{config.school_address}</p>
                  </div>
                )}
                {config.school_phone && (
                  <div>
                    <p className="text-xs text-[#57534E] mb-1">Telepon / WhatsApp</p>
                    <p className="text-[#1C1917] tabular-nums">{config.school_phone}</p>
                  </div>
                )}
                {config.school_email && (
                  <div>
                    <p className="text-xs text-[#57534E] mb-1">Email Resmi</p>
                    <p className="text-[#1C1917]">{config.school_email}</p>
                  </div>
                )}
              </div>
            </section>
          )}
        </main>

        <footer className="bg-white border-t border-[#E7E2D8] py-6">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#57534E]">
            <span className="font-medium text-[#1C1917]">{config.school_name}</span>
            <span className="tabular-nums">Portal Resmi SPMB · {config.academic_year}</span>
          </div>
        </footer>
      </div>
    );
  }

  if (isMinimalist) {
    const waDigits = config.school_phone.replace(/\D/g, '');
    const waHref = waDigits
      ? `https://wa.me/${waDigits.startsWith('0') ? `62${waDigits.slice(1)}` : waDigits}`
      : null;
    const rawIg = config.social_instagram.trim();
    const igHref = rawIg
      ? rawIg.startsWith('http://') || rawIg.startsWith('https://')
        ? rawIg
        : `https://instagram.com/${rawIg.replace(/^@/, '')}`
      : null;
    const igLabel = rawIg
      ? rawIg.startsWith('http')
        ? rawIg.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '@').replace(/\/$/, '')
        : rawIg.startsWith('@')
          ? rawIg
          : `@${rawIg}`
      : '-';
    const steps = [
      {
        num: '01',
        title: 'Buat Akun',
        desc: 'Daftarkan email aktif dan nomor WhatsApp orang tua/siswa untuk menerima pembaruan status.',
        icon: UserPlus,
      },
      {
        num: '02',
        title: 'Isi Formulir & Unggah Dokumen',
        desc: 'Lengkapi data calon siswa secara bertahap dengan penyimpanan draft otomatis.',
        icon: FileEdit,
      },
      {
        num: '03',
        title: 'Verifikasi & Interview',
        desc: 'Panitia memverifikasi berkas dan Anda dapat memilih jadwal wawancara atau ujian masuk.',
        icon: Calendar,
      },
      {
        num: '04',
        title: 'Pengumuman Hasil',
        desc: 'Pantau status kelulusan dan unduh surat resmi langsung dari portal siswa.',
        icon: CheckCircle,
      },
    ];

    return (
      <div className="min-h-screen bg-[#F7F8FA] text-slate-900 flex flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <Link to="/" className="flex items-center gap-3 min-w-0">
              {config.school_logo ? (
                <img
                  src={config.school_logo}
                  alt={config.school_name}
                  className="h-8 w-8 object-contain flex-shrink-0"
                />
              ) : (
                <div
                  className="h-8 w-8 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{
                    backgroundColor: 'var(--theme-accent-soft)',
                    color: 'var(--theme-accent)',
                  }}
                >
                  <School className="h-4 w-4" />
                </div>
              )}
              <div className="min-w-0">
                <span className="block font-bold text-sm sm:text-base tracking-tight text-slate-900 truncate">
                  {config.school_name}
                </span>
                <span className="hidden sm:block text-[11px] text-slate-500 tabular-nums">
                  SPMB Online · {config.academic_year}
                </span>
              </div>
            </Link>

            <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 hover:text-slate-900 transition-colors"
              >
                <LogIn className="h-4 w-4" />
                Masuk
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-xl shadow-sm transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: 'var(--theme-accent)',
                  color: 'var(--theme-accent-fg)',
                }}
              >
                <UserPlus className="h-4 w-4" />
                Daftar
              </Link>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-16 space-y-16">
          {/* Modern Clean 2-Column Hero */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="space-y-4">
                <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.15]">
                  Portal Pendaftaran
                  <br />
                  Murid Baru
                </h1>
                <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
                  {config.school_description ||
                    config.school_motto ||
                    `Portal resmi pendaftaran calon peserta didik baru ${config.school_name}.`}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold shadow-sm transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--theme-accent)',
                    color: 'var(--theme-accent-fg)',
                  }}
                >
                  Daftar Calon Siswa Baru
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 shadow-sm transition-colors"
                >
                  Sudah Punya Akun? Masuk
                </Link>
              </div>
            </div>

            {/* Kontak & Informasi Card */}
            <div className="lg:col-span-5">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Kontak & Informasi
                  </p>
                  <h2 className="text-lg font-bold text-slate-900 mt-1">{config.school_name}</h2>
                </div>

                <div className="space-y-3 pt-1 border-t border-slate-200/80">
                  <div className="flex items-start gap-3 pt-2">
                    <div
                      className="h-9 w-9 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{
                        backgroundColor: 'var(--theme-accent-soft)',
                        color: 'var(--theme-accent)',
                      }}
                    >
                      <Phone className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-500">WhatsApp</p>
                      {waHref ? (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sm font-semibold text-slate-900 hover:underline tabular-nums break-words"
                        >
                          {config.school_phone}
                        </a>
                      ) : (
                        <p className="text-sm font-medium text-slate-400">-</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div
                      className="h-9 w-9 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{
                        backgroundColor: 'var(--theme-accent-soft)',
                        color: 'var(--theme-accent)',
                      }}
                    >
                      <Mail className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-500">Email</p>
                      {config.school_email ? (
                        <a
                          href={`mailto:${config.school_email}`}
                          className="text-sm font-semibold text-slate-900 hover:underline break-all"
                        >
                          {config.school_email}
                        </a>
                      ) : (
                        <p className="text-sm font-medium text-slate-400">-</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div
                      className="h-9 w-9 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{
                        backgroundColor: 'var(--theme-accent-soft)',
                        color: 'var(--theme-accent)',
                      }}
                    >
                      <Instagram className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-500">Instagram</p>
                      {igHref ? (
                        <a
                          href={igHref}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sm font-semibold text-slate-900 hover:underline break-words"
                        >
                          {igLabel}
                        </a>
                      ) : (
                        <p className="text-sm font-medium text-slate-400">-</p>
                      )}
                    </div>
                  </div>

                  {config.school_address && (
                    <div className="flex items-start gap-3">
                      <div
                        className="h-9 w-9 rounded-xl flex items-center justify-center flex-shrink-0"
                        style={{
                          backgroundColor: 'var(--theme-accent-soft)',
                          color: 'var(--theme-accent)',
                        }}
                      >
                        <MapPin className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-500">Alamat Sekretariat</p>
                        <p className="text-sm font-medium text-slate-900 leading-relaxed">
                          {config.school_address}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* 4-Step Flow */}
          <section className="space-y-6">
            <div>
              <p
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: 'var(--theme-accent)' }}
              >
                Panduan Singkat
              </p>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 mt-1">
                Alur Pendaftaran Online
              </h2>
            </div>

            <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div
                aria-hidden="true"
                className="hidden lg:block absolute top-11 left-12 right-12 h-[2px] bg-slate-200 z-0"
              />
              {steps.map((step) => {
                const StepIcon = step.icon;
                return (
                  <div
                    key={step.num}
                    className="relative z-10 p-5 rounded-2xl border border-slate-200 bg-white shadow-sm space-y-3 hover:border-slate-300 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div
                        className="h-10 w-10 rounded-xl flex items-center justify-center"
                        style={{
                          backgroundColor: 'var(--theme-accent-soft)',
                          color: 'var(--theme-accent)',
                        }}
                      >
                        <StepIcon className="h-5 w-5" />
                      </div>
                      <span className="text-xs font-bold text-slate-400 tabular-nums">
                        Tahap {step.num}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{step.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{step.desc}</p>
                  </div>
                );
              })}
            </div>
          </section>
        </main>

        <footer className="border-t border-slate-200 bg-white py-6">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <span className="font-medium text-slate-700">{config.school_name}</span>
            <span className="tabular-nums">SPMB · {config.academic_year}</span>
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <HeroSlideshow slides={slides}>
        <div className="container mx-auto px-4">
          <div className="max-w-4xl mx-auto text-center">
            <div className="bg-white/95 backdrop-blur-sm rounded-3xl shadow-2xl p-8 md:p-12">
              {config.school_logo ? (
                <img
                  src={config.school_logo}
                  alt="Logo Sekolah"
                  className="h-24 md:h-32 mx-auto mb-6 object-contain"
                />
              ) : (
                <div className="h-24 md:h-32 w-24 md:w-32 mx-auto mb-6 bg-blue-600 rounded-2xl flex items-center justify-center">
                  <School className="h-16 md:h-20 w-16 md:w-20 text-white" />
                </div>
              )}

              <h1 className="text-3xl md:text-5xl font-bold text-slate-800 mb-3">
                SPMB {config.school_name}
              </h1>
              <p className="text-xl md:text-2xl text-slate-600 mb-8">
                Tahun Pelajaran {config.academic_year}
              </p>

              {config.school_motto && (
                <p className="text-lg text-slate-700 italic mb-8 max-w-2xl mx-auto">
                  "{config.school_motto}"
                </p>
              )}

              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-8 py-4 rounded-xl transition-colors shadow-lg hover:shadow-xl"
                >
                  <LogIn className="h-5 w-5" />
                  Login
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-blue-600 font-semibold px-8 py-4 rounded-xl transition-colors shadow-lg hover:shadow-xl border-2 border-blue-600"
                >
                  <UserPlus className="h-5 w-5" />
                  Daftar Sekarang
                </Link>
              </div>
            </div>
          </div>
        </div>
      </HeroSlideshow>

      {config.school_description && (
        <section className="py-16 md:py-24 bg-white">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto text-center">
              <div className="flex justify-center mb-6">
                {config.school_logo ? (
                  <img
                    src={config.school_logo}
                    alt="Logo"
                    className="h-20 object-contain"
                  />
                ) : (
                  <School className="h-20 w-20 text-blue-600" />
                )}
              </div>
              <h2 className="text-3xl md:text-4xl font-bold text-slate-800 mb-4">
                {config.school_name}
              </h2>
              {config.school_motto && (
                <p className="text-xl text-blue-600 font-medium mb-6">
                  {config.school_motto}
                </p>
              )}
              <p className="text-lg text-slate-600 leading-relaxed">
                {config.school_description}
              </p>
            </div>
          </div>
        </section>
      )}

      {config.show_statistics && (
        <section className="py-16 bg-gradient-to-br from-blue-600 to-blue-800 text-white">
          <div className="container mx-auto px-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-4xl mx-auto">
              <div className="text-center">
                <div className="flex justify-center mb-4">
                  <Users className="h-12 w-12" />
                </div>
                <div className="text-4xl font-bold mb-2">{config.stat_students}</div>
                <div className="text-blue-100">Siswa Terdaftar</div>
              </div>
              <div className="text-center">
                <div className="flex justify-center mb-4">
                  <GraduationCap className="h-12 w-12" />
                </div>
                <div className="text-4xl font-bold mb-2">{config.stat_teachers}</div>
                <div className="text-blue-100">Guru Berpengalaman</div>
              </div>
              <div className="text-center">
                <div className="flex justify-center mb-4">
                  <Award className="h-12 w-12" />
                </div>
                <div className="text-4xl font-bold mb-2">{config.stat_graduation}</div>
                <div className="text-blue-100">Tingkat Kelulusan</div>
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="py-16 md:py-24 bg-slate-50">
        <div className="container mx-auto px-4">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-3xl md:text-4xl font-bold text-slate-800 text-center mb-12">
              Cara Pendaftaran Online
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {[
                {
                  number: '1',
                  title: 'Daftar Akun',
                  description: 'Buat akun dengan menggunakan email aktif Anda'
                },
                {
                  number: '2',
                  title: 'Isi Formulir',
                  description: 'Lengkapi data pendaftaran dengan informasi yang benar'
                },
                {
                  number: '3',
                  title: 'Upload Dokumen',
                  description: 'Unggah berkas persyaratan yang dibutuhkan'
                },
                {
                  number: '4',
                  title: 'Tunggu Verifikasi',
                  description: 'Admin akan memverifikasi dan memberikan keputusan'
                }
              ].map((step) => (
                <div key={step.number} className="flex gap-4 bg-white p-6 rounded-xl shadow-md">
                  <div className="flex-shrink-0">
                    <div className="w-12 h-12 bg-blue-600 text-white rounded-full flex items-center justify-center text-xl font-bold">
                      {step.number}
                    </div>
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-slate-800 mb-2">{step.title}</h3>
                    <p className="text-slate-600">{step.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <footer className="bg-slate-900 text-white py-12">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-8">
            <div>
              <div className="flex items-center gap-3 mb-4">
                {config.school_logo ? (
                  <img src={config.school_logo} alt="Logo" className="h-12 object-contain" />
                ) : (
                  <School className="h-12 w-12" />
                )}
                <div>
                  <div className="font-bold text-lg">{config.school_name}</div>
                  <div className="text-sm text-slate-400">SPMB {config.academic_year}</div>
                </div>
              </div>
              {config.school_motto && (
                <p className="text-slate-400 text-sm">{config.school_motto}</p>
              )}
            </div>

            <div>
              <h3 className="font-bold text-lg mb-4">Kontak</h3>
              <div className="space-y-3 text-sm">
                {config.school_address && (
                  <div className="flex items-start gap-2">
                    <MapPin className="h-4 w-4 mt-1 flex-shrink-0" />
                    <span className="text-slate-400">{config.school_address}</span>
                  </div>
                )}
                {config.school_phone && (
                  <div className="flex items-center gap-2">
                    <Phone className="h-4 w-4 flex-shrink-0" />
                    <span className="text-slate-400">{config.school_phone}</span>
                  </div>
                )}
                {config.school_email && (
                  <div className="flex items-center gap-2">
                    <Mail className="h-4 w-4 flex-shrink-0" />
                    <span className="text-slate-400">{config.school_email}</span>
                  </div>
                )}
                {config.school_website && (
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 flex-shrink-0" />
                    <a
                      href={config.school_website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-slate-400 hover:text-white transition-colors"
                    >
                      {config.school_website}
                    </a>
                  </div>
                )}
              </div>
            </div>

            <div>
              <h3 className="font-bold text-lg mb-4">Tautan</h3>
              <div className="space-y-2 text-sm mb-6">
                <Link to="/login" className="block text-slate-400 hover:text-white transition-colors">
                  Login
                </Link>
                <Link to="/register" className="block text-slate-400 hover:text-white transition-colors">
                  Daftar
                </Link>
              </div>

              {(config.social_facebook || config.social_instagram || config.social_twitter) && (
                <>
                  <h3 className="font-bold text-lg mb-4">Media Sosial</h3>
                  <div className="flex gap-4">
                    {config.social_facebook && (
                      <a
                        href={config.social_facebook}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-slate-400 hover:text-white transition-colors"
                      >
                        <Facebook className="h-6 w-6" />
                      </a>
                    )}
                    {config.social_instagram && (
                      <a
                        href={config.social_instagram}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-slate-400 hover:text-white transition-colors"
                      >
                        <Instagram className="h-6 w-6" />
                      </a>
                    )}
                    {config.social_twitter && (
                      <a
                        href={config.social_twitter}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-slate-400 hover:text-white transition-colors"
                      >
                        <Twitter className="h-6 w-6" />
                      </a>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="border-t border-slate-800 pt-8 text-center text-sm text-slate-400">
            <p>© {new Date().getFullYear()} {config.school_name}. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
};
