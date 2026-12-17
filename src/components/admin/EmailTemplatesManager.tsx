import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle,
  Eye,
  FileText,
  History,
  Mail,
  PenLine,
  RefreshCw,
  RotateCcw,
  Send,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { sendEmailNotification } from '../../lib/emailNotification';
import {
  EMAIL_TEMPLATE_DEFAULTS,
  htmlToPlainText,
  renderEmailPreview,
} from '../../lib/emailTemplateDefaults';

interface EmailTemplateRecord {
  id: string;
  template_key: string;
  name: string;
  subject: string;
  html_body: string;
  text_body: string;
  is_active: boolean;
}

interface EmailLogRecord {
  id: string;
  recipient_email: string;
  recipient_type: string | null;
  email_type: string | null;
  subject: string | null;
  status: string;
  error_message: string | null;
  sent_at: string | null;
  created_at: string;
}

type FocusField = 'subject' | 'html_body' | 'text_body';
type SubTab = 'editor' | 'logs';

export const EmailTemplatesManager: React.FC = () => {
  const { user } = useAuth();
  const [subTab, setSubTab] = useState<SubTab>('editor');
  const [templates, setTemplates] = useState<EmailTemplateRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formState, setFormState] = useState({
    name: '',
    subject: '',
    html_body: '',
    text_body: '',
    is_active: true,
  });
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [testEmail, setTestEmail] = useState(user?.email || '');
  const [sendingTest, setSendingTest] = useState(false);

  const [logs, setLogs] = useState<EmailLogRecord[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState<string | null>(null);

  const lastFocusedRef = useRef<FocusField>('html_body');
  const subjectRef = useRef<HTMLInputElement | null>(null);
  const htmlRef = useRef<HTMLTextAreaElement | null>(null);
  const textRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (user?.email && !testEmail) {
      setTestEmail(user.email);
    }
  }, [user?.email, testEmail]);

  useEffect(() => {
    fetchTemplates();
  }, []);

  useEffect(() => {
    if (subTab === 'logs') {
      fetchLogs();
    }
  }, [subTab]);

  const applyTemplateToForm = (tpl: EmailTemplateRecord) => {
    setSelectedId(tpl.id);
    setFormState({
      name: tpl.name,
      subject: tpl.subject,
      html_body: tpl.html_body,
      text_body: tpl.text_body,
      is_active: tpl.is_active,
    });
  };

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedId) || null,
    [templates, selectedId],
  );

  const isDirty = useMemo(() => {
    if (!selectedTemplate) return false;
    return (
      formState.name !== selectedTemplate.name ||
      formState.subject !== selectedTemplate.subject ||
      formState.html_body !== selectedTemplate.html_body ||
      formState.text_body !== selectedTemplate.text_body ||
      formState.is_active !== selectedTemplate.is_active
    );
  }, [formState, selectedTemplate]);

  const handleSelectTemplate = (tpl: EmailTemplateRecord) => {
    if (tpl.id === selectedId) return;
    if (isDirty && !window.confirm('Perubahan pada template ini belum disimpan. Tetap berpindah?')) {
      return;
    }
    setFeedback(null);
    applyTemplateToForm(tpl);
  };

  const fetchTemplates = async (preserveId?: string | null) => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('email_templates')
        .select('id, template_key, name, subject, html_body, text_body, is_active')
        .order('created_at', { ascending: true });

      if (error) throw error;
      const list = (data || []) as EmailTemplateRecord[];
      setTemplates(list);
      if (list.length > 0) {
        const targetId = preserveId !== undefined ? preserveId : selectedId;
        const current = list.find((t) => t.id === targetId) || list[0];
        applyTemplateToForm(current);
      }
    } catch (error) {
      console.error('Error fetching email templates:', error);
      setFeedback({
        type: 'error',
        text: 'Gagal memuat template email: ' + (error as Error).message,
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchLogs = async () => {
    try {
      setLogsLoading(true);
      setLogsError(null);
      const { data, error } = await supabase
        .from('email_logs')
        .select('id, recipient_email, recipient_type, email_type, subject, status, error_message, sent_at, created_at')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      setLogs((data || []) as EmailLogRecord[]);
    } catch (error) {
      console.error('Error fetching email logs:', error);
      setLogsError('Gagal memuat riwayat email: ' + (error as Error).message);
    } finally {
      setLogsLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;

    try {
      setSaving(true);
      setFeedback(null);
      const { error } = await supabase
        .from('email_templates')
        .update({
          name: formState.name,
          subject: formState.subject,
          html_body: formState.html_body,
          text_body: formState.text_body,
          is_active: formState.is_active,
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedId);

      if (error) throw error;
      await fetchTemplates(selectedId);
      setFeedback({ type: 'success', text: 'Template email berhasil disimpan.' });
    } catch (error) {
      console.error('Error saving email template:', error);
      setFeedback({
        type: 'error',
        text: 'Gagal menyimpan template email: ' + (error as Error).message,
      });
    } finally {
      setSaving(false);
    }
  };

  const templateMeta = selectedTemplate
    ? EMAIL_TEMPLATE_DEFAULTS[selectedTemplate.template_key]
    : undefined;

  const sampleVariables = useMemo(() => {
    const vars: Record<string, string> = {};
    if (templateMeta) {
      templateMeta.variables.forEach((v) => {
        vars[v.key] = v.sample;
      });
    }
    return vars;
  }, [templateMeta]);

  const previewSubject = useMemo(
    () => renderEmailPreview(formState.subject, sampleVariables, false),
    [formState.subject, sampleVariables],
  );

  const previewHtmlDoc = useMemo(() => {
    const rendered = renderEmailPreview(formState.html_body, sampleVariables, true);
    return `<!DOCTYPE html><html><head><meta charset="utf-8" /><style>body{font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0f172a;font-size:14px;line-height:1.6;margin:16px;}ul{padding-left:20px;}a{color:#2563eb;}</style></head><body>${rendered}</body></html>`;
  }, [formState.html_body, sampleVariables]);

  const handleInsertVariable = (key: string) => {
    const token = `{{${key}}}`;
    const field = lastFocusedRef.current;
    const el =
      field === 'subject'
        ? subjectRef.current
        : field === 'text_body'
          ? textRef.current
          : htmlRef.current;

    if (el && typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number') {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const currentVal = formState[field];
      const nextVal = currentVal.slice(0, start) + token + currentVal.slice(end);
      setFormState((prev) => ({ ...prev, [field]: nextVal }));
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start + token.length, start + token.length);
      });
    } else {
      setFormState((prev) => ({ ...prev, [field]: prev[field] + token }));
    }
  };

  const handleSyncPlainText = () => {
    const converted = htmlToPlainText(formState.html_body);
    setFormState((prev) => ({ ...prev, text_body: converted }));
    setFeedback({ type: 'success', text: 'Plain Text Body disinkronkan dari HTML Body.' });
  };

  const handleResetDefault = () => {
    if (!templateMeta) return;
    if (!window.confirm('Kembalikan subjek, HTML, dan plain text template ini ke isi default bawaan?')) {
      return;
    }
    setFormState((prev) => ({
      ...prev,
      subject: templateMeta.defaultSubject,
      html_body: templateMeta.defaultHtml,
      text_body: templateMeta.defaultText,
    }));
    setFeedback({
      type: 'success',
      text: 'Isi template dikembalikan ke default. Klik "Simpan Template" untuk menerapkan.',
    });
  };

  const handleSendTest = async () => {
    if (!selectedTemplate) return;
    const recipient = testEmail.trim();
    if (!recipient || !recipient.includes('@')) {
      setFeedback({ type: 'error', text: 'Masukkan alamat email tujuan tes yang valid.' });
      return;
    }
    if (isDirty) {
      setFeedback({
        type: 'error',
        text: 'Simpan perubahan template terlebih dahulu sebelum mengirim email tes (karena server memakai template tersimpan), atau uji template tersimpan setelah menyimpan.',
      });
      return;
    }

    try {
      setSendingTest(true);
      setFeedback(null);
      const res = await sendEmailNotification({
        to: recipient,
        templateKey: selectedTemplate.template_key,
        variables: sampleVariables,
        recipientType: 'admin',
      });
      if (!res.success) {
        setFeedback({
          type: 'error',
          text: `Gagal mengirim email tes: ${res.error || 'Periksa konfigurasi RESEND_API_KEY & EMAIL_FROM'}`,
        });
      } else {
        setFeedback({
          type: 'success',
          text: `Email tes berhasil dikirim ke ${recipient}${res.emailId ? ` (ID: ${res.emailId})` : ''}.`,
        });
      }
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('editor')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
              subTab === 'editor'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <PenLine className="h-4 w-4" />
            Editor Template
          </button>
          <button
            type="button"
            onClick={() => setSubTab('logs')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
              subTab === 'logs'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <History className="h-4 w-4" />
            Riwayat Pengiriman
          </button>
        </div>
        <span className="text-xs text-slate-500">
          Pengiriman via Resend Edge Function (`send-email`)
        </span>
      </div>

      {subTab === 'logs' ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-slate-800">Riwayat Pengiriman Email</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                50 pengiriman terbaru dari tabel <code>email_logs</code>
              </p>
            </div>
            <button
              type="button"
              onClick={fetchLogs}
              disabled={logsLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${logsLoading ? 'animate-spin' : ''}`} />
              Muat Ulang
            </button>
          </div>

          {logsError && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3.5 flex items-start gap-2.5 text-sm text-red-800">
              <AlertCircle className="h-4 w-4 text-red-600 mt-0.5 flex-shrink-0" />
              <span>{logsError}</span>
            </div>
          )}

          {logsLoading && logs.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">Memuat riwayat email...</div>
          ) : logs.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Belum ada riwayat pengiriman email.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                    <th className="py-2.5 pr-4">Waktu</th>
                    <th className="py-2.5 pr-4">Penerima</th>
                    <th className="py-2.5 pr-4">Template / Tipe</th>
                    <th className="py-2.5 pr-4">Subjek</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((log) => (
                    <tr key={log.id} className="align-top">
                      <td className="py-2.5 pr-4 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                        {new Date(log.sent_at || log.created_at).toLocaleString('id-ID')}
                      </td>
                      <td className="py-2.5 pr-4 text-xs font-medium text-slate-800">
                        {log.recipient_email}
                      </td>
                      <td className="py-2.5 pr-4 text-xs font-mono text-slate-600">
                        {log.email_type || '-'}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-slate-700 max-w-xs truncate">
                        {log.subject || '-'}
                      </td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                            log.status === 'sent'
                              ? 'bg-emerald-100 text-emerald-700'
                              : log.status === 'failed'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-xs text-red-600 max-w-xs break-words">
                        {log.error_message || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : loading ? (
        <div className="text-slate-600">Memuat template email...</div>
      ) : (
        <div className="space-y-4">
          {feedback && (
            <div
              className={`rounded-lg p-3.5 border flex items-start gap-2.5 text-sm ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle className="h-4 w-4 text-emerald-600 mt-0.5 flex-shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 text-red-600 mt-0.5 flex-shrink-0" />
              )}
              <span>{feedback.text}</span>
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
                    onClick={() => handleSelectTemplate(tpl)}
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
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-semibold text-slate-800">{selectedTemplate.name}</h3>
                        {isDirty && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-100 text-amber-800">
                            Belum disimpan
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 font-mono">
                        Key: {selectedTemplate.template_key}
                      </p>
                      {templateMeta?.description && (
                        <p className="text-xs text-slate-600 mt-1">{templateMeta.description}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                        <button
                          type="button"
                          onClick={() => setViewMode('edit')}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium ${
                            viewMode === 'edit'
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <PenLine className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode('preview')}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium ${
                            viewMode === 'preview'
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Preview
                        </button>
                      </div>

                      <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={formState.is_active}
                          onChange={(e) =>
                            setFormState({ ...formState, is_active: e.target.checked })
                          }
                          className="h-4 w-4 text-blue-600 border-slate-300 rounded"
                        />
                        Aktif
                      </label>
                    </div>
                  </div>

                  {templateMeta && templateMeta.variables.length > 0 && (
                    <div className="bg-blue-50/80 border border-blue-200 rounded-lg p-3 space-y-2">
                      <p className="text-xs font-semibold text-blue-900">
                        Variabel Tersedia (klik untuk menyisipkan ke kolom aktif):
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {templateMeta.variables.map((v) => (
                          <button
                            key={v.key}
                            type="button"
                            onClick={() => handleInsertVariable(v.key)}
                            title={`${v.label} — Contoh: ${v.sample}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-blue-200 text-xs text-blue-800 hover:bg-blue-100 transition-colors"
                          >
                            <span className="font-mono font-semibold">{`{{${v.key}}}`}</span>
                            <span className="text-blue-600">· {v.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {viewMode === 'preview' ? (
                    <div className="space-y-3">
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm">
                        <span className="text-xs font-medium text-slate-500 block">
                          Preview Subjek:
                        </span>
                        <span className="font-semibold text-slate-900">{previewSubject}</span>
                      </div>
                      <div className="rounded-lg border border-slate-200 overflow-hidden bg-white">
                        <iframe
                          title="Preview HTML Email"
                          srcDoc={previewHtmlDoc}
                          sandbox=""
                          className="w-full min-h-[260px] border-0"
                        />
                      </div>
                    </div>
                  ) : (
                    <>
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
                          ref={subjectRef}
                          type="text"
                          required
                          value={formState.subject}
                          onFocus={() => {
                            lastFocusedRef.current = 'subject';
                          }}
                          onChange={(e) => setFormState({ ...formState, subject: e.target.value })}
                          className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-sm font-medium text-slate-700">
                            HTML Body *
                          </label>
                        </div>
                        <textarea
                          ref={htmlRef}
                          required
                          rows={6}
                          value={formState.html_body}
                          onFocus={() => {
                            lastFocusedRef.current = 'html_body';
                          }}
                          onChange={(e) =>
                            setFormState({ ...formState, html_body: e.target.value })
                          }
                          className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none font-mono text-xs"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-sm font-medium text-slate-700">
                            Plain Text Body *
                          </label>
                          <button
                            type="button"
                            onClick={handleSyncPlainText}
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Sinkronkan dari HTML
                          </button>
                        </div>
                        <textarea
                          ref={textRef}
                          required
                          rows={5}
                          value={formState.text_body}
                          onFocus={() => {
                            lastFocusedRef.current = 'text_body';
                          }}
                          onChange={(e) =>
                            setFormState({ ...formState, text_body: e.target.value })
                          }
                          className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none font-mono text-xs"
                        />
                      </div>
                    </>
                  )}

                  {/* Kirim Email Tes */}
                  <div className="pt-3 border-t border-slate-100">
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      Uji Kirim Email Tes (menggunakan data contoh)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="email"
                        value={testEmail}
                        onChange={(e) => setTestEmail(e.target.value)}
                        placeholder="admin@sekolah.sch.id"
                        className="flex-1 px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleSendTest}
                        disabled={sendingTest || !selectedTemplate.is_active}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 text-sm font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {sendingTest ? 'Mengirim...' : 'Kirim Tes'}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                    {templateMeta ? (
                      <button
                        type="button"
                        onClick={handleResetDefault}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset ke Default
                      </button>
                    ) : (
                      <span />
                    )}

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
      )}
    </div>
  );
};
