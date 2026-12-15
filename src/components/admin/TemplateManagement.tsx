import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../lib/supabase';
import {
  Search,
  Edit,
  Loader,
  AlertCircle,
  RotateCcw,
  Users,
  User,
  MessageSquare,
  X,
  Save,
  CheckCircle2,
  Plus
} from 'lucide-react';
import { WhatsAppTemplate } from '../../lib/whatsappNotification';
import { WHATSAPP_TEMPLATE_META, VARIABLE_INFO } from '../../lib/whatsappTemplateDefaults';

type CategoryTab = 'student' | 'group';

const formatPreviewFragments = (rawText: string): React.ReactNode[] => {
  const filled = rawText.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_match, key) => {
    return VARIABLE_INFO[key]?.sample || `[${key}]`;
  });

  // Render WhatsApp *bold* segments safely without HTML injection
  const parts = filled.split(/(\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(1, -1)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
};

export const TemplateManagement: React.FC = () => {
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [categoryTab, setCategoryTab] = useState<CategoryTab>('student');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const [editingTemplate, setEditingTemplate] = useState<WhatsAppTemplate | null>(null);
  const [usageStats, setUsageStats] = useState<Record<string, number>>({});

  useEffect(() => {
    fetchTemplates();
    fetchUsageStats();
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 4000);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const fetchTemplates = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const { data, error } = await supabase
        .from('whatsapp_templates')
        .select('*')
        .order('template_name');

      if (error) throw error;
      setTemplates(data || []);
    } catch (error) {
      console.error('Error fetching templates:', error);
      setErrorMsg('Gagal memuat daftar template pesan: ' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const fetchUsageStats = async () => {
    try {
      const { data, error } = await supabase.from('whatsapp_logs').select('message_type');
      if (error) throw error;

      const stats: Record<string, number> = {};
      (data || []).forEach((log) => {
        stats[log.message_type] = (stats[log.message_type] || 0) + 1;
      });
      setUsageStats(stats);
    } catch (error) {
      console.error('Error fetching usage stats:', error);
    }
  };

  const categoryCounts = useMemo(() => {
    const studentCount = templates.filter((t) => !t.template_key.startsWith('group_')).length;
    const groupCount = templates.filter((t) => t.template_key.startsWith('group_')).length;
    return { student: studentCount, group: groupCount };
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    return templates.filter((t) => {
      const isGroup = t.template_key.startsWith('group_');
      if (categoryTab === 'group' && !isGroup) return false;
      if (categoryTab === 'student' && isGroup) return false;

      if (filterStatus === 'active' && !t.is_active) return false;
      if (filterStatus === 'inactive' && t.is_active) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const meta = WHATSAPP_TEMPLATE_META[t.template_key];
        const matchTitle = meta?.title.toLowerCase().includes(q);
        const matchTrigger = meta?.trigger.toLowerCase().includes(q);
        const matchName = t.template_name.toLowerCase().includes(q);
        const matchBody = t.message_body.toLowerCase().includes(q);
        if (!matchTitle && !matchTrigger && !matchName && !matchBody) return false;
      }

      return true;
    });
  }, [templates, categoryTab, filterStatus, searchQuery]);

  const handleToggleActive = async (template: WhatsAppTemplate) => {
    try {
      const { error } = await supabase
        .from('whatsapp_templates')
        .update({ is_active: !template.is_active })
        .eq('id', template.id);

      if (error) throw error;
      await fetchTemplates();
      const metaTitle = WHATSAPP_TEMPLATE_META[template.template_key]?.title || template.template_name;
      setToastMsg(
        `Template "${metaTitle}" ${!template.is_active ? 'diaktifkan' : 'dinonaktifkan'}.`
      );
    } catch (error) {
      console.error('Error toggling template status:', error);
      alert('Gagal mengubah status template.');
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
    <div className="space-y-5">
      {toastMsg && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-emerald-900 font-medium">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 flex-shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button type="button" onClick={() => setToastMsg(null)} className="text-emerald-700">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-800">{errorMsg}</p>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-800">Template Pesan Otomatis</h3>
            <p className="text-sm text-slate-600 mt-1">
              Ubah isi kata-kata pesan yang dikirim sistem atau matikan jika tidak diperlukan
            </p>
          </div>
        </div>

        {/* 2 Clear Tabs: Pesan ke Siswa & Pesan ke Grup Panitia */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCategoryTab('student')}
            className={`px-4 py-2.5 rounded-xl text-sm font-medium border inline-flex items-center gap-2 transition-colors ${
              categoryTab === 'student'
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <User className="h-4 w-4" />
            Pesan ke Siswa
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                categoryTab === 'student' ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {categoryCounts.student}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setCategoryTab('group')}
            className={`px-4 py-2.5 rounded-xl text-sm font-medium border inline-flex items-center gap-2 transition-colors ${
              categoryTab === 'group'
                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Users className="h-4 w-4" />
            Pesan ke Grup Panitia
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                categoryTab === 'group' ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {categoryCounts.group}
            </span>
          </button>
        </div>

        {/* Search & Status Filter */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama atau isi pesan template..."
              className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
            />
          </div>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as 'all' | 'active' | 'inactive')}
            className="px-4 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none text-sm bg-white"
          >
            <option value="all">Semua Status</option>
            <option value="active">Aktif Saja</option>
            <option value="inactive">Nonaktif Saja</option>
          </select>
        </div>

        {/* Template List */}
        <div className="space-y-3">
          {filteredTemplates.map((template) => {
            const meta = WHATSAPP_TEMPLATE_META[template.template_key];
            const friendlyTitle = meta?.title || template.template_name;
            const triggerDesc =
              meta?.trigger || 'Template pesan notifikasi WhatsApp otomatis.';

            return (
              <div
                key={template.id}
                className="border border-slate-200 rounded-xl p-4 hover:border-emerald-300 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <h4 className="font-semibold text-slate-800">{friendlyTitle}</h4>
                      <span
                        className={`px-2 py-0.5 text-xs rounded-full font-medium ${
                          template.is_active
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {template.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mb-2">{triggerDesc}</p>
                    <p className="text-sm text-slate-700 bg-slate-50 border border-slate-100 rounded-lg p-2.5 line-clamp-2 whitespace-pre-wrap">
                      {template.message_body}
                    </p>
                    <div className="mt-2 text-xs text-slate-500">
                      Terkirim {usageStats[template.template_key] || 0} kali
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(template)}
                      className={`px-3 py-2 text-xs font-medium rounded-lg transition-colors ${
                        template.is_active
                          ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                      }`}
                    >
                      {template.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTemplate(template)}
                      className="px-3.5 py-2 bg-emerald-600 text-white text-xs font-medium rounded-lg hover:bg-emerald-700 transition-colors inline-flex items-center gap-1.5"
                    >
                      <Edit className="h-3.5 w-3.5" />
                      Ubah Pesan
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {filteredTemplates.length === 0 && (
            <div className="text-center py-12">
              <AlertCircle className="h-12 w-12 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-500 text-sm">
                Tidak ada template yang cocok dengan pencarian atau filter.
              </p>
            </div>
          )}
        </div>
      </div>

      {editingTemplate && (
        <TemplateEditorModal
          template={editingTemplate}
          onClose={() => setEditingTemplate(null)}
          onSuccess={(title) => {
            setEditingTemplate(null);
            fetchTemplates();
            setToastMsg(`Template "${title}" berhasil diperbarui.`);
          }}
        />
      )}
    </div>
  );
};

interface TemplateEditorModalProps {
  template: WhatsAppTemplate;
  onClose: () => void;
  onSuccess: (title: string) => void;
}

const TemplateEditorModal: React.FC<TemplateEditorModalProps> = ({
  template,
  onClose,
  onSuccess
}) => {
  const meta = WHATSAPP_TEMPLATE_META[template.template_key];
  const friendlyTitle = meta?.title || template.template_name;
  const variablesList = Array.isArray(template.variables) ? template.variables : [];

  const [messageBody, setMessageBody] = useState(template.message_body);
  const [isActive, setIsActive] = useState(template.is_active);
  const [saving, setSaving] = useState(false);

  const handleInsertVariable = (variable: string) => {
    const textarea = document.getElementById('template_message_body') as HTMLTextAreaElement | null;
    if (!textarea) {
      setMessageBody((prev) => prev + `{{${variable}}}`);
      return;
    }

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const placeholder = `{{${variable}}}`;
    const nextValue = messageBody.substring(0, start) + placeholder + messageBody.substring(end);
    setMessageBody(nextValue);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + placeholder.length, start + placeholder.length);
    }, 0);
  };

  const handleResetDefault = () => {
    if (!meta?.defaultBody) return;
    if (!confirm('Kembalikan isi pesan ke teks bawaan sistem?')) return;
    setMessageBody(meta.defaultBody);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageBody.trim()) {
      alert('Isi pesan tidak boleh kosong.');
      return;
    }

    try {
      setSaving(true);
      const { error } = await supabase
        .from('whatsapp_templates')
        .update({
          message_body: messageBody,
          is_active: isActive,
          updated_at: new Date().toISOString()
        })
        .eq('id', template.id);

      if (error) throw error;
      onSuccess(friendlyTitle);
    } catch (error) {
      console.error('Error saving template:', error);
      alert('Gagal menyimpan template: ' + (error as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50">
          <div>
            <h3 className="text-lg font-bold text-slate-800">{friendlyTitle}</h3>
            <p className="text-xs text-slate-600 mt-0.5">
              {meta?.trigger || 'Edit isi pesan notifikasi otomatis'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 rounded-lg"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form id="template-editor-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: Editor & Variable Buttons */}
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="template_message_body" className="text-sm font-medium text-slate-700">
                    Isi Pesan WhatsApp
                  </label>
                  <span className="text-xs text-slate-500">{messageBody.length} karakter</span>
                </div>
                <textarea
                  id="template_message_body"
                  rows={8}
                  value={messageBody}
                  onChange={(e) => setMessageBody(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none text-sm leading-relaxed"
                  required
                />
                <p className="text-xs text-slate-500 mt-1">
                  Tips: Gunakan tanda bintang <code className="bg-slate-100 px-1 rounded">*teks*</code> untuk menebalkan huruf.
                </p>
              </div>

              {variablesList.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Klik untuk sisipkan data otomatis:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {variablesList.map((variable) => {
                      const label = VARIABLE_INFO[variable]?.label || variable;
                      return (
                        <button
                          key={variable}
                          type="button"
                          onClick={() => handleInsertVariable(variable)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-300 hover:border-emerald-500 hover:text-emerald-700 rounded-lg text-xs font-medium text-slate-700 transition-colors shadow-sm"
                        >
                          <Plus className="h-3 w-3 text-emerald-600" />
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 text-emerald-600 border-slate-300 rounded"
                />
                <span>Aktifkan template pesan ini</span>
              </label>
            </div>

            {/* Right: Live WhatsApp Bubble Preview */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <MessageSquare className="h-4 w-4 text-emerald-600" />
                Contoh Tampilan di WhatsApp
              </div>
              <div className="bg-[#efeae2] border border-slate-200 rounded-xl p-4 min-h-[260px] flex flex-col justify-start">
                <div className="bg-white rounded-xl rounded-tl-none p-3.5 shadow-sm max-w-[92%] text-sm text-slate-800 whitespace-pre-wrap leading-relaxed break-words">
                  {formatPreviewFragments(messageBody)}
                  <div className="text-[10px] text-slate-400 text-right mt-1.5">10:30 ✓✓</div>
                </div>
                <p className="text-[11px] text-slate-500 mt-3">
                  * Data contoh di atas otomatis diganti dengan data asli siswa saat pesan dikirim.
                </p>
              </div>
            </div>
          </div>
        </form>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div>
            {meta?.defaultBody && (
              <button
                type="button"
                onClick={handleResetDefault}
                disabled={saving}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200/70 rounded-lg inline-flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Kembalikan ke Default
              </button>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 text-sm font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              form="template-editor-form"
              disabled={saving}
              className="px-5 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50"
            >
              {saving ? <Loader className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
