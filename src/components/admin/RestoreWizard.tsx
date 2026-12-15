import { useState } from 'react';
import { Upload, FileCheck, AlertTriangle, RefreshCw, CheckCircle2, XCircle, Loader2, Cloud, HardDrive } from 'lucide-react';
import { useDropzone } from 'react-dropzone';
import { validateBackupFile, restoreBackup, formatFileSize, type BackupData, type RestoreProgress } from '../../lib/backupService';
import {
  downloadGDriveBackup,
  getGDriveStatus,
  listGDriveBackups,
  type GDriveFile,
} from '../../lib/gdriveBackup';
import { ConfirmDialog } from '../shared/ConfirmDialog';

export default function RestoreWizard() {
  const [sourceMode, setSourceMode] = useState<'local' | 'gdrive'>('local');
  const [file, setFile] = useState<File | null>(null);
  const [backupData, setBackupData] = useState<BackupData | null>(null);
  const [validating, setValidating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [gdriveConnected, setGdriveConnected] = useState<boolean | null>(null);
  const [gdriveFiles, setGdriveFiles] = useState<GDriveFile[]>([]);
  const [gdriveFolderName, setGdriveFolderName] = useState<string>('SPMB Backups');
  const [gdriveLoading, setGdriveLoading] = useState(false);
  const [gdriveDownloadingId, setGdriveDownloadingId] = useState<string | null>(null);
  const [gdriveError, setGdriveError] = useState<string | null>(null);
  const [conflictResolution, setConflictResolution] = useState<'overwrite' | 'skip' | 'merge'>('merge');
  const [createSafetyBackup, setCreateSafetyBackup] = useState(true);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<RestoreProgress[]>([]);
  const [restoreComplete, setRestoreComplete] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: {
      'application/json': ['.json'],
    },
    multiple: false,
    onDrop: async (acceptedFiles) => {
      if (acceptedFiles.length > 0) {
        const uploadedFile = acceptedFiles[0];
        setFile(uploadedFile);
        setValidationError(null);
        setBackupData(null);
        setRestoreComplete(false);
        setRestoreError(null);

        setValidating(true);
        const result = await validateBackupFile(uploadedFile);
        setValidating(false);

        if (result.valid && result.data) {
          setBackupData(result.data);
        } else {
          setValidationError(result.error || 'Invalid backup file');
        }
      }
    },
  });

  const handleRestore = () => {
    setConfirmDialogOpen(true);
  };

  const handleRestoreConfirm = async () => {
    if (!backupData) return;

    setConfirmDialogOpen(false);
    setRestoring(true);
    setRestoreError(null);
    setRestoreProgress([]);
    setRestoreComplete(false);

    const result = await restoreBackup(
      backupData,
      {
        conflictResolution,
        createBackupBeforeRestore: createSafetyBackup,
      },
      (progress) => {
        setRestoreProgress((prev) => {
          const existing = prev.find((p) => p.table === progress.table);
          if (existing) {
            return prev.map((p) => (p.table === progress.table ? progress : p));
          }
          return [...prev, progress];
        });
      }
    );

    setRestoring(false);

    if (result.success) {
      setRestoreComplete(true);
    } else {
      setRestoreError(result.error || 'Failed to restore backup');
    }
  };

  const loadDriveFiles = async () => {
    setGdriveLoading(true);
    setGdriveError(null);
    try {
      const status = await getGDriveStatus();
      setGdriveConnected(status.connected);
      if (!status.connected) {
        setGdriveFiles([]);
        return;
      }
      const res = await listGDriveBackups();
      setGdriveFiles(res.files);
      setGdriveFolderName(res.folderName || 'SPMB Backups');
    } catch (err: any) {
      setGdriveError(err.message || 'Gagal memuat file backup dari Google Drive');
    } finally {
      setGdriveLoading(false);
    }
  };

  const handleSourceModeChange = (mode: 'local' | 'gdrive') => {
    setSourceMode(mode);
    if (mode === 'gdrive') {
      loadDriveFiles();
    }
  };

  const handleSelectDriveFile = async (driveFile: GDriveFile) => {
    setGdriveDownloadingId(driveFile.id);
    setGdriveError(null);
    setValidationError(null);
    setBackupData(null);
    setRestoreComplete(false);
    setRestoreError(null);

    try {
      const res = await downloadGDriveBackup(driveFile.id);
      const blob = new Blob([JSON.stringify(res.content)], { type: 'application/json' });
      const syntheticFile = new File([blob], res.fileName || driveFile.name, {
        type: 'application/json',
      });
      setFile(syntheticFile);
      setValidating(true);
      const validated = await validateBackupFile(syntheticFile);
      setValidating(false);

      if (validated.valid && validated.data) {
        setBackupData(validated.data);
      } else {
        setValidationError(validated.error || 'File backup dari Google Drive tidak valid');
      }
    } catch (err: any) {
      setValidating(false);
      setGdriveError(err.message || 'Gagal mengunduh file backup dari Google Drive');
    } finally {
      setGdriveDownloadingId(null);
    }
  };

  const handleReset = () => {
    setFile(null);
    setBackupData(null);
    setValidationError(null);
    setRestoreProgress([]);
    setRestoreComplete(false);
    setRestoreError(null);
  };

  const getProgressStatus = (progress: RestoreProgress) => {
    if (progress.status === 'completed') {
      return <CheckCircle2 className="w-5 h-5 text-green-600" />;
    } else if (progress.status === 'failed') {
      return <XCircle className="w-5 h-5 text-red-600" />;
    } else if (progress.status === 'processing') {
      return <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />;
    }
    return <div className="w-5 h-5 rounded-full border-2 border-gray-300" />;
  };

  return (
    <div className="space-y-6">
      {!restoring && !restoreComplete && (
        <div className="bg-white rounded-lg shadow-sm p-6 border border-gray-200">
          <div className="flex items-start gap-3 mb-6">
            <AlertTriangle className="w-6 h-6 text-orange-600 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="text-lg font-semibold text-gray-900">Important Warning</h3>
              <p className="text-sm text-gray-600 mt-2">
                Restoring a backup will modify your database. Make sure you understand the implications:
              </p>
              <ul className="list-disc list-inside text-sm text-gray-600 mt-2 space-y-1 ml-4">
                <li>Existing data may be overwritten or modified</li>
                <li>This operation cannot be easily undone</li>
                <li>Consider creating a safety backup before proceeding</li>
                <li>Ensure the backup file is from a trusted source</li>
                <li>
                  JSON backups include <code className="bg-gray-100 px-1 rounded">public.*</code> data only (Auth login accounts and secret API tokens like <code className="bg-gray-100 px-1 rounded">fonnte_api_token</code> are excluded). Restoring into the same Supabase project preserves user links; restoring into a brand-new project requires matching Auth users.
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {!file && !restoring && !restoreComplete && (
        <div className="bg-white rounded-lg shadow-sm p-6 border border-gray-200 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h2 className="text-xl font-semibold text-gray-900">Pilih Sumber File Backup</h2>
            <div className="inline-flex rounded-lg border border-gray-200 p-1 bg-gray-50">
              <button
                type="button"
                onClick={() => handleSourceModeChange('local')}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  sourceMode === 'local'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <HardDrive className="w-4 h-4" />
                Upload File Lokal
              </button>
              <button
                type="button"
                onClick={() => handleSourceModeChange('gdrive')}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  sourceMode === 'gdrive'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Cloud className="w-4 h-4" />
                Ambil dari Google Drive
              </button>
            </div>
          </div>

          {sourceMode === 'local' ? (
            <div
              {...getRootProps()}
              className={`
                border-2 border-dashed rounded-lg p-12 text-center cursor-pointer transition-all
                ${isDragActive
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-gray-300 hover:border-gray-400 hover:bg-gray-50'
                }
              `}
            >
              <input {...getInputProps()} />
              <Upload className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <p className="text-lg text-gray-700 font-medium mb-2">
                {isDragActive ? 'Drop your backup file here' : 'Drop backup file here or click to browse'}
              </p>
              <p className="text-sm text-gray-500">
                Accepts JSON backup files only
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-gray-600">
                  Menampilkan file backup dari folder Google Drive{' '}
                  <span className="font-medium text-gray-900">{gdriveFolderName}</span>
                </p>
                <button
                  type="button"
                  onClick={loadDriveFiles}
                  disabled={gdriveLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm text-blue-600 hover:bg-blue-50 rounded-lg transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${gdriveLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {gdriveError && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
                  {gdriveError}
                </div>
              )}

              {gdriveLoading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-gray-600 text-sm">
                  <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                  Memuat daftar backup dari Google Drive...
                </div>
              ) : gdriveConnected === false ? (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-800">
                  Google Drive belum dihubungkan. Buka tab <strong>Google Drive</strong> terlebih
                  dahulu untuk menghubungkan 1 akun Google sekolah.
                </div>
              ) : gdriveFiles.length === 0 ? (
                <div className="text-center py-10 border border-dashed border-gray-300 rounded-lg text-sm text-gray-500">
                  Belum ada file backup JSON di folder Google Drive ({gdriveFolderName}).
                </div>
              ) : (
                <div className="divide-y divide-gray-200 border border-gray-200 rounded-lg overflow-hidden">
                  {gdriveFiles.map((driveFile) => (
                    <div
                      key={driveFile.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 hover:bg-gray-50"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900 truncate">{driveFile.name}</p>
                        <p className="text-xs text-gray-500 mt-1">
                          {driveFile.size ? `${formatFileSize(Number(driveFile.size))} • ` : ''}
                          {driveFile.createdTime
                            ? new Date(driveFile.createdTime).toLocaleString()
                            : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSelectDriveFile(driveFile)}
                        disabled={gdriveDownloadingId !== null}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 flex-shrink-0"
                      >
                        {gdriveDownloadingId === driveFile.id ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Mengunduh...
                          </>
                        ) : (
                          'Pilih untuk Restore'
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {validating && (
        <div className="bg-white rounded-lg shadow-sm p-6 border border-gray-200">
          <div className="flex items-center justify-center gap-3 py-8">
            <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
            <span className="text-gray-700">Validating backup file...</span>
          </div>
        </div>
      )}

      {validationError && (
        <div className="bg-red-50 rounded-lg p-4 border border-red-200">
          <div className="flex items-start gap-3">
            <XCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h4 className="font-medium text-red-900">Validation Failed</h4>
              <p className="text-sm text-red-700 mt-1">{validationError}</p>
              <button
                onClick={handleReset}
                className="mt-3 text-sm text-red-600 hover:text-red-700 font-medium"
              >
                Try another file
              </button>
            </div>
          </div>
        </div>
      )}

      {backupData && !restoring && !restoreComplete && (
        <>
          <div className="bg-white rounded-lg shadow-sm p-6 border border-gray-200">
            <div className="flex items-start gap-3 mb-6">
              <FileCheck className="w-6 h-6 text-green-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-gray-900">Backup File Validated</h3>
                <div className="mt-4 grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-sm text-gray-600">Backup Name:</span>
                    <p className="font-medium text-gray-900">{backupData.metadata.backup_name}</p>
                  </div>
                  <div>
                    <span className="text-sm text-gray-600">Created:</span>
                    <p className="font-medium text-gray-900">
                      {new Date(backupData.metadata.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <span className="text-sm text-gray-600">Type:</span>
                    <p className="font-medium text-gray-900 capitalize">{backupData.metadata.backup_type}</p>
                  </div>
                  <div>
                    <span className="text-sm text-gray-600">Tables:</span>
                    <p className="font-medium text-gray-900">{Object.keys(backupData.tables).length} tables</p>
                  </div>
                </div>

                <div className="mt-4">
                  <span className="text-sm text-gray-600 block mb-2">Tables to restore:</span>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(backupData.tables).map(([tableName, rows]) => (
                      <span
                        key={tableName}
                        className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800"
                      >
                        {tableName} ({rows.length} rows)
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm p-6 border border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Restore Options</h3>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Conflict Resolution
                </label>
                <div className="space-y-2">
                  <label className="flex items-start">
                    <input
                      type="radio"
                      value="overwrite"
                      checked={conflictResolution === 'overwrite'}
                      onChange={(e) => setConflictResolution(e.target.value as 'overwrite')}
                      className="mt-1 mr-3"
                    />
                    <div>
                      <div className="font-medium text-sm text-gray-900">Overwrite</div>
                      <div className="text-xs text-gray-600">
                        Delete all existing data in the tables before restoring
                      </div>
                    </div>
                  </label>
                  <label className="flex items-start">
                    <input
                      type="radio"
                      value="merge"
                      checked={conflictResolution === 'merge'}
                      onChange={(e) => setConflictResolution(e.target.value as 'merge')}
                      className="mt-1 mr-3"
                    />
                    <div>
                      <div className="font-medium text-sm text-gray-900">Merge</div>
                      <div className="text-xs text-gray-600">
                        Update existing records and insert new ones (recommended)
                      </div>
                    </div>
                  </label>
                  <label className="flex items-start">
                    <input
                      type="radio"
                      value="skip"
                      checked={conflictResolution === 'skip'}
                      onChange={(e) => setConflictResolution(e.target.value as 'skip')}
                      className="mt-1 mr-3"
                    />
                    <div>
                      <div className="font-medium text-sm text-gray-900">Skip</div>
                      <div className="text-xs text-gray-600">
                        Only insert new records, skip existing ones
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              <div className="pt-4 border-t border-gray-200">
                <label className="flex items-start">
                  <input
                    type="checkbox"
                    checked={createSafetyBackup}
                    onChange={(e) => setCreateSafetyBackup(e.target.checked)}
                    className="mt-1 mr-3"
                  />
                  <div>
                    <div className="font-medium text-sm text-gray-900">
                      Create safety backup before restore
                    </div>
                    <div className="text-xs text-gray-600">
                      Automatically backup current data before restoring (highly recommended)
                    </div>
                  </div>
                </label>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button
              onClick={handleReset}
              className="px-6 py-2.5 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleRestore}
              className="px-6 py-2.5 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Restore Backup
            </button>
          </div>
        </>
      )}

      {restoring && (
        <div className="bg-white rounded-lg shadow-sm p-6 border border-gray-200">
          <div className="flex items-center gap-3 mb-6">
            <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
            <h3 className="text-lg font-semibold text-gray-900">Restoring Backup...</h3>
          </div>

          <div className="space-y-3">
            {restoreProgress.map((progress) => (
              <div key={progress.table} className="flex items-center gap-3">
                {getProgressStatus(progress)}
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-medium text-gray-900">{progress.table}</span>
                    <span className="text-xs text-gray-600">
                      {progress.processed} / {progress.total} rows
                    </span>
                  </div>
                  <div className="bg-gray-200 rounded-full h-2 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        progress.status === 'completed'
                          ? 'bg-green-600'
                          : progress.status === 'failed'
                          ? 'bg-red-600'
                          : 'bg-blue-600'
                      }`}
                      style={{ width: `${(progress.processed / progress.total) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {restoreComplete && (
        <div className="bg-green-50 rounded-lg p-6 border border-green-200">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-green-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-green-900">Restore Completed Successfully</h3>
              <p className="text-sm text-green-700 mt-2">
                Your database has been restored from the backup file. All tables have been updated.
              </p>
              <button
                onClick={handleReset}
                className="mt-4 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
              >
                Restore Another Backup
              </button>
            </div>
          </div>
        </div>
      )}

      {restoreError && (
        <div className="bg-red-50 rounded-lg p-6 border border-red-200">
          <div className="flex items-start gap-3">
            <XCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-red-900">Restore Failed</h3>
              <p className="text-sm text-red-700 mt-2">{restoreError}</p>
              <button
                onClick={handleReset}
                className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
              >
                Try Again
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmDialogOpen}
        onClose={() => setConfirmDialogOpen(false)}
        onConfirm={handleRestoreConfirm}
        title="Confirm Database Restore"
        message={`Are you sure you want to restore the backup "${backupData?.metadata.backup_name}"? This will ${
          conflictResolution === 'overwrite' ? 'DELETE and replace' : 'modify'
        } your current database data.`}
        confirmText="Yes, Restore Backup"
        variant="warning"
      />
    </div>
  );
}
