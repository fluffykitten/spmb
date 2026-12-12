import React from 'react';

interface MonitoringStatusBadgeProps {
  status: string | null | undefined;
  type: 'form' | 'download' | 'interview' | 'exam' | 'payment';
}

export const MonitoringStatusBadge: React.FC<MonitoringStatusBadgeProps> = ({ status, type }) => {
  if (!status) {
    return (
      <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
        Belum Ada
      </span>
    );
  }

  const getStatusConfig = (): Record<string, { bg: string; text: string; label: string }> => {
    switch (type) {
      case 'form':
        return {
          draft: { bg: 'bg-slate-100', text: 'text-slate-700', label: 'Draft' },
          submitted: { bg: 'bg-blue-100', text: 'text-blue-700', label: 'Terkirim' },
          reviewed: { bg: 'bg-amber-100', text: 'text-amber-700', label: 'Direview' },
          approved: { bg: 'bg-emerald-100', text: 'text-emerald-700', label: 'Diterima' },
          rejected: { bg: 'bg-red-100', text: 'text-red-700', label: 'Ditolak' },
        };
      case 'download':
        return {
          none: { bg: 'bg-slate-100', text: 'text-slate-700', label: 'Belum Unduh' },
          partial: { bg: 'bg-amber-100', text: 'text-amber-700', label: 'Sebagian' },
          complete: { bg: 'bg-emerald-100', text: 'text-emerald-700', label: 'Lengkap' },
        };
      case 'interview':
        return {
          not_scheduled: { bg: 'bg-slate-100', text: 'text-slate-700', label: 'Belum Dijadwalkan' },
          pending_review: { bg: 'bg-blue-100', text: 'text-blue-700', label: 'Menunggu Review' },
          revision_requested: { bg: 'bg-amber-100', text: 'text-amber-700', label: 'Perlu Revisi' },
          approved: { bg: 'bg-emerald-100', text: 'text-emerald-700', label: 'Disetujui' },
          scheduled: { bg: 'bg-blue-100', text: 'text-blue-700', label: 'Dijadwalkan' },
          completed: { bg: 'bg-emerald-100', text: 'text-emerald-700', label: 'Selesai' },
          rejected: { bg: 'bg-red-100', text: 'text-red-700', label: 'Ditolak' },
          cancelled: { bg: 'bg-slate-100', text: 'text-slate-700', label: 'Dibatalkan' },
          skipped: { bg: 'bg-slate-100', text: 'text-slate-700', label: 'Dilewati' },
        };
      case 'exam':
        return {
          not_assigned: { bg: 'bg-slate-100', text: 'text-slate-700', label: 'Belum Ujian' },
          in_progress: { bg: 'bg-blue-100', text: 'text-blue-700', label: 'Sedang Ujian' },
          completed: { bg: 'bg-emerald-100', text: 'text-emerald-700', label: 'Lulus' },
          failed: { bg: 'bg-red-100', text: 'text-red-700', label: 'Tidak Lulus' },
        };
      case 'payment':
        return {
          unpaid: { bg: 'bg-red-100', text: 'text-red-700', label: 'Belum Bayar' },
          partial: { bg: 'bg-amber-100', text: 'text-amber-700', label: 'Cicilan' },
          paid: { bg: 'bg-emerald-100', text: 'text-emerald-700', label: 'Lunas' },
          waived: { bg: 'bg-blue-100', text: 'text-blue-700', label: 'Dibebaskan' },
        };
      default:
        return {};
    }
  };

  const statusConfig = getStatusConfig();
  const config = statusConfig[status.toLowerCase()] || {
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    label: status
  };

  return (
    <span className={`px-2 py-1 rounded-full text-xs font-medium ${config.bg} ${config.text}`}>
      {config.label}
    </span>
  );
};
