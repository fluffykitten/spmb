import React, { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import {
  CheckCircle,
  XCircle,
  Loader,
  Eye,
  EyeOff,
  Users,
  RefreshCw,
  HelpCircle,
  Save,
  Send,
  Smartphone,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import {
  getWhatsAppStats,
  sendWhatsAppGroupNotification,
  fetchFonnteGroups,
  FonnteGroupOption
} from '../../lib/whatsappNotification';

interface ConfigState {
  fonnte_api_token: string;
  fonnte_country_code: string;
  fonnte_enabled: boolean;
  fonnte_group_id: string;
  fonnte_group_enabled: boolean;
}

export const WhatsAppSettings: React.FC = () => {
  const [config, setConfig] = useState<ConfigState>({
    fonnte_api_token: '',
    fonnte_country_code: '62',
    fonnte_enabled: false,
    fonnte_group_id: '',
    fonnte_group_enabled: false
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingToken, setTestingToken] = useState(false);
  const [testingSingle, setTestingSingle] = useState(false);
  const [testingGroup, setTestingGroup] = useState(false);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [availableGroups, setAvailableGroups] = useState<FonnteGroupOption[]>([]);
  const [showToken, setShowToken] = useState(false);
  const [showTokenGuide, setShowTokenGuide] = useState(false);
  const [testPhone, setTestPhone] = useState('');
  const [saveFeedback, setSaveFeedback] = useState<{ success: boolean; message: string } | null>(null);
  const [tokenResult, setTokenResult] = useState<{ success: boolean; message: string } | null>(null);
  const [singleTestResult, setSingleTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [groupTestResult, setGroupTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [groupFetchMessage, setGroupFetchMessage] = useState<{ success: boolean; message: string } | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'unknown' | 'connected' | 'error'>('unknown');
  const [stats, setStats] = useState({ total: 0, sent: 0, failed: 0, successRate: 0 });

  useEffect(() => {
    fetchConfig();
    fetchStats();
  }, []);

  const parseFnError = async (fnError: any, fallback: string): Promise<string> => {
    if (fnError?.context && typeof fnError.context.json === 'function') {
      try {
        const body = await fnError.context.json();
        if (body?.error) return String(body.error);
        if (body?.message) return String(body.message);
      } catch {
        // Ignore non-JSON error context
      }
    }
    return fnError?.message || fallback;
  };

  const fetchConfig = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('app_config')
        .select('key, value')
        .in('key', [
          'fonnte_api_token',
          'fonnte_country_code',
          'fonnte_enabled',
          'fonnte_group_id',
          'fonnte_group_enabled'
        ]);

      if (error) throw error;

      const configMap = new Map(data?.map((c: any) => [c.key, c.value]) || []);
      const parseBool = (val: unknown) => val === true || val === 'true';
      const parseStr = (val: unknown, fallback = '') =>
        val ? String(val).replace(/^"+|"+$/g, '') : fallback;

      const token = parseStr(configMap.get('fonnte_api_token'));
      setConfig({
        fonnte_api_token: token,
        fonnte_country_code: parseStr(configMap.get('fonnte_country_code'), '62'),
        fonnte_enabled: parseBool(configMap.get('fonnte_enabled')),
        fonnte_group_id: parseStr(configMap.get('fonnte_group_id')),
        fonnte_group_enabled: parseBool(configMap.get('fonnte_group_enabled'))
      });

      if (token) {
        setConnectionStatus('connected');
      }
    } catch (error) {
      console.error('Error fetching config:', error);
      setSaveFeedback({
        success: false,
        message: 'Gagal memuat pengaturan WhatsApp: ' + (error as Error).message
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    const todayStats = await getWhatsAppStats('today');
    setStats(todayStats);
  };

  const handleSave = async () => {
    setSaveFeedback(null);
    const trimmedGroupId = config.fonnte_group_id.trim();

    if (trimmedGroupId && !trimmedGroupId.endsWith('@g.us')) {
      setSaveFeedback({
        success: false,
        message: 'Format ID Grup WhatsApp tidak valid. Harus diakhiri @g.us (contoh: 120363379743282885@g.us).'
      });
      return;
    }

    try {
      setSaving(true);
      const nowIso = new Date().toISOString();
      const updates = [
        { key: 'fonnte_api_token', value: config.fonnte_api_token.trim(), updated_at: nowIso },
        { key: 'fonnte_country_code', value: config.fonnte_country_code, updated_at: nowIso },
        { key: 'fonnte_enabled', value: config.fonnte_enabled, updated_at: nowIso },
        { key: 'fonnte_group_id', value: trimmedGroupId, updated_at: nowIso },
        { key: 'fonnte_group_enabled', value: config.fonnte_group_enabled, updated_at: nowIso }
      ];

      const { error } = await supabase
        .from('app_config')
        .upsert(updates, { onConflict: 'key' });

      if (error) throw error;

      setSaveFeedback({
        success: true,
        message: 'Semua pengaturan WhatsApp berhasil disimpan.'
      });
      await fetchConfig();
    } catch (error) {
      console.error('Error saving config:', error);
      setSaveFeedback({
        success: false,
        message: 'Gagal menyimpan pengaturan: ' + (error as Error).message
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (!config.fonnte_api_token.trim()) {
      setTokenResult({ success: false, message: 'Masukkan Token API Fonnte terlebih dahulu.' });
      return;
    }

    try {
      setTestingToken(true);
      setTokenResult(null);

      const { data: result, error: fnError } = await supabase.functions.invoke('send-whatsapp', {
        body: {
          mode: 'validate',
          token: config.fonnte_api_token.trim()
        }
      });

      if (fnError) {
        const msg = await parseFnError(fnError, 'Gagal memeriksa koneksi token Fonnte.');
        setTokenResult({ success: false, message: msg });
        setConnectionStatus('error');
        return;
      }

      if (result?.success) {
        setTokenResult({
          success: true,
          message: 'Koneksi berhasil! Token API Fonnte aktif dan siap dipakai.'
        });
        setConnectionStatus('connected');
      } else {
        setTokenResult({
          success: false,
          message: result?.error || 'Token tidak valid atau perangkat WhatsApp belum tersambung.'
        });
        setConnectionStatus('error');
      }
    } catch {
      setTokenResult({ success: false, message: 'Tidak dapat terhubung ke server Fonnte.' });
      setConnectionStatus('error');
    } finally {
      setTestingToken(false);
    }
  };

  const handleFetchGroups = async () => {
    if (!config.fonnte_api_token.trim()) {
      setGroupFetchMessage({
        success: false,
        message: 'Masukkan Token API Fonnte pada Langkah 1 terlebih dahulu.'
      });
      return;
    }

    setLoadingGroups(true);
    setGroupFetchMessage(null);
    try {
      const res = await fetchFonnteGroups(config.fonnte_api_token.trim());
      if (res.success && res.groups.length > 0) {
        setAvailableGroups(res.groups);
        setGroupFetchMessage({
          success: true,
          message: `Berhasil menemukan ${res.groups.length} grup WhatsApp. Silakan pilih dari daftar di bawah.`
        });
      } else if (res.success) {
        setAvailableGroups([]);
        setGroupFetchMessage({
          success: false,
          message: 'Tidak ada grup ditemukan pada nomor WhatsApp yang terhubung di Fonnte.'
        });
      } else {
        setGroupFetchMessage({
          success: false,
          message: res.error || 'Gagal mengambil daftar grup dari Fonnte.'
        });
      }
    } finally {
      setLoadingGroups(false);
    }
  };

  const handleSendTestSingle = async () => {
    if (!testPhone.trim()) {
      setSingleTestResult({ success: false, message: 'Masukkan nomor WhatsApp tujuan terlebih dahulu.' });
      return;
    }
    if (!config.fonnte_api_token.trim()) {
      setSingleTestResult({ success: false, message: 'Masukkan Token API Fonnte pada Langkah 1 terlebih dahulu.' });
      return;
    }

    try {
      setTestingSingle(true);
      setSingleTestResult(null);

      const { data: result, error: fnError } = await supabase.functions.invoke('send-whatsapp', {
        body: {
          mode: 'single',
          phone: testPhone.trim(),
          token: config.fonnte_api_token.trim(),
          templateKey: 'custom_message',
          variables: {
            nama_lengkap: 'Panitia SPMB',
            message_content: 'Ini adalah pesan tes dari Portal SPMB. Koneksi WhatsApp pribadi sudah berfungsi dengan baik!'
          }
        }
      });

      if (fnError) {
        throw new Error(await parseFnError(fnError, 'Gagal mengirim pesan tes.'));
      }

      if (result?.success) {
        setSingleTestResult({ success: true, message: 'Pesan tes berhasil dikirim ke nomor tujuan!' });
      } else {
        setSingleTestResult({
          success: false,
          message: result?.error || result?.message || 'Gagal mengirim pesan tes.'
        });
      }
    } catch (error) {
      setSingleTestResult({ success: false, message: (error as Error).message });
    } finally {
      setTestingSingle(false);
    }
  };

  const handleSendTestGroup = async () => {
    const trimmedGroupId = config.fonnte_group_id.trim();
    if (!config.fonnte_api_token.trim()) {
      setGroupTestResult({ success: false, message: 'Masukkan Token API Fonnte pada Langkah 1 terlebih dahulu.' });
      return;
    }
    if (!trimmedGroupId.endsWith('@g.us')) {
      setGroupTestResult({
        success: false,
        message: 'Pilih grup atau masukkan Group ID yang diakhiri @g.us terlebih dahulu.'
      });
      return;
    }

    setTestingGroup(true);
    setGroupTestResult(null);
    try {
      const result = await sendWhatsAppGroupNotification({
        groupId: trimmedGroupId,
        message:
          '🔔 Ini adalah pesan tes dari sistem SPMB ke grup panitia. Jika pesan ini masuk, notifikasi grup sudah siap digunakan!'
      });
      setGroupTestResult({
        success: result.success,
        message: result.success
          ? 'Pesan tes berhasil dikirim ke grup panitia!'
          : result.error || result.message || 'Gagal mengirim pesan tes ke grup.'
      });
    } catch (err) {
      setGroupTestResult({ success: false, message: (err as Error).message });
    } finally {
      setTestingGroup(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="flex items-center justify-center py-12">
          <Loader className="h-8 w-8 text-slate-400 animate-spin" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Ringkasan Status Hari Ini */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Status Koneksi</p>
          <div className="mt-1.5 flex items-center gap-2">
            {connectionStatus === 'connected' ? (
              <>
                <CheckCircle className="h-5 w-5 text-emerald-600 flex-shrink-0" />
                <span className="font-semibold text-emerald-700 text-sm">Siap Terhubung</span>
              </>
            ) : connectionStatus === 'error' ? (
              <>
                <XCircle className="h-5 w-5 text-red-600 flex-shrink-0" />
                <span className="font-semibold text-red-700 text-sm">Bermasalah</span>
              </>
            ) : (
              <span className="font-semibold text-slate-600 text-sm">Belum Diatur</span>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Terkirim Hari Ini</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{stats.sent}</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Gagal Hari Ini</p>
          <p className="text-2xl font-bold text-red-600 mt-1">{stats.failed}</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Keberhasilan</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">{stats.successRate}%</p>
        </div>
      </div>

      {saveFeedback && (
        <div
          className={`rounded-xl p-4 flex items-start gap-3 text-sm ${
            saveFeedback.success
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
              : 'bg-red-50 border border-red-200 text-red-900'
          }`}
        >
          {saveFeedback.success ? (
            <CheckCircle className="h-5 w-5 text-emerald-600 flex-shrink-0 mt-0.5" />
          ) : (
            <XCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
          )}
          <span className="font-medium">{saveFeedback.message}</span>
        </div>
      )}

      {/* Langkah 1: Hubungkan Akun Fonnte */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <span className="h-8 w-8 rounded-full bg-emerald-600 text-white font-bold text-sm flex items-center justify-center flex-shrink-0">
              1
            </span>
            <div>
              <h3 className="text-lg font-semibold text-slate-800">Hubungkan Akun Fonnte</h3>
              <p className="text-xs text-slate-500">
                Masukkan Token dari dashboard Fonnte agar sistem bisa mengirim pesan WhatsApp
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
            <input
              type="checkbox"
              checked={config.fonnte_enabled}
              onChange={(e) => setConfig({ ...config, fonnte_enabled: e.target.checked })}
              className="h-4 w-4 text-emerald-600 border-slate-300 rounded"
            />
            <span className="text-sm font-medium text-slate-700">Aktifkan Notifikasi WhatsApp</span>
          </label>
        </div>

        <div className="max-w-2xl space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-sm font-medium text-slate-700">Token API Fonnte *</label>
              <button
                type="button"
                onClick={() => setShowTokenGuide((v) => !v)}
                className="text-xs text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 font-medium"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                Cara mendapatkan token
                {showTokenGuide ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            </div>

            {showTokenGuide && (
              <div className="mb-3 bg-blue-50 border border-blue-200 rounded-xl p-3.5 text-xs text-blue-900 space-y-1">
                <p className="font-semibold">Langkah mengambil Token di Fonnte:</p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>Login ke dashboard <strong>fonnte.com</strong> dan pastikan perangkat WhatsApp sudah status <strong>Connect</strong>.</li>
                  <li>Buka menu <strong>Device</strong> → klik tombol <strong>Token</strong> pada perangkat sekolah.</li>
                  <li>Salin token tersebut dan tempel ke kolom di bawah ini.</li>
                </ol>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <input
                  type={showToken ? 'text' : 'password'}
                  value={config.fonnte_api_token}
                  onChange={(e) => setConfig({ ...config, fonnte_api_token: e.target.value })}
                  className="w-full px-4 py-2.5 pr-10 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
                  placeholder="Tempel Token API Fonnte di sini..."
                />
                <button
                  type="button"
                  onClick={() => setShowToken(!showToken)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testingToken || !config.fonnte_api_token.trim()}
                className="px-4 py-2.5 bg-slate-800 text-white rounded-lg hover:bg-slate-900 transition-colors disabled:opacity-50 text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                {testingToken && <Loader className="h-4 w-4 animate-spin" />}
                Cek Koneksi Token
              </button>
            </div>

            {tokenResult && (
              <div
                className={`mt-2.5 rounded-lg p-3 flex items-start gap-2.5 text-sm ${
                  tokenResult.success
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border border-red-200 text-red-900'
                }`}
              >
                {tokenResult.success ? (
                  <CheckCircle className="h-4 w-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="h-4 w-4 text-red-600 flex-shrink-0 mt-0.5" />
                )}
                <span>{tokenResult.message}</span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Kode Negara Default</label>
            <select
              value={config.fonnte_country_code}
              onChange={(e) => setConfig({ ...config, fonnte_country_code: e.target.value })}
              className="w-full sm:w-64 px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm bg-white"
            >
              <option value="62">Indonesia (+62)</option>
              <option value="60">Malaysia (+60)</option>
              <option value="65">Singapura (+65)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Langkah 2: Pilih Grup WhatsApp Panitia */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <span className="h-8 w-8 rounded-full bg-blue-600 text-white font-bold text-sm flex items-center justify-center flex-shrink-0">
              2
            </span>
            <div>
              <h3 className="text-lg font-semibold text-slate-800">Pilih Grup WhatsApp Panitia</h3>
              <p className="text-xs text-slate-500">
                Grup ini akan menerima laporan otomatis saat ada pendaftar baru, perubahan status, atau jadwal wawancara
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
            <input
              type="checkbox"
              checked={config.fonnte_group_enabled}
              onChange={(e) => setConfig({ ...config, fonnte_group_enabled: e.target.checked })}
              className="h-4 w-4 text-blue-600 border-slate-300 rounded"
            />
            <span className="text-sm font-medium text-slate-700">Aktifkan Notifikasi Grup</span>
          </label>
        </div>

        <div className="max-w-2xl space-y-4">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label className="block text-sm font-medium text-slate-700">
                Pilih / Masukkan Grup WhatsApp
              </label>
              <button
                type="button"
                disabled={loadingGroups || !config.fonnte_api_token.trim()}
                onClick={handleFetchGroups}
                className="px-3.5 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg hover:bg-blue-100 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingGroups ? 'animate-spin' : ''}`} />
                {loadingGroups ? 'Mengambil daftar grup...' : 'Ambil Daftar Grup dari Fonnte'}
              </button>
            </div>

            {groupFetchMessage && (
              <div
                className={`mb-3 rounded-lg p-3 flex items-start gap-2.5 text-xs ${
                  groupFetchMessage.success
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border border-amber-200 text-amber-900'
                }`}
              >
                <Users className="h-4 w-4 flex-shrink-0 mt-0.5" />
                <span>{groupFetchMessage.message}</span>
              </div>
            )}

            {availableGroups.length > 0 && (
              <div className="mb-3">
                <select
                  value={config.fonnte_group_id}
                  onChange={(e) => setConfig({ ...config, fonnte_group_id: e.target.value })}
                  className="w-full px-4 py-2.5 border border-blue-300 bg-blue-50/40 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  <option value="">-- Pilih Nama Grup WhatsApp --</option>
                  {availableGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.id})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <input
              type="text"
              value={config.fonnte_group_id}
              onChange={(e) => setConfig({ ...config, fonnte_group_id: e.target.value })}
              className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm font-mono"
              placeholder="120363379743282885@g.us"
            />
            <p className="text-xs text-slate-500 mt-1">
              Otomatis terisi saat Anda memilih grup dari daftar di atas, atau tempel ID grup berakhiran <code className="bg-slate-100 px-1 rounded">@g.us</code>.
            </p>
          </div>
        </div>
      </div>

      {/* Langkah 3: Tes Kirim Pesan */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
        <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
          <span className="h-8 w-8 rounded-full bg-purple-600 text-white font-bold text-sm flex items-center justify-center flex-shrink-0">
            3
          </span>
          <div>
            <h3 className="text-lg font-semibold text-slate-800">Tes Kirim Pesan</h3>
            <p className="text-xs text-slate-500">
              Pastikan pesan benar-benar masuk ke HP dan Grup WhatsApp sebelum disimpan
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Tes HP Pribadi */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 font-semibold text-slate-800 text-sm">
              <Smartphone className="h-4 w-4 text-emerald-600" />
              Tes ke HP Pribadi
            </div>
            <input
              type="tel"
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              placeholder="Contoh: 08123456789"
              className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
            />
            <button
              type="button"
              onClick={handleSendTestSingle}
              disabled={testingSingle || !testPhone.trim() || !config.fonnte_api_token.trim()}
              className="w-full px-4 py-2.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50 text-sm font-medium inline-flex items-center justify-center gap-2"
            >
              {testingSingle ? <Loader className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {testingSingle ? 'Mengirim...' : 'Kirim Pesan Tes'}
            </button>
            {singleTestResult && (
              <div
                className={`rounded-lg p-3 flex items-start gap-2 text-xs ${
                  singleTestResult.success
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border border-red-200 text-red-900'
                }`}
              >
                {singleTestResult.success ? (
                  <CheckCircle className="h-4 w-4 text-emerald-600 flex-shrink-0" />
                ) : (
                  <XCircle className="h-4 w-4 text-red-600 flex-shrink-0" />
                )}
                <span>{singleTestResult.message}</span>
              </div>
            )}
          </div>

          {/* Tes Grup Panitia */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center gap-2 font-semibold text-slate-800 text-sm">
                <Users className="h-4 w-4 text-blue-600" />
                Tes ke Grup Panitia
              </div>
              <p className="text-xs text-slate-600">
                Tujuan grup:{' '}
                <span className="font-mono font-medium text-slate-800">
                  {config.fonnte_group_id.trim() || 'Belum dipilih'}
                </span>
              </p>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={handleSendTestGroup}
                disabled={testingGroup || !config.fonnte_group_id.trim() || !config.fonnte_api_token.trim()}
                className="w-full px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 text-sm font-medium inline-flex items-center justify-center gap-2"
              >
                {testingGroup ? <Loader className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {testingGroup ? 'Mengirim ke grup...' : 'Kirim Tes ke Grup'}
              </button>
              {groupTestResult && (
                <div
                  className={`rounded-lg p-3 flex items-start gap-2 text-xs ${
                    groupTestResult.success
                      ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border border-red-200 text-red-900'
                  }`}
                >
                  {groupTestResult.success ? (
                    <CheckCircle className="h-4 w-4 text-emerald-600 flex-shrink-0" />
                  ) : (
                    <XCircle className="h-4 w-4 text-red-600 flex-shrink-0" />
                  )}
                  <span>{groupTestResult.message}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Tombol Simpan Utama */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="w-full sm:w-auto px-8 py-3 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-colors disabled:opacity-50 font-semibold inline-flex items-center justify-center gap-2 shadow-sm"
        >
          {saving ? <Loader className="h-5 w-5 animate-spin" /> : <Save className="h-5 w-5" />}
          {saving ? 'Menyimpan...' : 'Simpan Semua Pengaturan'}
        </button>
      </div>
    </div>
  );
};
