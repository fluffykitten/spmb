import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useAcademicYear } from '../../contexts/AcademicYearContext';
import { useTheme } from '../../contexts/ThemeContext';
import { supabase } from '../../lib/supabase';
import { resolveActiveRegistrationBatch } from '../../lib/batchHelpers';
import { DynamicFormRenderer } from '../../components/DynamicFormRenderer';
import { FormField, defaultFormSchema } from '../../lib/defaultFormSchema';
import { Save, Send, AlertCircle, CheckCircle } from 'lucide-react';
import { sendWhatsAppNotification, sendWhatsAppGroupNotification } from '../../lib/whatsappNotification';
import { FIELD_NAMES, getFieldValue } from '../../lib/fieldConstants';

export const ApplicationForm: React.FC = () => {
  const { user } = useAuth();
  const { activeYear } = useAcademicYear();
  const { isEditorial, isHeritage } = useTheme();
  const navigate = useNavigate();
  const [schema, setSchema] = useState<FormField[]>(defaultFormSchema);
  const [formData, setFormData] = useState<Record<string, any>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<'draft' | 'submitted'>('draft');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [draftSaveState, setDraftSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const dirtyRef = useRef(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const { data: configData } = await supabase
          .from('form_schemas')
          .select('*')
          .eq('name', 'application_form')
          .eq('is_active', true)
          .maybeSingle();

        if (configData?.fields) {
          setSchema(configData.fields as FormField[]);
        }

        const { data: applicantData } = await supabase
          .from('applicants')
          .select('*')
          .eq('user_id', user?.id)
          .maybeSingle();

        if (applicantData) {
          setFormData(applicantData.dynamic_data || {});
          setStatus(applicantData.status);
        }
      } catch (error) {
        console.error('Error fetching data:', error);
      } finally {
        setLoading(false);
      }
    };

    if (user) {
      fetchData();
    }
  }, [user]);

  const validateField = (field: FormField, value: any): string | null => {
    if (field.required && (!value || value === '')) {
      return `${field.label} wajib diisi`;
    }

    if (!value) return null;

    if (field.validation) {
      const val = field.validation;

      if (val.minLength && value.length < val.minLength) {
        return `${field.label} minimal ${val.minLength} karakter`;
      }

      if (val.maxLength && value.length > val.maxLength) {
        return `${field.label} maksimal ${val.maxLength} karakter`;
      }

      if (val.min && Number(value) < val.min) {
        return `${field.label} minimal ${val.min}`;
      }

      if (val.max && Number(value) > val.max) {
        return `${field.label} maksimal ${val.max}`;
      }

      if (val.pattern) {
        const regex = new RegExp(val.pattern);
        if (!regex.test(value)) {
          return `Format ${field.label} tidak valid`;
        }
      }
    }

    if (field.type === 'email') {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(value)) {
        return 'Format email tidak valid';
      }
    }

    return null;
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    schema.forEach((field) => {
      const error = validateField(field, formData[field.name]);
      if (error) {
        newErrors[field.name] = error;
      }
    });

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (name: string, value: any) => {
    dirtyRef.current = true;
    setFormData((prev) => ({ ...prev, [name]: value }));

    const field = schema.find((f) => f.name === name);
    if (field) {
      const error = validateField(field, value);
      setErrors((prev) => {
        const newErrors = { ...prev };
        if (error) {
          newErrors[name] = error;
        } else {
          delete newErrors[name];
        }
        return newErrors;
      });
    }
  };

  const handleBlurValidate = (field: FormField) => {
    const error = validateField(field, formData[field.name]);
    setErrors((prev) => {
      const next = { ...prev };
      if (error) {
        next[field.name] = error;
      } else {
        delete next[field.name];
      }
      return next;
    });
  };

  const chapters = useMemo(() => {
    const grouped = new Map<string, FormField[]>();
    let separatorHeading = '';

    for (const field of schema) {
      if (field.type === 'separator') {
        separatorHeading = field.label || separatorHeading;
        continue;
      }
      const title = field.section?.trim() || separatorHeading || 'Data Pendaftaran';
      if (!grouped.has(title)) {
        grouped.set(title, []);
      }
      grouped.get(title)!.push(field);
    }

    const list = Array.from(grouped.entries()).map(([title, fields]) => ({
      title,
      fields,
      isReview: false,
    }));

    list.push({ title: 'Review & Kirim', fields: [], isReview: true });
    return list;
  }, [schema]);

  const persistDraft = async (dataToSave: Record<string, any>) => {
    if (!user) return;
    const { data: existing } = await supabase
      .from('applicants')
      .select('id, registration_batch_id')
      .eq('user_id', user.id)
      .maybeSingle();

    const activeBatch = existing?.registration_batch_id
      ? null
      : await resolveActiveRegistrationBatch(activeYear?.id);
    const batchId = existing?.registration_batch_id || activeBatch?.id || null;

    if (existing) {
      const { error } = await supabase
        .from('applicants')
        .update({
          dynamic_data: dataToSave,
          status: 'draft',
          registration_batch_id: batchId,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', user.id);

      if (error) throw error;
    } else {
      const { error } = await supabase
        .from('applicants')
        .insert({
          user_id: user.id,
          dynamic_data: dataToSave,
          registration_batch_id: batchId,
          status: 'draft',
          academic_year_id: activeYear?.id || null,
        });

      if (error) throw error;
    }
  };

  useEffect(() => {
    if (!isEditorial || loading || status === 'submitted' || !user || !dirtyRef.current) {
      return;
    }

    setDraftSaveState('saving');
    const timer = setTimeout(async () => {
      try {
        await persistDraft(formData);
        dirtyRef.current = false;
        setDraftSaveState('saved');
      } catch {
        setDraftSaveState('error');
      }
    }, 1500);

    return () => clearTimeout(timer);
  }, [formData, isEditorial, loading, status, user]);

  const validateChapter = (fields: FormField[]): boolean => {
    const chapterErrors: Record<string, string> = {};
    fields.forEach((field) => {
      const err = validateField(field, formData[field.name]);
      if (err) {
        chapterErrors[field.name] = err;
      }
    });

    if (Object.keys(chapterErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...chapterErrors }));
      return false;
    }
    return true;
  };

  const handleNextStep = () => {
    const activeChapter = chapters[currentStep];
    if (activeChapter && !activeChapter.isReview && !validateChapter(activeChapter.fields)) {
      setMessage({ type: 'error', text: 'Mohon periksa field yang masih perlu dilengkapi pada tahap ini.' });
      return;
    }
    setMessage(null);
    setCurrentStep((prev) => Math.min(chapters.length - 1, prev + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveDraft = async () => {
    if (!user) return;

    setSaving(true);
    setMessage(null);

    try {
      await persistDraft(formData);
      dirtyRef.current = false;
      setDraftSaveState('saved');
      setMessage({ type: 'success', text: 'Draft berhasil disimpan!' });
      setTimeout(() => setMessage(null), 3000);
    } catch (error) {
      console.error('Error saving draft:', error);
      setMessage({ type: 'error', text: 'Gagal menyimpan draft. Silakan coba lagi.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      setMessage({ type: 'error', text: 'Mohon lengkapi semua field yang wajib diisi dengan benar.' });
      return;
    }

    if (!user) return;

    setSaving(true);
    setMessage(null);

    try {
      const { data: existing } = await supabase
        .from('applicants')
        .select('id, registration_number, registration_batch_id')
        .eq('user_id', user.id)
        .maybeSingle();

      const activeBatch = await resolveActiveRegistrationBatch(activeYear?.id);
      const batchId = existing?.registration_batch_id || activeBatch?.id || null;

      let applicantId: string | undefined;
      let registrationNumber = existing?.registration_number;

      if (!registrationNumber) {
        // Generate registration number atomically via Supabase RPC
        try {
          const { data: regNum, error: regError } = await supabase.rpc('generate_registration_number');
          if (!regError && regNum) {
            registrationNumber = regNum;
          }
        } catch (err) {
          console.error('Failed to generate registration number via RPC:', err);
        }

        // Fallback format if RPC fails for some reason
        if (!registrationNumber) {
          const dateStr = new Date().toISOString().slice(2, 10).replace(/-/g, '');
          const randomStr = Math.floor(1000 + Math.random() * 9000).toString();
          registrationNumber = `REG-${dateStr}-${randomStr}`;
        }
      }

      if (existing) {
        const { error, data } = await supabase
          .from('applicants')
          .update({
            dynamic_data: formData,
            status: 'submitted',
            registration_number: registrationNumber,
            registration_batch_id: batchId,
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', user.id)
          .select('id, registration_number')
          .single();

        if (error) throw error;
        applicantId = data?.id;
        registrationNumber = data?.registration_number || registrationNumber;
      } else {
        const { error, data } = await supabase
          .from('applicants')
          .insert({
            user_id: user.id,
            dynamic_data: formData,
            registration_number: registrationNumber,
            registration_batch_id: batchId,
            status: 'submitted',
            academic_year_id: activeYear?.id || null,
          })
          .select('id, registration_number')
          .single();

        if (error) throw error;
        applicantId = data?.id;
        registrationNumber = data?.registration_number || registrationNumber;
      }

      // Initialize payment records based on the student's assigned batch
      if (applicantId && batchId) {
        let feeSource =
          activeBatch && activeBatch.id === batchId ? activeBatch : null;
        if (!feeSource) {
          const { data: assignedBatch } = await supabase
            .from('registration_batches')
            .select('id, entrance_fee_amount, administration_fee_amount')
            .eq('id', batchId)
            .maybeSingle();
          if (assignedBatch) {
            feeSource = assignedBatch as typeof activeBatch;
          }
        }

        if (feeSource) {
          const { data: existingPayments } = await supabase
            .from('payment_records')
            .select('id')
            .eq('applicant_id', applicantId);

          if (!existingPayments || existingPayments.length === 0) {
            try {
              console.log('[ApplicationForm] Initializing payment records for new applicant');
              await supabase.from('payment_records').insert([
                {
                  applicant_id: applicantId,
                  payment_type: 'entrance_fee',
                  total_amount: feeSource.entrance_fee_amount || 0,
                  payment_status: 'unpaid'
                },
                {
                  applicant_id: applicantId,
                  payment_type: 'administration_fee',
                  total_amount: feeSource.administration_fee_amount || 0,
                  payment_status: 'unpaid'
                }
              ]);
            } catch (paymentErr) {
              console.error('[ApplicationForm] Failed to initialize payment records:', paymentErr);
            }
          }
        }
      }

      const phoneNumber = getFieldValue(formData, FIELD_NAMES.NO_TELEPON);
      const namaLengkap = getFieldValue(formData, FIELD_NAMES.NAMA_LENGKAP);

      if (phoneNumber) {
        const today = new Date().toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        });

        sendWhatsAppNotification({
          phone: phoneNumber,
          templateKey: 'application_submitted',
          variables: {
            nama_lengkap: namaLengkap || 'Calon Siswa',
            registration_number: registrationNumber || 'Belum tersedia',
            tanggal_submit: today
          },
          applicantId
        }).then(result => {
          if (result.success) {
            console.log('WhatsApp notification sent successfully');
          } else {
            console.error('Failed to send WhatsApp notification:', result.error);
          }
        }).catch(err => {
          console.error('Error sending WhatsApp notification:', err);
        });
      }

      // Send group notification for new registration
      sendWhatsAppGroupNotification({
        templateKey: 'group_new_registration',
        applicantId,
        variables: {
          nama_lengkap: namaLengkap || 'Calon Siswa',
          registration_number: registrationNumber || 'Belum tersedia',
          tanggal: new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
        }
      }).catch(err => {
        console.error('Error sending group notification:', err);
      });

      setStatus('submitted');
      setMessage({ type: 'success', text: 'Formulir berhasil disubmit! Notifikasi WhatsApp akan dikirim. Anda akan diarahkan ke halaman dokumen...' });
      setTimeout(() => navigate('/student/generate'), 2000);
    } catch (error) {
      console.error('Error submitting form:', error);
      setMessage({ type: 'error', text: 'Gagal submit formulir. Silakan coba lagi.' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-96">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-slate-600">Memuat formulir...</p>
        </div>
      </div>
    );
  }

  if (status === 'submitted') {
    if (isEditorial) {
      return (
        <div className="max-w-[640px] mx-auto py-8">
          <div className="border border-[#E5E5E5] bg-white rounded-lg p-8 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#E5E5E5] bg-[#FAFAFA] text-xs font-medium text-[#111111]">
              <span className="h-2 w-2 rounded-full bg-emerald-600" />
              Formulir Terkirim
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-[#111111]">
              Formulir Pendaftaran Sudah Disubmit
            </h2>
            <p className="text-sm text-[#666666] leading-relaxed">
              Data Anda telah dikirim dan sedang menunggu verifikasi panitia. Perubahan data sudah
              dikunci untuk menjaga validitas proses seleksi.
            </p>
            <button
              type="button"
              onClick={() => navigate('/student/dashboard')}
              className="px-5 py-2.5 rounded-lg text-sm font-semibold transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--theme-accent)',
                color: 'var(--theme-accent-fg)',
              }}
            >
              Kembali ke Ringkasan
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-2xl mx-auto">
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-8 text-center">
          <div className="h-16 w-16 bg-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="h-8 w-8 text-white" />
          </div>
          <h2 className="text-2xl font-bold text-emerald-900 mb-2">Formulir Sudah Disubmit</h2>
          <p className="text-emerald-700 mb-6">
            Formulir pendaftaran Anda sudah disubmit dan menunggu verifikasi dari admin.
            Anda tidak dapat mengubah data yang sudah disubmit.
          </p>
          <button
            onClick={() => navigate('/student/dashboard')}
            className="bg-emerald-600 text-white px-6 py-3 rounded-lg hover:bg-emerald-700 transition-colors"
          >
            Kembali ke Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (isEditorial) {
    const safeStepIndex = Math.min(currentStep, Math.max(0, chapters.length - 1));
    const activeChapter = chapters[safeStepIndex];
    const totalSteps = chapters.length;
    const progressPct = totalSteps > 0 ? Math.round(((safeStepIndex + 1) / totalSteps) * 100) : 100;
    const stepCode = String(safeStepIndex + 1).padStart(2, '0');
    const totalCode = String(totalSteps).padStart(2, '0');

    return (
      <div className="max-w-[640px] mx-auto space-y-6">
        {/* Minimal sticky step header & 2px linear progress bar */}
        <div className="bg-white border border-[#E5E5E5] rounded-lg overflow-hidden">
          <div className="px-5 py-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p
                className="text-xs font-medium tabular-nums"
                style={{ color: isHeritage ? '#B08D57' : '#666666' }}
              >
                Langkah {stepCode} / {totalCode}
              </p>
              <h1 className="text-lg font-bold tracking-tight text-[#111111] truncate mt-0.5">
                {activeChapter?.title}
              </h1>
            </div>
            <div className="text-right flex-shrink-0">
              {draftSaveState === 'saving' && (
                <span className="inline-flex items-center gap-1.5 text-xs text-[#666666]">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                  Menyimpan draft...
                </span>
              )}
              {draftSaveState === 'saved' && (
                <span className="inline-flex items-center gap-1.5 text-xs text-[#666666]">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                  Draft tersimpan
                </span>
              )}
              {draftSaveState === 'error' && (
                <span className="inline-flex items-center gap-1.5 text-xs text-red-600">
                  <span className="h-1.5 w-1.5 rounded-full bg-red-600" />
                  Gagal menyimpan otomatis
                </span>
              )}
            </div>
          </div>
          <div className="h-[2px] w-full bg-[#E5E5E5]">
            <div
              className="h-full transition-all duration-300"
              style={{ width: `${progressPct}%`, backgroundColor: 'var(--theme-accent)' }}
            />
          </div>
        </div>

        {message && (
          <div className="p-3.5 rounded-lg border border-[#E5E5E5] bg-[#FAFAFA] flex items-start gap-2.5 text-sm text-[#111111]">
            <span
              className={`h-2 w-2 rounded-full mt-1.5 flex-shrink-0 ${
                message.type === 'success' ? 'bg-emerald-600' : 'bg-red-600'
              }`}
            />
            <span>{message.text}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {activeChapter?.isReview ? (
            <div className="space-y-4">
              <div className="p-5 rounded-lg border border-[#E5E5E5] bg-[#FAFAFA] space-y-1">
                <h2 className="text-base font-semibold text-[#111111]">Tinjau Sebelum Mengirim</h2>
                <p className="text-xs text-[#666666]">
                  Periksa kembali seluruh data Anda. Setelah dikirim, formulir akan dikunci untuk
                  proses verifikasi panitia.
                </p>
              </div>

              {chapters
                .filter((ch) => !ch.isReview)
                .map((ch, idx) => (
                  <div
                    key={ch.title}
                    className="bg-white border border-[#E5E5E5] rounded-lg p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between pb-2.5 border-b border-[#E5E5E5]">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#666666] tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <h3 className="text-sm font-semibold text-[#111111]">{ch.title}</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMessage(null);
                          setCurrentStep(idx);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="text-xs font-semibold hover:underline"
                        style={{ color: 'var(--theme-accent)' }}
                      >
                        Ubah
                      </button>
                    </div>

                    <dl className="space-y-2 text-sm">
                      {ch.fields.map((f) => {
                        const rawVal = formData[f.name];
                        const displayVal =
                          f.type === 'image'
                            ? rawVal
                              ? 'File terunggah'
                              : '-'
                            : rawVal || '-';
                        const hasErr = Boolean(validateField(f, rawVal));
                        return (
                          <div
                            key={f.name}
                            className="flex flex-col sm:flex-row sm:justify-between gap-1 py-1 border-b border-[#F2F2F2] last:border-none"
                          >
                            <dt className="text-xs text-[#666666]">{f.label}</dt>
                            <dd
                              className={`text-xs font-medium ${
                                hasErr ? 'text-red-600' : 'text-[#111111]'
                              }`}
                            >
                              {hasErr && !rawVal ? 'Belum diisi (Wajib)' : String(displayVal)}
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  </div>
                ))}
            </div>
          ) : (
            <div className="bg-white border border-[#E5E5E5] rounded-lg p-5 sm:p-6">
              <DynamicFormRenderer
                schema={activeChapter?.fields || []}
                formData={formData}
                errors={errors}
                onChange={handleChange}
                minimalist
                onBlurValidate={handleBlurValidate}
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-2">
              {safeStepIndex > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessage(null);
                    setCurrentStep((prev) => Math.max(0, prev - 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  disabled={saving}
                  className="px-4 py-2.5 rounded-lg border border-[#E5E5E5] bg-white text-sm font-medium text-[#111111] hover:bg-[#FAFAFA] transition-colors"
                >
                  Sebelumnya
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={saving}
                className="px-4 py-2.5 rounded-lg border border-[#E5E5E5] bg-white text-sm font-medium text-[#666666] hover:text-[#111111] hover:bg-[#FAFAFA] transition-colors"
              >
                {saving ? 'Menyimpan...' : 'Simpan Draft'}
              </button>
            </div>

            {activeChapter?.isReview ? (
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 rounded-lg text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--theme-accent)',
                  color: 'var(--theme-accent-fg)',
                }}
              >
                {saving ? 'Mengirim...' : 'Kirim Pendaftaran'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleNextStep}
                className="px-6 py-2.5 rounded-lg text-sm font-semibold transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: 'var(--theme-accent)',
                  color: 'var(--theme-accent-fg)',
                }}
              >
                Lanjut
              </button>
            )}
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-slate-800">Formulir Pendaftaran</h2>
        <p className="text-slate-600 mt-1">Lengkapi semua data dengan benar dan teliti</p>
      </div>

      {message && (
        <div className={`mb-6 p-4 rounded-lg flex items-start gap-3 ${message.type === 'success' ? 'bg-emerald-50 border border-emerald-200' : 'bg-red-50 border border-red-200'
          }`}>
          {message.type === 'success' ? (
            <CheckCircle className="h-5 w-5 text-emerald-600 flex-shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
          )}
          <p className={`text-sm ${message.type === 'success' ? 'text-emerald-800' : 'text-red-800'}`}>
            {message.text}
          </p>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <DynamicFormRenderer
          schema={schema}
          formData={formData}
          errors={errors}
          onChange={handleChange}
        />

        <div className="mt-8 flex flex-col-reverse sm:flex-row gap-3 sm:gap-4 sm:justify-end">
          <button
            type="button"
            onClick={handleSaveDraft}
            disabled={saving}
            className="w-full sm:w-auto flex items-center justify-center gap-2 bg-slate-600 text-white px-6 py-3 rounded-lg hover:bg-slate-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="h-5 w-5" />
            {saving ? 'Menyimpan...' : 'Simpan Draft'}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto flex items-center justify-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Send className="h-5 w-5" />
            {saving ? 'Memproses...' : 'Submit Pendaftaran'}
          </button>
        </div>
      </form>
    </div>
  );
};
