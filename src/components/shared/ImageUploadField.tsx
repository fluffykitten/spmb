import React, { useState, useCallback, useEffect } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, X, Image as ImageIcon, CheckCircle, AlertCircle, FileText, ExternalLink } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { FormField } from '../../lib/defaultFormSchema';
import { getSignedImageUrl, isPdfPath } from '../../lib/imageHelpers';

interface ImageUploadFieldProps {
  field: FormField;
  value: string | null;
  onChange: (url: string | null) => void;
  userId: string;
  minimalist?: boolean;
}

export const ImageUploadField: React.FC<ImageUploadFieldProps> = ({
  field,
  value,
  onChange,
  userId,
  minimalist = false
}) => {
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(value);

  const maxSizeMB = field.imageConfig?.maxSizeMB || 5;
  const acceptedFormats = field.imageConfig?.acceptedFormats || ['image/jpeg', 'image/png'];
  const maxWidth = field.imageConfig?.maxWidth;
  const maxHeight = field.imageConfig?.maxHeight;

  const validateImage = async (file: File): Promise<boolean> => {
    if (!acceptedFormats.includes(file.type)) {
      setError(`Format tidak didukung. Gunakan ${acceptedFormats.map(f => f.split('/')[1].toUpperCase()).join(', ')}`);
      return false;
    }

    if (file.size > maxSizeMB * 1024 * 1024) {
      setError(`Ukuran file terlalu besar. Maksimal ${maxSizeMB}MB`);
      return false;
    }

    if (maxWidth || maxHeight) {
      if (file.type === 'application/pdf') return true;
      return new Promise((resolve) => {
        const img = document.createElement('img');
        img.onload = () => {
          if (maxWidth && img.width > maxWidth) {
            setError(`Lebar gambar terlalu besar. Maksimal ${maxWidth}px`);
            resolve(false);
            return;
          }
          if (maxHeight && img.height > maxHeight) {
            setError(`Tinggi gambar terlalu besar. Maksimal ${maxHeight}px`);
            resolve(false);
            return;
          }
          resolve(true);
        };
        img.src = URL.createObjectURL(file);
      });
    }

    return true;
  };

  const uploadImage = async (file: File) => {
    try {
      setUploading(true);
      setError(null);
      setUploadProgress(0);

      const isValid = await validateImage(file);
      if (!isValid) {
        setUploading(false);
        return;
      }

      setUploadProgress(25);

      const timestamp = Date.now();
      const fileExt = file.name.split('.').pop();
      const fileName = `${userId}/${field.name}_${timestamp}.${fileExt}`;

      setUploadProgress(50);

      const { error: uploadError } = await supabase.storage
        .from('applicant-images')
        .upload(fileName, file, {
          cacheControl: '3600',
          upsert: false
        });

      if (uploadError) {
        throw uploadError;
      }

      setUploadProgress(75);

      const signedUrl = await getSignedImageUrl(fileName);
      if (!signedUrl) {
        throw new Error('Gagal membuat signed URL');
      }

      setUploadProgress(100);
      setPreview(signedUrl);

      // Remove previous file in storage when replacing to avoid orphaned objects
      if (value && value !== fileName) {
        const oldPath = value.includes('applicant-images/')
          ? value.split('applicant-images/')[1]
          : value;
        if (oldPath && oldPath !== fileName) {
          await supabase.storage.from('applicant-images').remove([oldPath]).catch(() => {});
        }
      }

      onChange(fileName);
      setTimeout(() => setUploadProgress(0), 1000);
    } catch (err: any) {
      console.error('Error uploading image:', err);
      setError(err.message || 'Gagal mengupload gambar');
    } finally {
      setUploading(false);
    }
  };

  const removeImage = async () => {
    if (!value) return;

    try {
      const fileName = value.includes('applicant-images/')
        ? value.split('applicant-images/')[1]
        : value;

      await supabase.storage
        .from('applicant-images')
        .remove([fileName]);

      setPreview(null);
      onChange(null);
      setError(null);
    } catch (err: any) {
      console.error('Error removing image:', err);
      setError('Gagal menghapus gambar');
    }
  };

  useEffect(() => {
    const loadSignedUrl = async () => {
      if (value && !preview) {
        const signedUrl = await getSignedImageUrl(value);
        if (signedUrl) {
          setPreview(signedUrl);
        }
      }
    };

    loadSignedUrl();
  }, [value]);

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      uploadImage(acceptedFiles[0]);
    }
  }, [field, userId]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: acceptedFormats.reduce((acc, format) => {
      acc[format] = [];
      return acc;
    }, {} as Record<string, string[]>),
    multiple: false,
    disabled: uploading
  });

  if (preview) {
    const isPdf = isPdfPath(value) || isPdfPath(preview);
    if (minimalist) {
      return (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-[#E5E5E5] bg-[#FAFAFA]">
            <div className="flex items-center gap-3 min-w-0">
              {isPdf ? (
                <div className="h-11 w-11 rounded border border-[#E5E5E5] bg-white flex items-center justify-center flex-shrink-0">
                  <FileText className="h-5 w-5 text-[#111111]" />
                </div>
              ) : (
                <img
                  src={preview}
                  alt={field.label}
                  className="h-11 w-11 rounded object-cover border border-[#E5E5E5] flex-shrink-0 bg-white"
                />
              )}
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#111111] truncate">{field.label}</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xs text-[#666666] flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 flex-shrink-0" />
                    File terunggah
                  </span>
                  <a
                    href={preview}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-[#111111] underline"
                  >
                    Lihat <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            </div>
            {!uploading && (
              <div className="flex items-center gap-2 flex-shrink-0">
                <div {...getRootProps()}>
                  <input {...getInputProps()} />
                  <button
                    type="button"
                    className="px-2.5 py-1.5 text-xs font-medium border border-[#E5E5E5] bg-white rounded-md text-[#111111] hover:bg-neutral-50"
                  >
                    Ganti
                  </button>
                </div>
                <button
                  type="button"
                  onClick={removeImage}
                  className="px-2.5 py-1.5 text-xs font-medium border border-[#E5E5E5] bg-white rounded-md text-red-600 hover:bg-red-50"
                >
                  Hapus
                </button>
              </div>
            )}
          </div>
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        <div className="relative rounded-lg border-2 border-slate-200 overflow-hidden bg-slate-50">
          {isPdf ? (
            <div className="p-8 flex flex-col items-center justify-center gap-3">
              <FileText className="h-12 w-12 text-slate-600" />
              <a
                href={preview}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline"
              >
                Buka Dokumen PDF <ExternalLink className="h-4 w-4" />
              </a>
            </div>
          ) : (
            <img
              src={preview}
              alt={field.label}
              className="w-full h-64 object-contain"
            />
          )}
          {!uploading && (
            <button
              type="button"
              onClick={removeImage}
              className="absolute top-2 right-2 p-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors shadow-lg"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 text-sm text-emerald-700">
          <CheckCircle className="h-4 w-4" />
          <span>Gambar berhasil diupload</span>
        </div>
      </div>
    );
  }

  if (minimalist) {
    return (
      <div className="space-y-2">
        <div
          {...getRootProps()}
          className={`border border-dashed rounded-lg p-5 text-center cursor-pointer transition-colors ${
            isDragActive
              ? 'border-[#111111] bg-white'
              : 'border-[#D4D4D4] bg-[#FAFAFA] hover:border-[#999999]'
          } ${uploading ? 'opacity-60 cursor-not-allowed' : ''}`}
        >
          <input {...getInputProps()} />
          {uploading ? (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#111111] tabular-nums">
                Mengunggah... {uploadProgress}%
              </p>
              <div className="max-w-xs mx-auto bg-[#E5E5E5] h-[2px] overflow-hidden">
                <div
                  className="h-full transition-all duration-300"
                  style={{ width: `${uploadProgress}%`, backgroundColor: 'var(--theme-accent)' }}
                />
              </div>
            </div>
          ) : isDragActive ? (
            <p className="text-sm font-medium text-[#111111]">Lepaskan file di sini...</p>
          ) : (
            <div className="space-y-1">
              <p className="text-sm font-medium text-[#111111]">
                Klik atau seret file untuk mengunggah
              </p>
              <p className="text-xs text-[#666666] tabular-nums">
                {acceptedFormats.map((f) => f.split('/')[1].toUpperCase()).join('/')}, maks{' '}
                {maxSizeMB} MB
                {(maxWidth || maxHeight) && ` · maks ${maxWidth || '∞'}x${maxHeight || '∞'}px`}
              </p>
            </div>
          )}
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div
        {...getRootProps()}
        className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
          isDragActive
            ? 'border-blue-500 bg-blue-50'
            : 'border-slate-300 hover:border-blue-400 bg-slate-50'
        } ${uploading ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <input {...getInputProps()} />
        <ImageIcon className="h-12 w-12 text-slate-400 mx-auto mb-3" />
        {uploading ? (
          <>
            <p className="text-sm font-medium text-slate-700 mb-2">
              Mengupload... {uploadProgress}%
            </p>
            <div className="max-w-xs mx-auto bg-slate-200 rounded-full h-2 overflow-hidden">
              <div
                className="bg-blue-600 h-full transition-all duration-300"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </>
        ) : isDragActive ? (
          <p className="text-sm font-medium text-blue-700">
            Lepaskan file di sini...
          </p>
        ) : (
          <>
            <p className="text-sm font-medium text-slate-700 mb-1">
              <Upload className="h-4 w-4 inline mr-1" />
              Klik atau drag & drop untuk upload
            </p>
            <p className="text-xs text-slate-500">
              {acceptedFormats.map(f => f.split('/')[1].toUpperCase()).join(', ')} •
              Maksimal {maxSizeMB}MB
              {(maxWidth || maxHeight) && (
                <> • Maks {maxWidth || '∞'}x{maxHeight || '∞'}px</>
              )}
            </p>
          </>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
          <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
};
