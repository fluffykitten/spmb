import React, { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { FormBuilder as FormBuilderComponent } from '../../components/admin/FormBuilder';
import { FormField, defaultFormSchema } from '../../lib/defaultFormSchema';
import { Save, Upload, Download, RotateCcw, Edit3, FileCode, AlertCircle, CheckCircle } from 'lucide-react';
import { FIELD_NAMES } from '../../lib/fieldConstants';

const ALLOWED_FIELD_TYPES = new Set<FormField['type']>([
  'text',
  'email',
  'number',
  'textarea',
  'select',
  'date',
  'tel',
  'radio',
  'image',
  'separator'
]);

const validateImportedSchema = (raw: unknown): raw is FormField[] => {
  if (!Array.isArray(raw) || raw.length === 0) return false;
  const seenNames = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') return false;
    const f = item as Record<string, unknown>;
    if (typeof f.name !== 'string' || !f.name.trim()) return false;
    if (typeof f.label !== 'string' || !f.label.trim()) return false;
    if (typeof f.type !== 'string' || !ALLOWED_FIELD_TYPES.has(f.type as FormField['type'])) {
      return false;
    }
    if (seenNames.has(f.name.trim())) return false;
    seenNames.add(f.name.trim());
  }
  return true;
};

export const FormBuilderPage: React.FC = () => {
  const [formSchema, setFormSchema] = useState<FormField[]>(defaultFormSchema);
  const [schemaResetKey, setSchemaResetKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchFormSchema();
  }, []);

  useEffect(() => {
    if (!hasChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasChanges]);

  const fetchFormSchema = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const { data, error } = await supabase
        .from('form_schemas')
        .select('*')
        .eq('name', 'application_form')
        .eq('is_active', true)
        .maybeSingle();

      if (error) throw error;

      if (data && data.fields) {
        setFormSchema(data.fields as FormField[]);
        setLastSaved(new Date(data.updated_at));
        setSchemaResetKey((k) => k + 1);
      }
    } catch (error) {
      console.error('Error fetching form schema:', error);
      setErrorMsg(
        'Gagal memuat form schema dari database: ' +
          (error as Error).message +
          '. Jangan simpan sebelum data berhasil dimuat ulang agar schema aktif tidak tertimpa.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (schema: FormField[]) => {
    setErrorMsg(null);
    setSuccessMsg(null);

    for (const field of schema) {
      if (field.validation?.pattern) {
        try {
          new RegExp(field.validation.pattern);
        } catch {
          setErrorMsg(
            `Pola validasi (Regex) pada field "${field.label}" (${field.name}) tidak valid. Perbaiki sebelum menyimpan.`
          );
          return;
        }
      }
    }

    try {
      setSaving(true);

      const { data: existing, error: fetchError } = await supabase
        .from('form_schemas')
        .select('id, version')
        .eq('name', 'application_form')
        .eq('is_active', true)
        .maybeSingle();

      if (fetchError) throw fetchError;

      if (existing) {
        const { error: updateError } = await supabase
          .from('form_schemas')
          .update({
            fields: schema,
            version: (existing.version || 1) + 1,
            updated_at: new Date().toISOString()
          })
          .eq('id', existing.id);

        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await supabase
          .from('form_schemas')
          .insert({
            name: 'application_form',
            fields: schema,
            is_active: true,
            version: 1
          });

        if (insertError) throw insertError;
      }

      setFormSchema(schema);
      setHasChanges(false);
      setLastSaved(new Date());
      setSuccessMsg('Form schema berhasil disimpan!');
    } catch (error) {
      console.error('Error saving form schema:', error);
      setErrorMsg('Gagal menyimpan form schema: ' + (error as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const dataStr = JSON.stringify(formSchema, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `form-schema-${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e: any) => {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const schema = JSON.parse(event.target?.result as string);
          if (validateImportedSchema(schema)) {
            setFormSchema(schema);
            setSchemaResetKey((k) => k + 1);
            setHasChanges(true);
            setErrorMsg(null);
            setSuccessMsg('Schema berhasil diimport! Klik "Simpan Sekarang" untuk menyimpan ke database.');
          } else {
            setErrorMsg('Format file schema tidak valid atau terdapat nama field duplikat.');
          }
        } catch (error) {
          setErrorMsg('Gagal membaca file import: ' + (error as Error).message);
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  const handleReset = async () => {
    if (!confirm('Reset ke default schema? Perubahan yang belum disimpan akan hilang.')) return;
    setFormSchema(defaultFormSchema.map((f) => ({ ...f })));
    setSchemaResetKey((k) => k + 1);
    setHasChanges(true);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-slate-600">Memuat form builder...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Form Builder</h2>
          <p className="text-slate-600 mt-1">
            Buat dan kelola form pendaftaran siswa secara visual
          </p>
          {lastSaved && (
            <p className="text-sm text-slate-500 mt-2">
              Terakhir disimpan: {lastSaved.toLocaleString('id-ID')}
            </p>
          )}
        </div>

        <div className="flex gap-2">
          <button
            onClick={handleExport}
            className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors flex items-center gap-2"
          >
            <Download className="h-4 w-4" />
            Export
          </button>
          <button
            onClick={handleImport}
            className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors flex items-center gap-2"
          >
            <Upload className="h-4 w-4" />
            Import
          </button>
          <button
            onClick={handleReset}
            className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors flex items-center gap-2"
          >
            <RotateCcw className="h-4 w-4" />
            Reset
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-800">{errorMsg}</p>
          </div>
          <button
            type="button"
            onClick={fetchFormSchema}
            className="px-3 py-1.5 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 transition-colors flex-shrink-0"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {successMsg && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 flex items-start gap-3">
          <CheckCircle className="h-5 w-5 text-emerald-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-emerald-800">{successMsg}</p>
        </div>
      )}

      {!formSchema.some((f) => f.name === FIELD_NAMES.NAMA_LENGKAP) && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-amber-900">
            <strong>Peringatan:</strong> Field dengan nama sistem <code>{FIELD_NAMES.NAMA_LENGKAP}</code>{' '}
            tidak ditemukan. Field ini digunakan oleh Dashboard Admin, Export Excel, dan notifikasi WhatsApp/Email.
          </p>
        </div>
      )}

      {hasChanges && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-amber-900">
            <Edit3 className="h-5 w-5" />
            <span className="font-medium">Ada perubahan yang belum disimpan</span>
          </div>
          <button
            onClick={() => handleSave(formSchema)}
            disabled={saving}
            className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors disabled:opacity-50 flex items-center gap-2"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Menyimpan...' : 'Simpan Sekarang'}
          </button>
        </div>
      )}

      <div className="bg-gradient-to-br from-blue-50 to-slate-50 rounded-xl border border-slate-200 p-6">
        <div className="flex items-start gap-4 mb-4">
          <div className="p-3 bg-blue-100 rounded-lg">
            <FileCode className="h-6 w-6 text-blue-600" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-slate-800 mb-2">
              Fitur Form Builder
            </h3>
            <ul className="text-sm text-slate-600 space-y-1.5">
              <li className="flex items-center gap-2">
                <div className="h-1.5 w-1.5 rounded-full bg-blue-600"></div>
                Drag and drop untuk mengatur urutan field
              </li>
              <li className="flex items-center gap-2">
                <div className="h-1.5 w-1.5 rounded-full bg-blue-600"></div>
                Tambahkan separator untuk memisah section (Data Diri, Data Orang Tua, dll)
              </li>
              <li className="flex items-center gap-2">
                <div className="h-1.5 w-1.5 rounded-full bg-blue-600"></div>
                9 tipe field: Text, Email, Number, Phone, Textarea, Select, Radio, Date, Image Upload
              </li>
              <li className="flex items-center gap-2">
                <div className="h-1.5 w-1.5 rounded-full bg-blue-600"></div>
                Validasi otomatis untuk NISN, NIK, Nomor Telepon, Kode Pos
              </li>
              <li className="flex items-center gap-2">
                <div className="h-1.5 w-1.5 rounded-full bg-blue-600"></div>
                Export/Import schema untuk backup atau migrasi
              </li>
            </ul>
          </div>
        </div>
      </div>

      <FormBuilderComponent
        key={schemaResetKey}
        initialSchema={formSchema}
        onChange={(nextSchema) => {
          setFormSchema(nextSchema);
          setHasChanges(true);
        }}
        onSave={handleSave}
        saving={saving}
      />

      {saving && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-slate-600">Menyimpan...</p>
          </div>
        </div>
      )}
    </div>
  );
};
