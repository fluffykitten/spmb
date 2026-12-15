import { supabase } from './supabase';
import { BackupData } from './backupService';

export interface GDriveStatus {
  connected: boolean;
  email: string | null;
  folderId: string | null;
  folderName: string;
  oauthConfigured: boolean;
}

export interface GDriveFile {
  id: string;
  name: string;
  size?: string;
  createdTime?: string;
  modifiedTime?: string;
  webViewLink?: string;
}

async function invokeGDrive<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('gdrive-backup', {
    body,
  });

  if (error) {
    let message = error.message || 'Gagal menghubungi layanan Google Drive';
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const parsed = await ctx.json();
        if (parsed?.error) {
          message = parsed.error;
        }
      } catch {
        // Ignore JSON parse fallback errors
      }
    }
    throw new Error(message);
  }

  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String(data.error));
  }

  return data as T;
}

export async function getGDriveStatus(): Promise<GDriveStatus> {
  return invokeGDrive<GDriveStatus>({ action: 'status' });
}

export async function getGDriveAuthUrl(redirectUri: string): Promise<string> {
  const res = await invokeGDrive<{ url: string }>({
    action: 'auth_url',
    redirectUri,
  });
  return res.url;
}

export async function exchangeGDriveCode(
  code: string,
  redirectUri: string,
): Promise<{
  connected: boolean;
  email: string | null;
  folderId: string | null;
  folderName: string;
}> {
  return invokeGDrive({
    action: 'exchange_code',
    code,
    redirectUri,
  });
}

export async function disconnectGDrive(): Promise<void> {
  await invokeGDrive<{ disconnected: boolean }>({ action: 'disconnect' });
}

export async function uploadBackupToGDrive(backupId: string): Promise<GDriveFile> {
  const res = await invokeGDrive<{ file: GDriveFile }>({
    action: 'upload',
    backupId,
  });
  return res.file;
}

export async function listGDriveBackups(): Promise<{
  files: GDriveFile[];
  folderId: string | null;
  folderName: string;
}> {
  return invokeGDrive({ action: 'list' });
}

export async function downloadGDriveBackup(fileId: string): Promise<{
  fileName: string;
  content: BackupData;
}> {
  return invokeGDrive({
    action: 'download',
    fileId,
  });
}
