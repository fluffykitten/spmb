import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { getAdminClient, requireAdminUser } from '../_shared/auth.ts';

const GOOGLE_OAUTH_CLIENT_ID = Deno.env.get('GOOGLE_OAUTH_CLIENT_ID') ?? '';
const GOOGLE_OAUTH_CLIENT_SECRET = Deno.env.get('GOOGLE_OAUTH_CLIENT_SECRET') ?? '';

const DRIVE_SCOPE =
  'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email';
const BACKUP_FOLDER_NAME = 'SPMB Backups';

const GDRIVE_CONFIG_KEYS = [
  'gdrive_refresh_token',
  'gdrive_connected_email',
  'gdrive_folder_id',
  'gdrive_folder_name',
] as const;

interface GDriveConfig {
  refreshToken: string | null;
  connectedEmail: string | null;
  folderId: string | null;
  folderName: string | null;
}

type AdminClient = ReturnType<typeof getAdminClient>;

function asStringOrNull(val: unknown): string | null {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
}

async function getGDriveConfig(adminClient: AdminClient): Promise<GDriveConfig> {
  const { data, error } = await adminClient
    .from('app_config')
    .select('key, value')
    .in('key', [...GDRIVE_CONFIG_KEYS]);

  if (error) {
    throw new Error(`Gagal membaca konfigurasi Google Drive: ${error.message}`);
  }

  const map = new Map<string, unknown>();
  for (const row of data ?? []) {
    map.set(row.key, row.value);
  }

  return {
    refreshToken: asStringOrNull(map.get('gdrive_refresh_token')),
    connectedEmail: asStringOrNull(map.get('gdrive_connected_email')),
    folderId: asStringOrNull(map.get('gdrive_folder_id')),
    folderName: asStringOrNull(map.get('gdrive_folder_name')),
  };
}

async function saveGDriveConfig(
  adminClient: AdminClient,
  entries: Array<{ key: string; value: unknown; description: string }>,
) {
  const { error } = await adminClient
    .from('app_config')
    .upsert(entries, { onConflict: 'key' });

  if (error) {
    throw new Error(`Gagal menyimpan konfigurasi Google Drive: ${error.message}`);
  }
}

function assertOAuthConfigured() {
  if (!GOOGLE_OAUTH_CLIENT_ID || !GOOGLE_OAUTH_CLIENT_SECRET) {
    throw new Error(
      'GOOGLE_OAUTH_CLIENT_ID dan GOOGLE_OAUTH_CLIENT_SECRET belum dikonfigurasi di secrets Supabase Edge Function.',
    );
  }
}

async function refreshAccessToken(refreshToken: string): Promise<string> {
  assertOAuthConfigured();

  const params = new URLSearchParams({
    client_id: GOOGLE_OAUTH_CLIENT_ID,
    client_secret: GOOGLE_OAUTH_CLIENT_SECRET,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    const errMsg = data.error_description || data.error || 'Token Google Drive tidak valid atau kedaluwarsa';
    throw new Error(`Gagal memperbarui akses Google Drive (${errMsg}). Silakan hubungkan ulang Google Drive.`);
  }

  return data.access_token as string;
}

async function ensureBackupFolder(
  accessToken: string,
  adminClient: AdminClient,
  existingFolderId: string | null,
): Promise<string> {
  if (existingFolderId) {
    const checkRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(existingFolderId)}?fields=id,name,trashed`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (checkRes.ok) {
      const folder = await checkRes.json();
      if (folder?.id && !folder.trashed) {
        return folder.id as string;
      }
    }
  }

  const query = `name = '${BACKUP_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name)&spaces=drive`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );

  let folderId: string | null = null;
  if (searchRes.ok) {
    const searchData = await searchRes.json();
    if (Array.isArray(searchData.files) && searchData.files.length > 0) {
      folderId = searchData.files[0].id as string;
    }
  }

  if (!folderId) {
    const createRes = await fetch('https://www.googleapis.com/drive/v3/files?fields=id,name', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: BACKUP_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    });

    const created = await createRes.json().catch(() => ({}));
    if (!createRes.ok || !created.id) {
      throw new Error(created.error?.message || 'Gagal membuat folder backup di Google Drive');
    }
    folderId = created.id as string;
  }

  await saveGDriveConfig(adminClient, [
    { key: 'gdrive_folder_id', value: folderId, description: 'Google Drive SPMB backup folder ID' },
    { key: 'gdrive_folder_name', value: BACKUP_FOLDER_NAME, description: 'Google Drive SPMB backup folder name' },
  ]);

  return folderId;
}

function buildMultipartBody(
  metadata: Record<string, unknown>,
  jsonContent: Uint8Array,
  boundary: string,
): Uint8Array {
  const encoder = new TextEncoder();
  const metaPart = encoder.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
  );
  const mediaHeader = encoder.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
  );
  const footer = encoder.encode(`\r\n--${boundary}--`);

  const body = new Uint8Array(metaPart.length + mediaHeader.length + jsonContent.length + footer.length);
  let offset = 0;
  body.set(metaPart, offset);
  offset += metaPart.length;
  body.set(mediaHeader, offset);
  offset += mediaHeader.length;
  body.set(jsonContent, offset);
  offset += jsonContent.length;
  body.set(footer, offset);
  return body;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const auth = await requireAdminUser(req);
    if (auth.error) {
      return jsonResponse({ error: auth.error }, auth.status);
    }

    const adminClient = getAdminClient();
    const body = await req.json().catch(() => ({}));
    const action = typeof body.action === 'string' ? body.action : '';

    switch (action) {
      case 'status': {
        const cfg = await getGDriveConfig(adminClient);
        return jsonResponse({
          connected: Boolean(cfg.refreshToken),
          email: cfg.connectedEmail,
          folderId: cfg.folderId,
          folderName: cfg.folderName || BACKUP_FOLDER_NAME,
          oauthConfigured: Boolean(GOOGLE_OAUTH_CLIENT_ID && GOOGLE_OAUTH_CLIENT_SECRET),
        });
      }

      case 'auth_url': {
        assertOAuthConfigured();
        const redirectUri = asStringOrNull(body.redirectUri);
        if (!redirectUri) {
          return jsonResponse({ error: 'redirectUri wajib diisi' }, 400);
        }

        const params = new URLSearchParams({
          client_id: GOOGLE_OAUTH_CLIENT_ID,
          redirect_uri: redirectUri,
          response_type: 'code',
          scope: DRIVE_SCOPE,
          access_type: 'offline',
          prompt: 'consent',
          state: 'gdrive_oauth',
        });

        return jsonResponse({
          url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
        });
      }

      case 'exchange_code': {
        assertOAuthConfigured();
        const code = asStringOrNull(body.code);
        const redirectUri = asStringOrNull(body.redirectUri);
        if (!code || !redirectUri) {
          return jsonResponse({ error: 'code dan redirectUri wajib diisi' }, 400);
        }

        const tokenParams = new URLSearchParams({
          code,
          client_id: GOOGLE_OAUTH_CLIENT_ID,
          client_secret: GOOGLE_OAUTH_CLIENT_SECRET,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        });

        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: tokenParams.toString(),
        });

        const tokenData = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenData.access_token) {
          const msg = tokenData.error_description || tokenData.error || 'Gagal menukar kode OAuth Google';
          return jsonResponse({ error: msg }, 400);
        }

        const existingCfg = await getGDriveConfig(adminClient);
        const refreshToken = asStringOrNull(tokenData.refresh_token) || existingCfg.refreshToken;
        if (!refreshToken) {
          return jsonResponse(
            {
              error:
                'Google tidak mengembalikan refresh token. Cabut akses aplikasi di akun Google lalu hubungkan kembali.',
            },
            400,
          );
        }

        let email: string | null = existingCfg.connectedEmail;
        const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        if (userInfoRes.ok) {
          const userInfo = await userInfoRes.json().catch(() => ({}));
          email = asStringOrNull(userInfo.email) || email;
        }

        const folderId = await ensureBackupFolder(
          tokenData.access_token as string,
          adminClient,
          existingCfg.folderId,
        );

        await saveGDriveConfig(adminClient, [
          { key: 'gdrive_refresh_token', value: refreshToken, description: 'Google Drive OAuth refresh token' },
          { key: 'gdrive_connected_email', value: email, description: 'Connected Google Drive account email' },
          { key: 'gdrive_folder_id', value: folderId, description: 'Google Drive SPMB backup folder ID' },
          { key: 'gdrive_folder_name', value: BACKUP_FOLDER_NAME, description: 'Google Drive SPMB backup folder name' },
        ]);

        return jsonResponse({
          connected: true,
          email,
          folderId,
          folderName: BACKUP_FOLDER_NAME,
        });
      }

      case 'disconnect': {
        const cfg = await getGDriveConfig(adminClient);
        if (cfg.refreshToken) {
          await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(cfg.refreshToken)}`, {
            method: 'POST',
          }).catch(() => {});
        }

        const { error: delError } = await adminClient
          .from('app_config')
          .delete()
          .in('key', [...GDRIVE_CONFIG_KEYS]);

        if (delError) {
          return jsonResponse({ error: `Gagal memutuskan koneksi Google Drive: ${delError.message}` }, 500);
        }

        return jsonResponse({ disconnected: true });
      }

      case 'upload': {
        const backupId = asStringOrNull(body.backupId);
        if (!backupId) {
          return jsonResponse({ error: 'backupId wajib diisi' }, 400);
        }

        const cfg = await getGDriveConfig(adminClient);
        if (!cfg.refreshToken) {
          return jsonResponse({ error: 'Google Drive belum dihubungkan. Buka tab Google Drive terlebih dahulu.' }, 400);
        }

        const { data: backup, error: backupErr } = await adminClient
          .from('database_backups')
          .select('*')
          .eq('id', backupId)
          .single();

        if (backupErr || !backup) {
          return jsonResponse({ error: 'Data backup tidak ditemukan' }, 404);
        }
        if (backup.status !== 'completed' || !backup.file_path) {
          return jsonResponse({ error: 'Hanya backup yang berstatus completed dan memiliki file yang dapat diunggah' }, 400);
        }

        const { data: storageBlob, error: downloadErr } = await adminClient.storage
          .from('database-backups')
          .download(backup.file_path);

        if (downloadErr || !storageBlob) {
          return jsonResponse(
            { error: `Gagal mengunduh file backup dari storage: ${downloadErr?.message || 'File hilang'}` },
            500,
          );
        }

        const accessToken = await refreshAccessToken(cfg.refreshToken);
        const folderId = await ensureBackupFolder(accessToken, adminClient, cfg.folderId);

        const safeName = String(backup.name || 'spmb-backup')
          .replace(/[<>:"/\\|?*]+/g, '_')
          .trim();
        const fileName = safeName.toLowerCase().endsWith('.json') ? safeName : `${safeName}.json`;
        const fileBytes = new Uint8Array(await storageBlob.arrayBuffer());

        const boundary = `spmb_drive_${crypto.randomUUID()}`;
        const multipartBody = buildMultipartBody(
          {
            name: fileName,
            parents: [folderId],
            description: backup.description || `SPMB Backup (${backup.backup_type})`,
          },
          fileBytes,
          boundary,
        );

        const uploadRes = await fetch(
          'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,createdTime,webViewLink',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': `multipart/related; boundary=${boundary}`,
            },
            body: multipartBody,
          },
        );

        const uploaded = await uploadRes.json().catch(() => ({}));
        if (!uploadRes.ok || !uploaded.id) {
          return jsonResponse(
            { error: uploaded.error?.message || 'Gagal mengunggah file backup ke Google Drive' },
            502,
          );
        }

        await adminClient
          .from('database_backups')
          .update({ gdrive_file_id: uploaded.id })
          .eq('id', backupId);

        return jsonResponse({ file: uploaded });
      }

      case 'list': {
        const cfg = await getGDriveConfig(adminClient);
        if (!cfg.refreshToken) {
          return jsonResponse({ error: 'Google Drive belum dihubungkan' }, 400);
        }

        const accessToken = await refreshAccessToken(cfg.refreshToken);
        const folderId = await ensureBackupFolder(accessToken, adminClient, cfg.folderId);

        const query = `'${folderId}' in parents and mimeType = 'application/json' and trashed = false`;
        const listRes = await fetch(
          `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&orderBy=createdTime desc&pageSize=50&fields=files(id,name,size,createdTime,modifiedTime,webViewLink)`,
          { headers: { Authorization: `Bearer ${accessToken}` } },
        );

        const listData = await listRes.json().catch(() => ({}));
        if (!listRes.ok) {
          return jsonResponse(
            { error: listData.error?.message || 'Gagal membaca daftar file dari Google Drive' },
            502,
          );
        }

        return jsonResponse({
          files: listData.files ?? [],
          folderId,
          folderName: cfg.folderName || BACKUP_FOLDER_NAME,
        });
      }

      case 'download': {
        const fileId = asStringOrNull(body.fileId);
        if (!fileId) {
          return jsonResponse({ error: 'fileId wajib diisi' }, 400);
        }

        const cfg = await getGDriveConfig(adminClient);
        if (!cfg.refreshToken) {
          return jsonResponse({ error: 'Google Drive belum dihubungkan' }, 400);
        }

        const accessToken = await refreshAccessToken(cfg.refreshToken);

        const metaRes = await fetch(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,trashed`,
          { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        const meta = await metaRes.json().catch(() => ({}));
        if (!metaRes.ok || meta.trashed) {
          return jsonResponse({ error: 'File backup tidak ditemukan atau sudah dihapus di Google Drive' }, 404);
        }

        const mediaRes = await fetch(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
          { headers: { Authorization: `Bearer ${accessToken}` } },
        );

        if (!mediaRes.ok) {
          return jsonResponse({ error: 'Gagal mengunduh isi file backup dari Google Drive' }, 502);
        }

        const rawText = await mediaRes.text();
        let parsed: unknown;
        try {
          parsed = JSON.parse(rawText);
        } catch {
          return jsonResponse({ error: 'Isi file dari Google Drive bukan JSON backup yang valid' }, 400);
        }

        return jsonResponse({
          fileName: meta.name || 'backup.json',
          content: parsed,
        });
      }

      default:
        return jsonResponse({ error: `Aksi tidak dikenal: ${action}` }, 400);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan pada server';
    return jsonResponse({ error: message }, 500);
  }
});
