import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { Settings, School, Mail, Palette, Image, Users, AlertCircle, Calendar, Copy, Link2, RefreshCw, ExternalLink } from 'lucide-react';

import { ThemeSettings } from '../../components/admin/ThemeSettings';
import {
  buildInterviewerPortalUrl,
  buildInterviewerWhatsAppUrl,
  regenerateInterviewerToken,
} from '../../lib/interviewerPortal';

type TabType = 'system' | 'identity' | 'slideshow' | 'theme' | 'status' | 'email' | 'interviewers';

export const Configuration: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabType>('system');

  const tabs = [
    { id: 'system' as TabType, label: 'Pengaturan Sistem', icon: Settings },
    { id: 'identity' as TabType, label: 'Identitas Sekolah', icon: School },
    { id: 'slideshow' as TabType, label: 'Slideshow', icon: Image },
    { id: 'theme' as TabType, label: 'Tampilan & Tema', icon: Palette },
    { id: 'interviewers' as TabType, label: 'Interviewers', icon: Users },
    { id: 'status' as TabType, label: 'Status Management', icon: Calendar },
    { id: 'email' as TabType, label: 'Email Templates', icon: Mail }
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Konfigurasi</h2>
        <p className="text-slate-600 mt-1">Kelola pengaturan sistem dan customization</p>
      </div>

      <div className="border-b border-slate-200">
        <div className="flex gap-2 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-3 border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-600 hover:text-slate-800'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        {activeTab === 'system' && <SystemSettings onOpenIdentity={() => setActiveTab('identity')} />}
        {activeTab === 'identity' && <SchoolIdentity />}
        {activeTab === 'slideshow' && <SlideshowManager />}
        {activeTab === 'theme' && <ThemeSettings />}
        {activeTab === 'interviewers' && <InterviewersManager />}
        {activeTab === 'status' && <StatusManagement />}
        {activeTab === 'email' && <EmailTemplates />}
      </div>
    </div>
  );
};

interface SystemSettingsProps {
  onOpenIdentity: () => void;
}

const SystemSettings: React.FC<SystemSettingsProps> = ({ onOpenIdentity }) => {
  const [settings, setSettings] = useState({
    login_announcement: '',
    registration_open: true,
    registration_start: '',
    registration_end: '',
    max_quota: 100,
    registration_message: '',
    interview_location: 'Ruang Wawancara Sekolah',
    interview_start_hour: '08:00',
    interview_end_hour: '15:00',
    interview_min_days_notice: 1
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const keys = Object.keys(settings);
      const { data, error } = await supabase
        .from('app_config')
        .select('key, value')
        .in('key', keys);

      if (error) throw error;

      const settingsMap: Record<string, any> = {};
      (data || []).forEach((item) => {
        if (item.value !== null && item.value !== undefined) {
          settingsMap[item.key] = item.value;
        }
      });

      setSettings((prev) => ({ ...prev, ...settingsMap }));
    } catch (error) {
      console.error('Error fetching settings:', error);
      setErrorMsg('Gagal memuat pengaturan sistem: ' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setErrorMsg(null);

      const nowIso = new Date().toISOString();
      const updates = Object.entries(settings).map(([key, value]) => ({
        key,
        value,
        updated_at: nowIso
      }));

      const { error } = await supabase
        .from('app_config')
        .upsert(updates, { onConflict: 'key' });

      if (error) throw error;

      alert('Pengaturan sistem berhasil disimpan!');
    } catch (error) {
      console.error('Error saving settings:', error);
      const message = 'Gagal menyimpan pengaturan: ' + (error as Error).message;
      setErrorMsg(message);
      alert(message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="text-slate-600">Memuat pengaturan...</div>;
  }

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-800">{errorMsg}</p>
        </div>
      )}

      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-center justify-between gap-4">
        <p className="text-sm text-blue-900">
          Nama sekolah, logo, kontak, dan tampilan halaman depan dikelola di tab{' '}
          <button
            type="button"
            onClick={onOpenIdentity}
            className="font-semibold underline hover:text-blue-700"
          >
            Identitas Sekolah
          </button>
          .
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <h3 className="text-lg font-semibold text-slate-800 mb-4">Pengumuman Halaman Login</h3>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            Pengumuman Login
          </label>
          <textarea
            value={settings.login_announcement}
            onChange={(e) => setSettings({ ...settings, login_announcement: e.target.value })}
            rows={4}
            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            placeholder="Pengumuman yang akan ditampilkan di halaman login..."
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <h3 className="text-lg font-semibold text-slate-800 mb-4">Pengaturan Pendaftaran</h3>
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="registration_open"
              checked={settings.registration_open}
              onChange={(e) => setSettings({ ...settings, registration_open: e.target.checked })}
              className="h-5 w-5 text-blue-600 border-slate-300 rounded focus:ring-2 focus:ring-blue-500"
            />
            <label htmlFor="registration_open" className="text-sm font-medium text-slate-700">
              Buka Pendaftaran Akun Baru
            </label>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Pesan Saat Pendaftaran Ditutup (Opsional)
            </label>
            <input
              type="text"
              value={settings.registration_message}
              onChange={(e) => setSettings({ ...settings, registration_message: e.target.value })}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="Pendaftaran SPMB saat ini sedang ditutup."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Tanggal Mulai
              </label>
              <input
                type="date"
                value={settings.registration_start}
                onChange={(e) => setSettings({ ...settings, registration_start: e.target.value })}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Tanggal Berakhir
              </label>
              <input
                type="date"
                value={settings.registration_end}
                onChange={(e) => setSettings({ ...settings, registration_end: e.target.value })}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Kuota Maksimal
            </label>
            <input
              type="number"
              min={0}
              value={settings.max_quota}
              onChange={(e) => {
                const parsed = parseInt(e.target.value, 10);
                setSettings({ ...settings, max_quota: Number.isNaN(parsed) ? 0 : Math.max(0, parsed) });
              }}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="100"
            />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="flex items-center gap-2 mb-4">
          <Calendar className="h-5 w-5 text-slate-700" />
          <h3 className="text-lg font-semibold text-slate-800">Pengaturan Jadwal Wawancara</h3>
        </div>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Lokasi Wawancara Default
            </label>
            <input
              type="text"
              value={settings.interview_location}
              onChange={(e) => setSettings({ ...settings, interview_location: e.target.value })}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="Ruang Wawancara Sekolah"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Jam Mulai (WIB)
              </label>
              <input
                type="time"
                value={settings.interview_start_hour}
                onChange={(e) => setSettings({ ...settings, interview_start_hour: e.target.value })}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Jam Selesai (WIB)
              </label>
              <input
                type="time"
                value={settings.interview_end_hour}
                onChange={(e) => setSettings({ ...settings, interview_end_hour: e.target.value })}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Minimal Pemberitahuan (Hari)
              </label>
              <input
                type="number"
                min={0}
                value={settings.interview_min_days_notice}
                onChange={(e) => {
                  const parsed = parseInt(e.target.value, 10);
                  setSettings({
                    ...settings,
                    interview_min_days_notice: Number.isNaN(parsed) ? 0 : Math.max(0, parsed)
                  });
                }}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                placeholder="1"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
        </button>
      </div>
    </div>
  );
};

const StatusManagement: React.FC = () => {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6">
      <div className="space-y-6">
        <div>
          <h3 className="text-lg font-semibold text-slate-800 mb-4">Status Aplikasi</h3>
          <p className="text-sm text-slate-600 mb-4">
            Kelola status yang tersedia untuk aplikasi pendaftaran siswa.
          </p>
        </div>

        <div className="space-y-3">
          {[
            { key: 'draft', label: 'Draft', color: 'bg-slate-100 text-slate-700', description: 'Aplikasi masih dalam draft' },
            { key: 'submitted', label: 'Submitted', color: 'bg-blue-100 text-blue-700', description: 'Aplikasi telah disubmit' },
            { key: 'review', label: 'Review', color: 'bg-amber-100 text-amber-700', description: 'Sedang dalam proses review' },
            { key: 'approved', label: 'Approved', color: 'bg-emerald-100 text-emerald-700', description: 'Aplikasi diterima' },
            { key: 'rejected', label: 'Rejected', color: 'bg-red-100 text-red-700', description: 'Aplikasi ditolak' }
          ].map((status) => (
            <div key={status.key} className="flex items-center justify-between p-4 border border-slate-200 rounded-lg">
              <div className="flex items-center gap-4">
                <span className={`px-3 py-1.5 rounded-full font-medium ${status.color}`}>
                  {status.label}
                </span>
                <div>
                  <div className="text-sm font-medium text-slate-800">{status.description}</div>
                  <div className="text-xs text-slate-500">Key: {status.key}</div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <p className="text-sm text-amber-900">
            <strong>Note:</strong> Customizable status management akan tersedia di versi mendatang. Status default sudah mencakup workflow SPMB yang umum digunakan.
          </p>
        </div>
      </div>
    </div>
  );
};

interface EmailTemplateRecord {
  id: string;
  template_key: string;
  name: string;
  subject: string;
  html_body: string;
  text_body: string;
  is_active: boolean;
}

const EmailTemplates: React.FC = () => {
  const [templates, setTemplates] = useState<EmailTemplateRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formState, setFormState] = useState({
    name: '',
    subject: '',
    html_body: '',
    text_body: '',
    is_active: true
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchTemplates();
  }, []);

  const selectTemplate = (tpl: EmailTemplateRecord) => {
    setSelectedId(tpl.id);
    setFormState({
      name: tpl.name,
      subject: tpl.subject,
      html_body: tpl.html_body,
      text_body: tpl.text_body,
      is_active: tpl.is_active
    });
  };

  const fetchTemplates = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const { data, error } = await supabase
        .from('email_templates')
        .select('id, template_key, name, subject, html_body, text_body, is_active')
        .order('created_at', { ascending: true });

      if (error) throw error;
      const list = (data || []) as EmailTemplateRecord[];
      setTemplates(list);
      if (list.length > 0) {
        const current = list.find((t) => t.id === selectedId) || list[0];
        selectTemplate(current);
      }
    } catch (error) {
      console.error('Error fetching email templates:', error);
      setErrorMsg('Gagal memuat template email: ' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;

    try {
      setSaving(true);
      setErrorMsg(null);
      const { error } = await supabase
        .from('email_templates')
        .update({
          name: formState.name,
          subject: formState.subject,
          html_body: formState.html_body,
          text_body: formState.text_body,
          is_active: formState.is_active,
          updated_at: new Date().toISOString()
        })
        .eq('id', selectedId);

      if (error) throw error;
      await fetchTemplates();
      alert('Template email berhasil disimpan!');
    } catch (error) {
      console.error('Error saving email template:', error);
      const message = 'Gagal menyimpan template email: ' + (error as Error).message;
      setErrorMsg(message);
      alert(message);
    } finally {
      setSaving(false);
    }
  };

  const selectedTemplate = templates.find((t) => t.id === selectedId) || null;

  if (loading) {
    return <div className="text-slate-600">Memuat template email...</div>;
  }

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-800">{errorMsg}</p>
        </div>
      )}

      {templates.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <Mail className="h-12 w-12 text-slate-400 mx-auto mb-3" />
          <p className="text-slate-600">Belum ada template email di database.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2 h-fit">
            <h3 className="text-sm font-semibold text-slate-700 px-2 pb-2 border-b border-slate-100">
              Daftar Template Email
            </h3>
            {templates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => selectTemplate(tpl)}
                className={`w-full text-left p-3 rounded-lg border transition-colors ${
                  selectedId === tpl.id
                    ? 'bg-blue-50 border-blue-200 text-blue-900'
                    : 'bg-white border-transparent hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-sm">{tpl.name}</span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${
                      tpl.is_active
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {tpl.is_active ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-1 font-mono">{tpl.template_key}</div>
              </button>
            ))}
          </div>

          {selectedTemplate && (
            <form
              onSubmit={handleSave}
              className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-lg font-semibold text-slate-800">{selectedTemplate.name}</h3>
                  <p className="text-xs text-slate-500 font-mono">Key: {selectedTemplate.template_key}</p>
                </div>
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={formState.is_active}
                    onChange={(e) => setFormState({ ...formState, is_active: e.target.checked })}
                    className="h-4 w-4 text-blue-600 border-slate-300 rounded"
                  />
                  Aktif
                </label>
              </div>

              {selectedTemplate.template_key === 'interview_assigned' && (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-900">
                  <strong>Variabel tersedia:</strong>{' '}
                  <code>{'{{interviewer_name}}'}</code>, <code>{'{{student_name}}'}</code>,{' '}
                  <code>{'{{registration_number}}'}</code>, <code>{'{{interview_date}}'}</code>,{' '}
                  <code>{'{{interview_time}}'}</code>, <code>{'{{interview_type}}'}</code>,{' '}
                  <code>{'{{meeting_link}}'}</code>, <code>{'{{admin_notes}}'}</code>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Nama Template *
                </label>
                <input
                  type="text"
                  required
                  value={formState.name}
                  onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Subjek Email *
                </label>
                <input
                  type="text"
                  required
                  value={formState.subject}
                  onChange={(e) => setFormState({ ...formState, subject: e.target.value })}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  HTML Body *
                </label>
                <textarea
                  required
                  rows={6}
                  value={formState.html_body}
                  onChange={(e) => setFormState({ ...formState, html_body: e.target.value })}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none font-mono text-xs"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Plain Text Body *
                </label>
                <textarea
                  required
                  rows={5}
                  value={formState.text_body}
                  onChange={(e) => setFormState({ ...formState, text_body: e.target.value })}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none font-mono text-xs"
                />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Template'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
};

const SchoolIdentity: React.FC = () => {
  const [identity, setIdentity] = useState({
    school_name: '',
    academic_year: '',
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
    stat_students: '',
    stat_teachers: '',
    stat_graduation: '',
    show_statistics: true
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeAcademicYearName, setActiveAcademicYearName] = useState<string | null>(null);

  useEffect(() => {
    fetchIdentity();
  }, []);

  const fetchIdentity = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const keys = Object.keys(identity);
      const [configRes, activeYearRes] = await Promise.all([
        supabase.from('app_config').select('key, value').in('key', keys),
        supabase
          .from('academic_years')
          .select('name')
          .eq('is_active', true)
          .maybeSingle()
      ]);

      if (configRes.error) throw configRes.error;

      const identityMap: Record<string, any> = {};
      (configRes.data || []).forEach((item) => {
        if (item.value !== null && item.value !== undefined) {
          identityMap[item.key] = item.value;
        }
      });

      setIdentity((prev) => ({ ...prev, ...identityMap }));
      if (!activeYearRes.error && activeYearRes.data?.name) {
        setActiveAcademicYearName(activeYearRes.data.name);
      }
    } catch (error) {
      console.error('Error fetching identity:', error);
      setErrorMsg('Gagal memuat identitas sekolah: ' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setErrorMsg(null);

      const nowIso = new Date().toISOString();
      const updates = Object.entries(identity).map(([key, value]) => ({
        key,
        value,
        updated_at: nowIso
      }));

      const { error } = await supabase
        .from('app_config')
        .upsert(updates, { onConflict: 'key' });

      if (error) throw error;

      alert('Identitas sekolah berhasil disimpan! Perubahan akan terlihat di homepage.');
    } catch (error) {
      console.error('Error saving identity:', error);
      const message = 'Gagal menyimpan identitas sekolah: ' + (error as Error).message;
      setErrorMsg(message);
      alert(message);
    } finally {
      setSaving(false);
    }
  };

  const handlePreview = () => {
    window.open('/?preview=1', '_blank');
  };

  if (loading) {
    return <div className="text-center py-12 text-slate-600">Loading...</div>;
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6">
      <h3 className="text-lg font-semibold text-slate-800 mb-6">Identitas Sekolah</h3>

      {errorMsg && (
        <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-800">{errorMsg}</p>
        </div>
      )}

      <div className="space-y-6 max-w-3xl">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Nama Sekolah *
            </label>
            <input
              type="text"
              value={identity.school_name}
              onChange={(e) => setIdentity({ ...identity, school_name: e.target.value })}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="SMA Negeri 1 Jakarta"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Label Tahun Pelajaran (Landing Page) *
            </label>
            <input
              type="text"
              value={identity.academic_year}
              onChange={(e) => setIdentity({ ...identity, academic_year: e.target.value })}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="2024/2025"
            />
            <p className="text-xs text-slate-500 mt-1">
              Hanya untuk teks tampilan di homepage. Tahun ajaran pendaftaran aktif dikelola di{' '}
              <Link to="/admin/academic-years" className="text-blue-600 hover:underline">
                Kelola Tahun Ajaran
              </Link>
              {activeAcademicYearName && activeAcademicYearName !== identity.academic_year && (
                <>
                  {' '}
                  (aktif: {activeAcademicYearName} —{' '}
                  <button
                    type="button"
                    onClick={() => setIdentity({ ...identity, academic_year: activeAcademicYearName })}
                    className="text-blue-600 hover:underline font-medium"
                  >
                    gunakan ini
                  </button>
                  )
                </>
              )}
              .
            </p>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            Logo Sekolah (URL)
          </label>
          <input
            type="url"
            value={identity.school_logo}
            onChange={(e) => setIdentity({ ...identity, school_logo: e.target.value })}
            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            placeholder="https://example.com/logo.png"
          />
          {identity.school_logo && (
            <div className="mt-3">
              <img
                src={identity.school_logo}
                alt="Preview"
                className="h-20 object-contain border border-slate-200 rounded-lg p-2"
              />
            </div>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            Motto/Tagline
          </label>
          <input
            type="text"
            value={identity.school_motto}
            onChange={(e) => setIdentity({ ...identity, school_motto: e.target.value })}
            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            placeholder="Unggul dalam Prestasi, Santun dalam Budi Pekerti"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            Deskripsi Singkat
          </label>
          <textarea
            value={identity.school_description}
            onChange={(e) => setIdentity({ ...identity, school_description: e.target.value })}
            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            rows={3}
            placeholder="Sekolah unggulan dengan fasilitas terbaik..."
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            Alamat Lengkap
          </label>
          <textarea
            value={identity.school_address}
            onChange={(e) => setIdentity({ ...identity, school_address: e.target.value })}
            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            rows={2}
            placeholder="Jl. Pendidikan No. 123, Jakarta"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Telepon
            </label>
            <input
              type="tel"
              value={identity.school_phone}
              onChange={(e) => setIdentity({ ...identity, school_phone: e.target.value })}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="021-12345678"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Email
            </label>
            <input
              type="email"
              value={identity.school_email}
              onChange={(e) => setIdentity({ ...identity, school_email: e.target.value })}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="info@sekolah.sch.id"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Website
            </label>
            <input
              type="url"
              value={identity.school_website}
              onChange={(e) => setIdentity({ ...identity, school_website: e.target.value })}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="https://sekolah.sch.id"
            />
          </div>
        </div>

        <div className="pt-6 border-t border-slate-200">
          <h4 className="text-md font-semibold text-slate-800 mb-4">Media Sosial</h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Facebook
              </label>
              <input
                type="url"
                value={identity.social_facebook}
                onChange={(e) => setIdentity({ ...identity, social_facebook: e.target.value })}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                placeholder="https://facebook.com/..."
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Instagram
              </label>
              <input
                type="url"
                value={identity.social_instagram}
                onChange={(e) => setIdentity({ ...identity, social_instagram: e.target.value })}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                placeholder="https://instagram.com/..."
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Twitter/X
              </label>
              <input
                type="url"
                value={identity.social_twitter}
                onChange={(e) => setIdentity({ ...identity, social_twitter: e.target.value })}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                placeholder="https://twitter.com/..."
              />
            </div>
          </div>
        </div>

        <div className="pt-6 border-t border-slate-200">
          <h4 className="text-md font-semibold text-slate-800 mb-4">Statistik (untuk Landing Page)</h4>
          <div className="flex items-center gap-3 mb-4">
            <input
              type="checkbox"
              id="show_statistics"
              checked={identity.show_statistics}
              onChange={(e) => setIdentity({ ...identity, show_statistics: e.target.checked })}
              className="h-4 w-4 text-blue-600 border-slate-300 rounded"
            />
            <label htmlFor="show_statistics" className="text-sm font-medium text-slate-700">
              Tampilkan statistik di landing page
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Jumlah Siswa
              </label>
              <input
                type="text"
                value={identity.stat_students}
                onChange={(e) => setIdentity({ ...identity, stat_students: e.target.value })}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                placeholder="1000+"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Jumlah Guru
              </label>
              <input
                type="text"
                value={identity.stat_teachers}
                onChange={(e) => setIdentity({ ...identity, stat_teachers: e.target.value })}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                placeholder="50+"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Tingkat Kelulusan
              </label>
              <input
                type="text"
                value={identity.stat_graduation}
                onChange={(e) => setIdentity({ ...identity, stat_graduation: e.target.value })}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                placeholder="95%"
              />
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={handlePreview}
            className="flex-1 bg-slate-600 text-white px-6 py-3 rounded-lg hover:bg-slate-700 transition-colors font-medium"
          >
            Preview Homepage
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex-1 bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 font-medium"
          >
            {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
          </button>
        </div>
      </div>
    </div>
  );
};

const SlideshowManager: React.FC = () => {
  const [slides, setSlides] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editSlide, setEditSlide] = useState<any>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchSlides();
  }, []);

  const fetchSlides = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const { data, error } = await supabase
        .from('slideshow_images')
        .select('*')
        .order('order_index', { ascending: true });

      if (error) throw error;
      setSlides(data || []);
    } catch (error) {
      console.error('Error fetching slides:', error);
      setErrorMsg('Gagal memuat gambar slideshow: ' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Apakah Anda yakin ingin menghapus gambar ini?')) return;

    try {
      setErrorMsg(null);
      const { error } = await supabase
        .from('slideshow_images')
        .delete()
        .eq('id', id);

      if (error) throw error;
      await fetchSlides();
    } catch (error) {
      console.error('Error deleting slide:', error);
      const message = 'Gagal menghapus gambar: ' + (error as Error).message;
      setErrorMsg(message);
      alert(message);
    }
  };

  const handleToggleActive = async (id: string, isActive: boolean) => {
    try {
      setErrorMsg(null);
      const { error } = await supabase
        .from('slideshow_images')
        .update({ is_active: !isActive })
        .eq('id', id);

      if (error) throw error;
      await fetchSlides();
    } catch (error) {
      console.error('Error toggling active:', error);
      const message = 'Gagal mengubah status: ' + (error as Error).message;
      setErrorMsg(message);
      alert(message);
    }
  };

  const handleReorder = async (id: string, direction: 'up' | 'down') => {
    const currentIndex = slides.findIndex(s => s.id === id);
    if (currentIndex === -1) return;

    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= slides.length) return;

    try {
      setErrorMsg(null);
      const reordered = [...slides];
      [reordered[currentIndex], reordered[targetIndex]] = [
        reordered[targetIndex],
        reordered[currentIndex]
      ];

      const results = await Promise.all(
        reordered.map((item, idx) =>
          supabase
            .from('slideshow_images')
            .update({ order_index: idx })
            .eq('id', item.id)
        )
      );

      const failed = results.find((r) => r.error);
      if (failed?.error) throw failed.error;

      await fetchSlides();
    } catch (error) {
      console.error('Error reordering:', error);
      const message = 'Gagal mengubah urutan: ' + (error as Error).message;
      setErrorMsg(message);
      alert(message);
    }
  };

  if (loading) {
    return <div className="text-center py-12 text-slate-600">Loading...</div>;
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6">
      {errorMsg && (
        <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-800">{errorMsg}</p>
        </div>
      )}

      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="text-lg font-semibold text-slate-800">Manajemen Slideshow</h3>
          <p className="text-sm text-slate-600 mt-1">Kelola gambar slideshow untuk landing page</p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          Tambah Gambar
        </button>
      </div>

      <div className="space-y-4">
        {slides.map((slide, index) => (
          <div
            key={slide.id}
            className="flex items-center gap-4 p-4 border border-slate-200 rounded-lg"
          >
            <img
              src={slide.image_url}
              alt={slide.title || 'Slide'}
              className="w-32 h-20 object-cover rounded"
            />

            <div className="flex-1">
              <div className="font-medium text-slate-800">{slide.title || 'Tanpa judul'}</div>
              <div className="text-sm text-slate-600">{slide.description || 'Tanpa deskripsi'}</div>
              <div className="text-xs text-slate-500 mt-1">Urutan: {slide.order_index}</div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => handleReorder(slide.id, 'up')}
                disabled={index === 0}
                className="px-2 py-1 text-sm border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-30"
              >
                ↑
              </button>
              <button
                onClick={() => handleReorder(slide.id, 'down')}
                disabled={index === slides.length - 1}
                className="px-2 py-1 text-sm border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-30"
              >
                ↓
              </button>
              <button
                onClick={() => handleToggleActive(slide.id, slide.is_active)}
                className={`px-3 py-1 text-sm rounded ${
                  slide.is_active
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {slide.is_active ? 'Aktif' : 'Non-aktif'}
              </button>
              <button
                onClick={() => setEditSlide(slide)}
                className="px-3 py-1 text-sm bg-blue-100 text-blue-700 rounded hover:bg-blue-200"
              >
                Edit
              </button>
              <button
                onClick={() => handleDelete(slide.id)}
                className="px-3 py-1 text-sm bg-red-100 text-red-700 rounded hover:bg-red-200"
              >
                Hapus
              </button>
            </div>
          </div>
        ))}

        {slides.length === 0 && (
          <div className="text-center py-12 text-slate-500">
            Belum ada gambar. Klik tombol "Tambah Gambar" untuk mulai.
          </div>
        )}
      </div>

      {(showAddModal || editSlide) && (
        <SlideFormModal
          slide={editSlide}
          onClose={() => {
            setShowAddModal(false);
            setEditSlide(null);
          }}
          onSuccess={() => {
            setShowAddModal(false);
            setEditSlide(null);
            fetchSlides();
          }}
        />
      )}
    </div>
  );
};

interface SlideFormModalProps {
  slide?: any;
  onClose: () => void;
  onSuccess: () => void;
}

const SlideFormModal: React.FC<SlideFormModalProps> = ({ slide, onClose, onSuccess }) => {
  const [formData, setFormData] = useState({
    title: slide?.title || '',
    description: slide?.description || '',
    image_url: slide?.image_url || '',
    order_index: slide?.order_index || 0,
    is_active: slide?.is_active ?? true
  });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.image_url) {
      alert('URL gambar wajib diisi');
      return;
    }

    try {
      setSaving(true);

      if (slide) {
        const { error } = await supabase
          .from('slideshow_images')
          .update(formData)
          .eq('id', slide.id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('slideshow_images')
          .insert(formData);

        if (error) throw error;
      }

      onSuccess();
    } catch (error) {
      console.error('Error saving slide:', error);
      alert('Gagal menyimpan gambar');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-slate-200">
          <h3 className="text-xl font-bold text-slate-800">
            {slide ? 'Edit Gambar Slideshow' : 'Tambah Gambar Slideshow'}
          </h3>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              URL Gambar *
            </label>
            <input
              type="url"
              value={formData.image_url}
              onChange={(e) => setFormData({ ...formData, image_url: e.target.value })}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="https://example.com/image.jpg"
              required
            />
            {formData.image_url && (
              <div className="mt-3">
                <img
                  src={formData.image_url}
                  alt="Preview"
                  className="w-full h-48 object-cover rounded-lg border border-slate-200"
                />
              </div>
            )}
            <p className="text-xs text-slate-500 mt-2">
              Ukuran rekomendasi: 1920x1080px. Gunakan gambar dari Pexels atau sumber lain.
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Judul (Opsional)
            </label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="Gedung Sekolah"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Deskripsi (Opsional)
            </label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              rows={3}
              placeholder="Fasilitas modern dan nyaman..."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Urutan
            </label>
            <input
              type="number"
              min={0}
              value={formData.order_index}
              onChange={(e) => {
                const parsed = parseInt(e.target.value, 10);
                setFormData({
                  ...formData,
                  order_index: Number.isNaN(parsed) ? 0 : Math.max(0, parsed)
                });
              }}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="is_active"
              checked={formData.is_active}
              onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
              className="h-4 w-4 text-blue-600 border-slate-300 rounded"
            />
            <label htmlFor="is_active" className="text-sm font-medium text-slate-700">
              Aktif (tampilkan di slideshow)
            </label>
          </div>

          <div className="pt-4 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors"
              disabled={saving}
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface InterviewerRecord {
  id: string;
  user_id?: string | null;
  full_name: string;
  email: string;
  phone?: string | null;
  specialization?: string | null;
  is_active: boolean;
  email_notifications: boolean;
  whatsapp_notifications: boolean;
  access_token?: string | null;
  access_token_enabled?: boolean;
}

interface AdminProfileOption {
  user_id: string;
  full_name: string | null;
  email: string | null;
}

const InterviewersManager: React.FC = () => {
  const [interviewers, setInterviewers] = useState<InterviewerRecord[]>([]);
  const [adminProfiles, setAdminProfiles] = useState<AdminProfileOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editInterviewer, setEditInterviewer] = useState<InterviewerRecord | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);

  useEffect(() => {
    fetchInterviewers();
  }, []);

  const fetchInterviewers = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const [interviewersRes, profilesRes] = await Promise.all([
        supabase
          .from('interviewers')
          .select('*')
          .order('full_name', { ascending: true }),
        supabase
          .from('profiles')
          .select('user_id, full_name, email')
          .eq('role', 'admin')
          .eq('is_active', true)
          .order('full_name', { ascending: true })
      ]);

      if (interviewersRes.error) throw interviewersRes.error;
      setInterviewers((interviewersRes.data || []) as InterviewerRecord[]);
      if (!profilesRes.error) {
        setAdminProfiles((profilesRes.data || []) as AdminProfileOption[]);
      }
    } catch (error) {
      console.error('Error fetching interviewers:', error);
      setErrorMsg('Gagal memuat daftar interviewer: ' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Apakah Anda yakin ingin menghapus interviewer ini?')) return;

    try {
      setErrorMsg(null);
      const { error } = await supabase
        .from('interviewers')
        .delete()
        .eq('id', id);

      if (error) throw error;
      await fetchInterviewers();
    } catch (error) {
      console.error('Error deleting interviewer:', error);
      const message = 'Gagal menghapus interviewer: ' + (error as Error).message;
      setErrorMsg(message);
      alert(message);
    }
  };

  const handleToggleActive = async (id: string, isActive: boolean) => {
    try {
      setErrorMsg(null);
      const { error } = await supabase
        .from('interviewers')
        .update({ is_active: !isActive })
        .eq('id', id);

      if (error) throw error;
      await fetchInterviewers();
    } catch (error) {
      console.error('Error toggling active:', error);
      const message = 'Gagal mengubah status: ' + (error as Error).message;
      setErrorMsg(message);
      alert(message);
    }
  };

  const handleCopyPortalLink = async (interviewer: InterviewerRecord) => {
    if (!interviewer.access_token) return;
    try {
      const url = buildInterviewerPortalUrl(interviewer.access_token);
      await navigator.clipboard.writeText(url);
      setCopiedId(interviewer.id);
      setTimeout(() => setCopiedId((prev) => (prev === interviewer.id ? null : prev)), 2000);
    } catch {
      setErrorMsg('Gagal menyalin link ke clipboard.');
    }
  };

  const handleRegenerateToken = async (interviewer: InterviewerRecord) => {
    if (
      !confirm(
        `Buat ulang link untuk ${interviewer.full_name}? Link lama tidak akan bisa dipakai lagi setelah dibuat ulang.`,
      )
    ) {
      return;
    }

    try {
      setRegeneratingId(interviewer.id);
      setErrorMsg(null);
      await regenerateInterviewerToken(interviewer.id);
      await fetchInterviewers();
    } catch (error) {
      setErrorMsg('Gagal membuat ulang link: ' + (error as Error).message);
    } finally {
      setRegeneratingId(null);
    }
  };

  const handleToggleTokenEnabled = async (interviewer: InterviewerRecord) => {
    try {
      setErrorMsg(null);
      const nextEnabled = !(interviewer.access_token_enabled !== false);
      const { error } = await supabase
        .from('interviewers')
        .update({ access_token_enabled: nextEnabled })
        .eq('id', interviewer.id);

      if (error) throw error;
      await fetchInterviewers();
    } catch (error) {
      setErrorMsg('Gagal mengubah status link: ' + (error as Error).message);
    }
  };

  if (loading) {
    return <div className="text-center py-12 text-slate-600">Loading...</div>;
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6">
      {errorMsg && (
        <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-800">{errorMsg}</p>
        </div>
      )}

      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="text-lg font-semibold text-slate-800">Manajemen Interviewer</h3>
          <p className="text-sm text-slate-600 mt-1">Kelola data interviewer untuk proses wawancara</p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          Tambah Interviewer
        </button>
      </div>

      <div className="space-y-3">
        {interviewers.map((interviewer) => {
          const linkEnabled = interviewer.access_token_enabled !== false;
          const portalUrl = interviewer.access_token
            ? buildInterviewerPortalUrl(interviewer.access_token)
            : null;
          const waUrl =
            portalUrl &&
            buildInterviewerWhatsAppUrl(
              interviewer.phone,
              interviewer.full_name,
              portalUrl,
            );

          return (
          <div
            key={interviewer.id}
            className="p-4 border border-slate-200 rounded-lg space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1">
              <div className="font-medium text-slate-800">{interviewer.full_name}</div>
              <div className="text-sm text-slate-600">{interviewer.email}</div>
              {interviewer.phone && (
                <div className="text-xs text-slate-600 mt-0.5">WhatsApp: {interviewer.phone}</div>
              )}
              {interviewer.specialization && (
                <div className="text-xs text-slate-500 mt-1">Spesialisasi: {interviewer.specialization}</div>
              )}
              <div className="flex gap-2 mt-2 flex-wrap">
                {interviewer.user_id && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-purple-100 text-purple-700">
                    <Users className="h-3 w-3" />
                    Akun Terhubung
                  </span>
                )}
                {interviewer.email_notifications && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-blue-100 text-blue-700">
                    <Mail className="h-3 w-3" />
                    Email
                  </span>
                )}
                {interviewer.whatsapp_notifications && interviewer.phone && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-emerald-100 text-emerald-700">
                    <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>
                    WhatsApp
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => handleToggleActive(interviewer.id, interviewer.is_active)}
                className={`px-3 py-1 text-sm rounded ${
                  interviewer.is_active
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {interviewer.is_active ? 'Aktif' : 'Non-aktif'}
              </button>
              <button
                onClick={() => setEditInterviewer(interviewer)}
                className="px-3 py-1 text-sm bg-blue-100 text-blue-700 rounded hover:bg-blue-200"
              >
                Edit
              </button>
              <button
                onClick={() => handleDelete(interviewer.id)}
                className="px-3 py-1 text-sm bg-red-100 text-red-700 rounded hover:bg-red-200"
              >
                Hapus
              </button>
            </div>
            </div>

            {/* Passwordless Interviewer Portal Link Controls */}
            <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 bg-slate-50/70 rounded-lg p-3">
              <div className="flex items-center gap-2 min-w-0">
                <Link2 className="h-4 w-4 text-slate-500 flex-shrink-0" />
                <span className="text-xs font-medium text-slate-700 flex-shrink-0">
                  Link Portal Pewawancara:
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium flex-shrink-0 ${
                    linkEnabled
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-red-100 text-red-700'
                  }`}
                >
                  {linkEnabled ? 'Aktif' : 'Non-aktif'}
                </span>
                {portalUrl && (
                  <span className="text-xs font-mono text-slate-500 truncate">
                    {portalUrl}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                {portalUrl && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleCopyPortalLink(interviewer)}
                      disabled={!linkEnabled}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded hover:bg-slate-50 disabled:opacity-50"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {copiedId === interviewer.id ? 'Tersalin!' : 'Salin Link'}
                    </button>
                    <a
                      href={portalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded hover:bg-slate-50"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Buka
                    </a>
                  </>
                )}
                {waUrl && linkEnabled && (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-emerald-600 text-white rounded hover:bg-emerald-700"
                  >
                    Kirim via WA
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => handleRegenerateToken(interviewer)}
                  disabled={regeneratingId === interviewer.id}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${regeneratingId === interviewer.id ? 'animate-spin' : ''}`}
                  />
                  Buat Ulang Link
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleTokenEnabled(interviewer)}
                  className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded hover:bg-slate-50"
                >
                  {linkEnabled ? 'Nonaktifkan Link' : 'Aktifkan Link'}
                </button>
              </div>
            </div>
          </div>
          );
        })}

        {interviewers.length === 0 && (
          <div className="text-center py-12 text-slate-500">
            Belum ada interviewer. Klik tombol "Tambah Interviewer" untuk mulai.
          </div>
        )}
      </div>

      {(showAddModal || editInterviewer) && (
        <InterviewerFormModal
          interviewer={editInterviewer}
          adminProfiles={adminProfiles}
          onClose={() => {
            setShowAddModal(false);
            setEditInterviewer(null);
          }}
          onSuccess={() => {
            setShowAddModal(false);
            setEditInterviewer(null);
            fetchInterviewers();
          }}
        />
      )}
    </div>
  );
};

interface InterviewerFormModalProps {
  interviewer?: InterviewerRecord | null;
  adminProfiles: AdminProfileOption[];
  onClose: () => void;
  onSuccess: () => void;
}

const InterviewerFormModal: React.FC<InterviewerFormModalProps> = ({
  interviewer,
  adminProfiles,
  onClose,
  onSuccess
}) => {
  const initialPhone = interviewer?.phone || '';
  const [formData, setFormData] = useState({
    user_id: interviewer?.user_id || '',
    full_name: interviewer?.full_name || '',
    email: interviewer?.email || '',
    phone: initialPhone,
    specialization: interviewer?.specialization || '',
    is_active: interviewer?.is_active ?? true,
    email_notifications: interviewer?.email_notifications ?? true,
    whatsapp_notifications: initialPhone.trim() ? (interviewer?.whatsapp_notifications ?? true) : false
  });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.full_name.trim() || !formData.email.trim()) {
      alert('Nama dan email wajib diisi');
      return;
    }

    const trimmedPhone = formData.phone.trim();
    const payload = {
      user_id: formData.user_id || null,
      full_name: formData.full_name.trim(),
      email: formData.email.trim(),
      phone: trimmedPhone || null,
      specialization: formData.specialization.trim() || null,
      is_active: formData.is_active,
      email_notifications: formData.email_notifications,
      whatsapp_notifications: trimmedPhone ? formData.whatsapp_notifications : false
    };

    try {
      setSaving(true);

      if (interviewer) {
        const { error } = await supabase
          .from('interviewers')
          .update(payload)
          .eq('id', interviewer.id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('interviewers')
          .insert(payload);

        if (error) throw error;
      }

      onSuccess();
    } catch (error) {
      console.error('Error saving interviewer:', error);
      alert('Gagal menyimpan interviewer: ' + (error as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-slate-200">
          <h3 className="text-xl font-bold text-slate-800">
            {interviewer ? 'Edit Interviewer' : 'Tambah Interviewer'}
          </h3>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Hubungkan ke Akun Admin (Opsional)
            </label>
            <select
              value={formData.user_id}
              onChange={(e) => {
                const selectedUserId = e.target.value;
                const matched = adminProfiles.find((p) => p.user_id === selectedUserId);
                setFormData((prev) => ({
                  ...prev,
                  user_id: selectedUserId,
                  full_name: !prev.full_name && matched?.full_name ? matched.full_name : prev.full_name,
                  email: !prev.email && matched?.email ? matched.email : prev.email
                }));
              }}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white"
            >
              <option value="">-- Tidak terhubung ke akun --</option>
              {adminProfiles.map((p) => (
                <option key={p.user_id} value={p.user_id}>
                  {p.full_name || p.email || p.user_id} ({p.email})
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-500 mt-1">
              Menghubungkan akun admin memungkinkan filter & tracking pewawancara secara otomatis.
            </p>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Nama Lengkap *
            </label>
            <input
              type="text"
              value={formData.full_name}
              onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="Dr. John Doe"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Email *
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="john.doe@example.com"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Nomor WhatsApp (Opsional)
            </label>
            <input
              type="tel"
              value={formData.phone}
              onChange={(e) => {
                const nextPhone = e.target.value;
                setFormData((prev) => ({
                  ...prev,
                  phone: nextPhone,
                  whatsapp_notifications: nextPhone.trim() ? prev.whatsapp_notifications : false
                }));
              }}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="628123456789"
            />
            <p className="text-xs text-slate-500 mt-1">
              Format: 628xxx (dengan kode negara, tanpa +)
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Spesialisasi (Opsional)
            </label>
            <input
              type="text"
              value={formData.specialization}
              onChange={(e) => setFormData({ ...formData, specialization: e.target.value })}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="Matematika, Sains, dll"
            />
          </div>

          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="interviewer_is_active"
                checked={formData.is_active}
                onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                className="h-4 w-4 text-blue-600 border-slate-300 rounded"
              />
              <label htmlFor="interviewer_is_active" className="text-sm font-medium text-slate-700">
                Aktif (dapat ditugaskan untuk interview)
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="interviewer_email_notifications"
                checked={formData.email_notifications}
                onChange={(e) => setFormData({ ...formData, email_notifications: e.target.checked })}
                className="h-4 w-4 text-blue-600 border-slate-300 rounded"
              />
              <label htmlFor="interviewer_email_notifications" className="text-sm font-medium text-slate-700">
                Aktifkan Notifikasi Email
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="interviewer_whatsapp_notifications"
                checked={formData.whatsapp_notifications}
                onChange={(e) => setFormData({ ...formData, whatsapp_notifications: e.target.checked })}
                className="h-4 w-4 text-blue-600 border-slate-300 rounded"
                disabled={!formData.phone}
              />
              <label htmlFor="interviewer_whatsapp_notifications" className="text-sm font-medium text-slate-700">
                Aktifkan Notifikasi WhatsApp
                {!formData.phone && <span className="text-xs text-slate-500 ml-1">(masukkan nomor WhatsApp terlebih dahulu)</span>}
              </label>
            </div>
          </div>

          <div className="pt-4 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors"
              disabled={saving}
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
