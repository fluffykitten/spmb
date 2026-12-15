import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle,
  ChevronDown,
  ChevronUp,
  Cloud,
  Copy,
  ExternalLink,
  FolderOpen,
  Info,
  Loader2,
  Unlink,
  AlertCircle,
} from 'lucide-react';
import {
  disconnectGDrive,
  exchangeGDriveCode,
  getGDriveAuthUrl,
  getGDriveStatus,
  GDriveStatus,
} from '../../lib/gdriveBackup';
import { ConfirmDialog } from '../shared/ConfirmDialog';

export default function GoogleDriveSettings() {
  const [status, setStatus] = useState<GDriveStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [disconnectDialogOpen, setDisconnectDialogOpen] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const handledOAuthRef = useRef(false);

  const redirectUri = `${window.location.origin}${window.location.pathname}`;

  const loadStatus = async () => {
    try {
      setLoading(true);
      const res = await getGDriveStatus();
      setStatus(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat status Google Drive');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');
    const oauthError = params.get('error');

    if (state === 'gdrive_oauth' && !handledOAuthRef.current) {
      handledOAuthRef.current = true;
      window.history.replaceState({}, '', window.location.pathname);

      if (oauthError) {
        setError(`Otorisasi Google dibatalkan atau ditolak: ${oauthError}`);
        loadStatus();
        return;
      }

      if (code) {
        (async () => {
          try {
            setConnecting(true);
            setError(null);
            const result = await exchangeGDriveCode(code, redirectUri);
            setSuccessMsg(
              `Google Drive berhasil dihubungkan (${result.email || 'Akun Sekolah'}). Folder "${result.folderName}" siap digunakan.`,
            );
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menyelesaikan koneksi Google Drive');
          } finally {
            setConnecting(false);
            await loadStatus();
          }
        })();
        return;
      }
    }

    loadStatus();
  }, [redirectUri]);

  const handleConnect = async () => {
    try {
      setConnecting(true);
      setError(null);
      setSuccessMsg(null);
      const url = await getGDriveAuthUrl(redirectUri);
      window.location.href = url;
    } catch (err) {
      setConnecting(false);
      setError(err instanceof Error ? err.message : 'Gagal memulai koneksi Google Drive');
    }
  };

  const handleDisconnectConfirm = async () => {
    try {
      setDisconnecting(true);
      setError(null);
      setSuccessMsg(null);
      await disconnectGDrive();
      setDisconnectDialogOpen(false);
      setSuccessMsg('Koneksi Google Drive berhasil diputuskan.');
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memutuskan koneksi Google Drive');
    } finally {
      setDisconnecting(false);
    }
  };

  const handleCopyUri = async () => {
    try {
      await navigator.clipboard.writeText(redirectUri);
      setCopiedUri(true);
      setTimeout(() => setCopiedUri(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  if (loading || connecting) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        <p className="text-sm text-gray-600">
          {connecting ? 'Menghubungkan ke Google Drive...' : 'Memuat status Google Drive...'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div>
            <h4 className="text-sm font-medium text-red-900">Terjadi Kesalahan</h4>
            <p className="text-sm text-red-700 mt-1">{error}</p>
          </div>
        </div>
      )}

      {successMsg && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex items-start gap-3">
          <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
          <div>
            <h4 className="text-sm font-medium text-green-900">Berhasil</h4>
            <p className="text-sm text-green-700 mt-1">{successMsg}</p>
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`p-3 rounded-lg ${
                status?.connected ? 'bg-green-50 text-green-600' : 'bg-blue-50 text-blue-600'
              }`}
            >
              <Cloud className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold text-gray-900">
                  Integrasi Google Drive (Akun Sekolah)
                </h2>
                {status?.connected ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                    <CheckCircle className="w-3.5 h-3.5" />
                    Terhubung
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                    Belum Terhubung
                  </span>
                )}
              </div>
              <p className="text-sm text-gray-600 mt-1">
                Cukup hubungkan <strong>1 akun Google sekolah</strong> satu kali. Setelah terhubung,
                semua admin dapat mengunggah dan memulihkan backup dari Google Drive tanpa login Google ulang.
              </p>
            </div>
          </div>

          {status?.connected ? (
            <button
              type="button"
              onClick={() => setDisconnectDialogOpen(true)}
              disabled={disconnecting}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 border border-red-300 text-red-700 bg-white rounded-lg hover:bg-red-50 transition-colors text-sm font-medium flex-shrink-0"
            >
              <Unlink className="w-4 h-4" />
              Putuskan Koneksi
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConnect}
              disabled={!status?.oauthConfigured || connecting}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
            >
              <Cloud className="w-4 h-4" />
              Hubungkan Google Drive
            </button>
          )}
        </div>

        {!status?.oauthConfigured && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
            <Info className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-amber-900">
              <p className="font-medium">Kredensial OAuth Google Belum Dikonfigurasi</p>
              <p className="mt-1 text-amber-800">
                Environment variable <code className="bg-amber-100 px-1.5 py-0.5 rounded">GOOGLE_OAUTH_CLIENT_ID</code>{' '}
                dan <code className="bg-amber-100 px-1.5 py-0.5 rounded">GOOGLE_OAUTH_CLIENT_SECRET</code>{' '}
                belum diset pada Supabase Edge Functions. Ikuti panduan setup di bawah untuk mengaktifkannya.
              </p>
            </div>
          </div>
        )}

        {status?.connected && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-gray-100">
            <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                Akun Google Terhubung
              </p>
              <p className="text-sm font-semibold text-gray-900 mt-1">
                {status.email || 'Akun Google Sekolah'}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Scope terbatas (<code className="bg-gray-200 px-1 rounded">drive.file</code>) — hanya
                mengakses file backup yang dibuat oleh aplikasi ini.
              </p>
            </div>

            <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                Folder Tujuan Backup
              </p>
              <div className="flex items-center justify-between gap-2 mt-1">
                <div className="flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-blue-600" />
                  <span className="text-sm font-semibold text-gray-900">{status.folderName}</span>
                </div>
                {status.folderId && (
                  <a
                    href={`https://drive.google.com/drive/folders/${status.folderId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                  >
                    Buka di Drive
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Semua file JSON backup yang diunggah akan disimpan otomatis ke folder ini.
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowGuide((prev) => !prev)}
          className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-gray-50 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <Info className="w-5 h-5 text-blue-600" />
            <span className="font-medium text-gray-900">
              Panduan Setup Google Cloud OAuth (Cukup Sekali)
            </span>
          </div>
          {showGuide ? (
            <ChevronUp className="w-5 h-5 text-gray-500" />
          ) : (
            <ChevronDown className="w-5 h-5 text-gray-500" />
          )}
        </button>

        {showGuide && (
          <div className="px-6 pb-6 pt-2 border-t border-gray-100 space-y-4 text-sm text-gray-700">
            <ol className="list-decimal list-inside space-y-3">
              <li>
                Buka{' '}
                <a
                  href="https://console.cloud.google.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-600 hover:underline font-medium"
                >
                  Google Cloud Console
                </a>
                , buat/pilih project sekolah, lalu aktifkan <strong>Google Drive API</strong>.
              </li>
              <li>
                Pada menu <strong>Google Auth Platform / OAuth consent screen</strong>, isi informasi
                aplikasi. Jika status aplikasi masih <strong>Testing</strong>, cukup daftarkan{' '}
                <strong>1 email Google sekolah</strong> pada bagian <strong>Test users</strong> (admin
                lain tidak perlu didaftarkan karena memakai koneksi akun utama ini).
              </li>
              <li>
                Buat <strong>OAuth 2.0 Client ID</strong> bertipe <strong>Web application</strong>, lalu
                tambahkan <strong>Authorized redirect URI</strong> berikut:
                <div className="mt-2 flex items-center gap-2">
                  <code className="flex-1 bg-gray-100 border border-gray-200 px-3 py-2 rounded text-xs text-gray-800 break-all">
                    {redirectUri}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyUri}
                    className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedUri ? 'Tersalin' : 'Salin'}
                  </button>
                </div>
              </li>
              <li>
                Simpan Client ID dan Client Secret ke secrets Supabase Edge Function:
                <pre className="mt-2 bg-gray-900 text-gray-100 p-3 rounded text-xs overflow-x-auto">
                  supabase secrets set GOOGLE_OAUTH_CLIENT_ID=... GOOGLE_OAUTH_CLIENT_SECRET=...
                </pre>
              </li>
              <li>
                Kembali ke halaman ini lalu klik tombol <strong>Hubungkan Google Drive</strong> dan
                setujui akses untuk akun Google sekolah tersebut.
              </li>
            </ol>
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={disconnectDialogOpen}
        onClose={() => {
          if (!disconnecting) setDisconnectDialogOpen(false);
        }}
        onConfirm={handleDisconnectConfirm}
        title="Putuskan Koneksi Google Drive?"
        message="Semua admin tidak akan dapat mengunggah atau mengambil backup dari Google Drive hingga dihubungkan kembali. File yang sudah ada di Google Drive tidak akan terhapus."
        confirmText="Ya, Putuskan"
        variant="danger"
      />
    </div>
  );
}
