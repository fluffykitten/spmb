import { supabase } from './supabase';

export interface BackupMetadata {
  id: string;
  name: string;
  description?: string;
  backup_type: 'full' | 'selective';
  tables_included: string[];
  file_path?: string;
  file_size?: number;
  gdrive_file_id?: string | null;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  created_by?: string;
  created_at: string;
  error_message?: string;
}

export interface TableInfo {
  table_name: string;
  row_count: number;
}

export interface BackupData {
  metadata: {
    backup_name: string;
    backup_type: 'full' | 'selective';
    created_at: string;
    version: string;
  };
  tables: {
    [tableName: string]: any[];
  };
}

export interface RestoreProgress {
  table: string;
  processed: number;
  total: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
}

const BACKUP_VERSION = '1.0.0';

const SYSTEM_TABLES = [
  'audit_logs',
  'database_backups',
  'backup_schedules',
];

const TABLE_PK: Record<string, string> = {
  app_config: 'key',
};

const getPrimaryKey = (tableName: string): string => TABLE_PK[tableName] || 'id';

const SENSITIVE_APP_CONFIG_KEYS = new Set([
  'fonnte_api_token',
  'gdrive_refresh_token',
]);

const TABLE_DEPENDENCIES: { [key: string]: string[] } = {
  registration_batches: ['academic_years'],
  applicants: ['profiles', 'academic_years', 'registration_batches'],
  payment_records: ['applicants'],
  payment_history: ['payment_records'],
  letter_number_counters: ['letter_templates'],
  generated_letters: ['applicants', 'letter_templates'],
  document_generations: ['applicants', 'letter_templates'],
  document_downloads: ['applicants', 'applicant_documents'],
  interviewers: ['profiles'],
  interview_sessions: ['academic_years', 'interviewers'],
  interview_slots: ['interview_sessions'],
  interview_bookings: ['applicants', 'interview_sessions', 'interview_slots'],
  interview_evaluations: ['interview_bookings', 'interviewers'],
  interview_requests: ['applicants', 'interviewers'],
  wawancara_question_bank: ['wawancara_criteria'],
  wawancara_interviews: ['applicants', 'academic_years', 'interviewers'],
  wawancara_scores: ['wawancara_interviews', 'wawancara_criteria'],
  wawancara_notes: ['wawancara_interviews'],
  wawancara_ai_analyses: ['wawancara_interviews', 'wawancara_criteria'],
  exams: ['academic_years'],
  exam_questions: ['exams'],
  exam_question_options: ['exam_questions'],
  exam_tokens: ['exams', 'applicants'],
  exam_attempts: ['applicants', 'exams', 'exam_tokens'],
  exam_answers: ['exam_attempts', 'exam_questions'],
  exam_results: ['exam_attempts'],
  exam_proctoring_logs: ['exam_attempts'],
  exam_token_redemptions: ['exam_tokens', 'applicants'],
  exam_token_usage: ['exam_tokens', 'applicants', 'exam_attempts'],
  whatsapp_logs: ['applicants', 'interview_requests'],
  whatsapp_notification_logs: ['applicants'],
  email_logs: ['interview_requests'],
};

export async function getAvailableTables(): Promise<TableInfo[]> {
  console.log('[BackupService] Fetching available tables...');

  try {
    const { data, error } = await supabase.rpc('get_user_tables_info');

    if (error) {
      console.error('[BackupService] Error fetching tables:', error);
      const tables = await getTablesFromSchema();
      return tables;
    }

    const filteredTables = (data || []).filter(
      (table: TableInfo) => !SYSTEM_TABLES.includes(table.table_name)
    );

    console.log(`[BackupService] Found ${filteredTables.length} tables`);
    return filteredTables;
  } catch (err) {
    console.error('[BackupService] Exception fetching tables:', err);
    const tables = await getTablesFromSchema();
    return tables;
  }
}

async function getTablesFromSchema(): Promise<TableInfo[]> {
  const commonTables = [
    'profiles',
    'applicants',
    'letter_templates',
    'generated_letters',
    'form_schemas',
    'app_config',
    'slideshow_images',
    'letter_number_counters',
    'applicant_documents',
    'document_generations',
    'interview_requests',
    'interview_sessions',
    'interview_bookings',
    'interviewers',
    'exams',
    'exam_questions',
    'exam_attempts',
    'exam_results',
    'exam_tokens',
    'whatsapp_templates',
    'whatsapp_logs',
    'payment_records',
    'payment_history',
    'registration_batches',
    'registration_counters',
  ];

  const tables: TableInfo[] = [];

  for (const tableName of commonTables) {
    try {
      const { count, error } = await supabase
        .from(tableName)
        .select('*', { count: 'exact', head: true });

      if (!error) {
        tables.push({
          table_name: tableName,
          row_count: count || 0,
        });
      }
    } catch (err) {
      console.log(`[BackupService] Table ${tableName} not accessible or doesn't exist`);
    }
  }

  return tables;
}

async function fetchAllRowsPaginated(tableName: string): Promise<any[]> {
  const PAGE_SIZE = 1000;
  const allRows: any[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from(tableName)
      .select('*')
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      throw error;
    }

    const page = data || [];
    allRows.push(...page);

    if (page.length < PAGE_SIZE) {
      break;
    }
    from += PAGE_SIZE;
  }

  return allRows;
}

export async function createBackup(
  name: string,
  description: string,
  backupType: 'full' | 'selective',
  selectedTables: string[],
  onProgress?: (progress: { table: string; current: number; total: number }) => void
): Promise<{ success: boolean; backupId?: string; error?: string }> {
  console.log(`[BackupService] Creating ${backupType} backup: ${name}`);
  console.log('[BackupService] Tables to backup:', selectedTables);

  let createdBackupId: string | null = null;

  try {
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) {
      throw new Error('User not authenticated');
    }

    const { data: backupRecord, error: createError } = await supabase
      .from('database_backups')
      .insert({
        name,
        description,
        backup_type: backupType,
        tables_included: selectedTables,
        status: 'processing',
        created_by: user.user.id,
      })
      .select()
      .single();

    if (createError) {
      console.error('[BackupService] Error creating backup record:', createError);
      throw createError;
    }

    createdBackupId = backupRecord.id;
    console.log('[BackupService] Backup record created:', backupRecord.id);

    const backupData: BackupData = {
      metadata: {
        backup_name: name,
        backup_type: backupType,
        created_at: new Date().toISOString(),
        version: BACKUP_VERSION,
      },
      tables: {},
    };

    const sortedTables = sortTablesByDependency(selectedTables);
    console.log('[BackupService] Table export order:', sortedTables);

    for (let i = 0; i < sortedTables.length; i++) {
      const tableName = sortedTables[i];
      console.log(`[BackupService] Exporting table ${i + 1}/${sortedTables.length}: ${tableName}`);

      if (onProgress) {
        onProgress({
          table: tableName,
          current: i + 1,
          total: sortedTables.length,
        });
      }

      const rawRows = await fetchAllRowsPaginated(tableName);
      backupData.tables[tableName] =
        tableName === 'app_config'
          ? rawRows.filter((row: any) => !SENSITIVE_APP_CONFIG_KEYS.has(row.key))
          : rawRows;
      console.log(`[BackupService] Exported ${backupData.tables[tableName].length} rows from ${tableName}`);
    }

    const backupJSON = JSON.stringify(backupData, null, 2);
    const backupBlob = new Blob([backupJSON], { type: 'application/json' });
    const fileName = `backup_${backupRecord.id}_${Date.now()}.json`;

    console.log(`[BackupService] Uploading backup file: ${fileName} (${backupBlob.size} bytes)`);

    const { error: uploadError } = await supabase.storage
      .from('database-backups')
      .upload(fileName, backupBlob, {
        contentType: 'application/json',
        upsert: false,
      });

    if (uploadError) {
      console.error('[BackupService] Error uploading backup file:', uploadError);
      throw uploadError;
    }

    console.log('[BackupService] Backup file uploaded successfully');

    const { error: updateError } = await supabase
      .from('database_backups')
      .update({
        status: 'completed',
        file_path: fileName,
        file_size: backupBlob.size,
      })
      .eq('id', backupRecord.id);

    if (updateError) {
      console.error('[BackupService] Error updating backup record:', updateError);
    }

    console.log('[BackupService] Backup completed successfully');

    return { success: true, backupId: backupRecord.id };
  } catch (error: any) {
    console.error('[BackupService] Backup failed:', error);
    const errMsg = error?.message || 'Failed to create backup';

    if (createdBackupId) {
      await supabase
        .from('database_backups')
        .update({
          status: 'failed',
          error_message: errMsg,
        })
        .eq('id', createdBackupId);
    }

    return {
      success: false,
      error: errMsg,
    };
  }
}

export async function getBackupList(): Promise<BackupMetadata[]> {
  console.log('[BackupService] Fetching backup list...');

  const { data, error } = await supabase
    .from('database_backups')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[BackupService] Error fetching backups:', error);
    throw error;
  }

  console.log(`[BackupService] Found ${(data || []).length} backups`);
  return data || [];
}

export async function downloadBackup(backupId: string): Promise<Blob | null> {
  console.log(`[BackupService] Downloading backup: ${backupId}`);

  const { data: backup, error: fetchError } = await supabase
    .from('database_backups')
    .select('file_path')
    .eq('id', backupId)
    .single();

  if (fetchError || !backup?.file_path) {
    console.error('[BackupService] Error fetching backup metadata:', fetchError);
    return null;
  }

  const { data, error } = await supabase.storage
    .from('database-backups')
    .download(backup.file_path);

  if (error) {
    console.error('[BackupService] Error downloading backup file:', error);
    return null;
  }

  console.log('[BackupService] Backup downloaded successfully');
  return data;
}

export async function deleteBackup(backupId: string): Promise<boolean> {
  console.log(`[BackupService] Deleting backup: ${backupId}`);

  const { data: backup, error: fetchError } = await supabase
    .from('database_backups')
    .select('file_path')
    .eq('id', backupId)
    .single();

  if (fetchError) {
    console.error('[BackupService] Error fetching backup:', fetchError);
    return false;
  }

  if (backup?.file_path) {
    const { error: storageError } = await supabase.storage
      .from('database-backups')
      .remove([backup.file_path]);

    if (storageError) {
      console.error('[BackupService] Error deleting backup file from storage:', storageError);
    }
  }

  const { error: deleteError } = await supabase
    .from('database_backups')
    .delete()
    .eq('id', backupId);

  if (deleteError) {
    console.error('[BackupService] Error deleting backup record:', deleteError);
    return false;
  }

  console.log('[BackupService] Backup deleted successfully');
  return true;
}

export async function validateBackupFile(file: File): Promise<{
  valid: boolean;
  error?: string;
  data?: BackupData;
}> {
  console.log('[BackupService] Validating backup file...');

  try {
    const text = await file.text();
    const data = JSON.parse(text) as BackupData;

    if (!data.metadata || !data.tables) {
      return {
        valid: false,
        error: 'Invalid backup file format: missing metadata or tables',
      };
    }

    if (!data.metadata.backup_name || !data.metadata.created_at) {
      return {
        valid: false,
        error: 'Invalid backup metadata',
      };
    }

    console.log('[BackupService] Backup file is valid');
    console.log(`[BackupService] Backup contains ${Object.keys(data.tables).length} tables`);

    return { valid: true, data };
  } catch (error: any) {
    console.error('[BackupService] Error validating backup file:', error);
    return {
      valid: false,
      error: `Invalid JSON file: ${error.message}`,
    };
  }
}

export async function restoreBackup(
  backupData: BackupData,
  options: {
    conflictResolution: 'overwrite' | 'skip' | 'merge';
    createBackupBeforeRestore: boolean;
  },
  onProgress?: (progress: RestoreProgress) => void
): Promise<{ success: boolean; error?: string; restoredTables?: string[] }> {
  console.log('[BackupService] Starting restore operation...');
  console.log('[BackupService] Conflict resolution:', options.conflictResolution);
  console.log('[BackupService] Create backup before restore:', options.createBackupBeforeRestore);

  try {
    const { data: userRes } = await supabase.auth.getUser();
    const currentUserId = userRes.user?.id;
    if (!currentUserId) {
      throw new Error('User not authenticated');
    }

    if (options.createBackupBeforeRestore) {
      console.log('[BackupService] Creating safety backup...');
      const tables = Object.keys(backupData.tables);
      const safetyBackup = await createBackup(
        `Pre-Restore Backup ${new Date().toLocaleString()}`,
        'Automatic backup created before restore operation',
        'selective',
        tables
      );

      if (!safetyBackup.success) {
        return {
          success: false,
          error: 'Failed to create safety backup before restore',
        };
      }
      console.log('[BackupService] Safety backup created:', safetyBackup.backupId);
    }

    const tablesToRestore = Object.keys(backupData.tables);
    const sortedTables = sortTablesByDependency(tablesToRestore);
    const restoredTables: string[] = [];

    console.log('[BackupService] Table restore order:', sortedTables);

    // Clear child tables first (reverse dependency order) when overwriting, preserving the current admin's profile
    if (options.conflictResolution === 'overwrite') {
      const reverseOrder = [...sortedTables].reverse();
      for (const tableName of reverseOrder) {
        const pk = getPrimaryKey(tableName);
        let deleteQuery = supabase.from(tableName).delete().not(pk, 'is', null);

        if (tableName === 'profiles') {
          deleteQuery = deleteQuery.neq('user_id', currentUserId);
        }

        const { error: deleteError } = await deleteQuery;
        if (deleteError) {
          console.error(`[BackupService] Error clearing ${tableName}:`, deleteError);
          throw new Error(`Failed to clear table ${tableName}: ${deleteError.message}`);
        }
      }
    }

    for (let i = 0; i < sortedTables.length; i++) {
      const tableName = sortedTables[i];
      const rows = Array.isArray(backupData.tables[tableName]) ? backupData.tables[tableName] : [];
      const pk = getPrimaryKey(tableName);

      console.log(`[BackupService] Restoring table ${i + 1}/${sortedTables.length}: ${tableName} (${rows.length} rows)`);

      if (onProgress) {
        onProgress({
          table: tableName,
          processed: 0,
          total: rows.length,
          status: 'processing',
        });
      }

      try {
        if (rows.length > 0) {
          const BATCH_SIZE = 100;
          for (let j = 0; j < rows.length; j += BATCH_SIZE) {
            const rawBatch = rows.slice(j, Math.min(j + BATCH_SIZE, rows.length));
            const batch =
              tableName === 'app_config'
                ? rawBatch.filter((row: any) => !SENSITIVE_APP_CONFIG_KEYS.has(row.key))
                : rawBatch;

            if (batch.length > 0) {
              const { error: insertError } = await supabase
                .from(tableName)
                .upsert(batch, {
                  onConflict: pk,
                  ignoreDuplicates: options.conflictResolution === 'skip',
                });

              if (insertError) {
                console.error(`[BackupService] Error inserting batch into ${tableName}:`, insertError);

                if (onProgress) {
                  onProgress({
                    table: tableName,
                    processed: j + rawBatch.length,
                    total: rows.length,
                    status: 'failed',
                  });
                }

                throw insertError;
              }
            }

            if (onProgress) {
              onProgress({
                table: tableName,
                processed: Math.min(j + BATCH_SIZE, rows.length),
                total: rows.length,
                status: 'processing',
              });
            }
          }
        }

        if (onProgress) {
          onProgress({
            table: tableName,
            processed: rows.length,
            total: rows.length,
            status: 'completed',
          });
        }

        restoredTables.push(tableName);
        console.log(`[BackupService] Table ${tableName} restored successfully`);
      } catch (error: any) {
        console.error(`[BackupService] Error restoring table ${tableName}:`, error);

        if (onProgress) {
          onProgress({
            table: tableName,
            processed: 0,
            total: rows.length,
            status: 'failed',
          });
        }

        throw error;
      }
    }

    console.log('[BackupService] Restore completed successfully');
    return { success: true, restoredTables };
  } catch (error: any) {
    console.error('[BackupService] Restore failed:', error);
    return {
      success: false,
      error: error.message || 'Failed to restore backup',
    };
  }
}

function sortTablesByDependency(tables: string[]): string[] {
  const sorted: string[] = [];
  const visited = new Set<string>();

  function visit(table: string) {
    if (visited.has(table)) return;
    visited.add(table);

    const dependencies = TABLE_DEPENDENCIES[table] || [];
    for (const dep of dependencies) {
      if (tables.includes(dep)) {
        visit(dep);
      }
    }

    sorted.push(table);
  }

  for (const table of tables) {
    visit(table);
  }

  return sorted;
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
}
