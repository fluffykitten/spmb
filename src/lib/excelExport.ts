import ExcelJS from 'exceljs';
import { supabase } from './supabase';
import { FIELD_NAMES } from './fieldConstants';
import { isImagePath } from './imageHelpers';

interface Applicant {
  id: string;
  user_id: string;
  status: string;
  registration_number: string | null;
  dynamic_data: Record<string, any>;
  created_at: string;
  updated_at: string;
  profiles?: {
    role: string;
    email: string;
    full_name: string;
  };
}

export interface MonitoringExportRow {
  user_id: string;
  full_name: string;
  email: string;
  phone_number: string | null;
  applicant_id: string | null;
  registration_number: string | null;
  form_status: string | null;
  application_date: string | null;
  interview_status: string | null;
  interview_score: number | null;
  exam_status: string | null;
  exam_score: number | null;
  final_score: number | null;
  documents_downloaded_count: number;
  total_documents_count: number;
  exam_attempts_count: number;
  entrance_fee_status: string | null;
  entrance_fee_paid: number | null;
  entrance_fee_total: number | null;
  administration_fee_status: string | null;
  administration_fee_paid: number | null;
  administration_fee_total: number | null;
}

export interface ExamTokenExportRow {
  token_code: string;
  token_type: 'single_use' | 'multi_use' | 'unlimited' | string;
  is_active: boolean;
  max_uses: number | null;
  current_uses: number;
  allowed_attempts: number;
  valid_from: string;
  valid_until: string | null;
  created_at: string;
  applicant?: {
    full_name: string;
    registration_number: string;
  };
}

export interface ExportQualityReport {
  totalRecords: number;
  missingEmail: number;
  missingPhone: number;
  missingParentPhone: number;
  fieldsFound: {
    phoneStandard: number;
    phoneLegacy: number;
    parentPhoneStandard: number;
    parentPhoneLegacy: number;
  };
}

type StatusSemantic = 'success' | 'warning' | 'danger' | 'neutral';

const CURRENCY_FORMAT = '"Rp" #,##0';

const PRIORITIZED_DYNAMIC_KEYS: string[] = [
  FIELD_NAMES.NAMA_LENGKAP,
  'full_name',
  FIELD_NAMES.NISN,
  FIELD_NAMES.NIK,
  FIELD_NAMES.JENIS_KELAMIN,
  FIELD_NAMES.TEMPAT_LAHIR,
  FIELD_NAMES.TANGGAL_LAHIR,
  FIELD_NAMES.AGAMA,
  FIELD_NAMES.ASAL_SEKOLAH,
  FIELD_NAMES.NO_TELEPON,
  'phone_number',
  'telepon',
  'no_hp',
  FIELD_NAMES.ALAMAT,
  FIELD_NAMES.RT,
  FIELD_NAMES.RW,
  FIELD_NAMES.KELURAHAN,
  FIELD_NAMES.KECAMATAN,
  FIELD_NAMES.KOTA,
  FIELD_NAMES.PROVINSI,
  FIELD_NAMES.KODE_POS,
  FIELD_NAMES.NAMA_AYAH,
  FIELD_NAMES.PEKERJAAN_AYAH,
  FIELD_NAMES.NAMA_IBU,
  FIELD_NAMES.PEKERJAAN_IBU,
  FIELD_NAMES.PENGHASILAN_ORTU,
  FIELD_NAMES.NO_TELEPON_ORTU,
  'no_hp_ortu',
];

const KEY_LABEL_OVERRIDES: Record<string, string> = {
  [FIELD_NAMES.NAMA_LENGKAP]: 'Nama Lengkap',
  full_name: 'Nama Lengkap',
  [FIELD_NAMES.NISN]: 'NISN',
  [FIELD_NAMES.NIK]: 'NIK',
  [FIELD_NAMES.JENIS_KELAMIN]: 'Jenis Kelamin',
  [FIELD_NAMES.TEMPAT_LAHIR]: 'Tempat Lahir',
  [FIELD_NAMES.TANGGAL_LAHIR]: 'Tanggal Lahir',
  [FIELD_NAMES.AGAMA]: 'Agama',
  [FIELD_NAMES.ASAL_SEKOLAH]: 'Asal Sekolah',
  [FIELD_NAMES.NO_TELEPON]: 'No. HP Siswa',
  phone_number: 'No. HP Siswa',
  [FIELD_NAMES.ALAMAT]: 'Alamat',
  [FIELD_NAMES.NAMA_AYAH]: 'Nama Ayah',
  [FIELD_NAMES.PEKERJAAN_AYAH]: 'Pekerjaan Ayah',
  [FIELD_NAMES.NAMA_IBU]: 'Nama Ibu',
  [FIELD_NAMES.PEKERJAAN_IBU]: 'Pekerjaan Ibu',
  [FIELD_NAMES.PENGHASILAN_ORTU]: 'Penghasilan Orang Tua',
  [FIELD_NAMES.NO_TELEPON_ORTU]: 'No. HP Orang Tua',
};

const TEXT_FORMAT_DYNAMIC_KEYS = new Set<string>([
  FIELD_NAMES.NISN,
  FIELD_NAMES.NIK,
  FIELD_NAMES.NO_TELEPON,
  'phone_number',
  'telepon',
  'no_hp',
  FIELD_NAMES.NO_TELEPON_ORTU,
  'no_hp_ortu',
  'kode_pos',
]);

function sanitizeExcelText(val: unknown): string {
  if (val === null || val === undefined || val === '') return '-';
  const str = typeof val === 'string' ? val : String(val);
  const trimmed = str.trim();
  if (!trimmed) return '-';
  // Prevent Excel formula injection when string starts with formula prefix
  if (/^[=+\-@]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

function formatDateTimeId(dateString?: string | null): string {
  if (!dateString) return '-';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateOnlyId(dateString?: string | null): string {
  if (!dateString) return '-';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatColumnName(fieldName: string): string {
  if (KEY_LABEL_OVERRIDES[fieldName]) {
    return KEY_LABEL_OVERRIDES[fieldName];
  }
  return fieldName
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function mapFormStatusLabel(status?: string | null): {
  label: string;
  semantic: StatusSemantic;
} {
  switch (status) {
    case 'approved':
    case 'accepted':
      return { label: 'Diterima', semantic: 'success' };
    case 'submitted':
      return { label: 'Menunggu Verifikasi', semantic: 'warning' };
    case 'review':
    case 'reviewed':
      return { label: 'Dalam Review', semantic: 'warning' };
    case 'rejected':
      return { label: 'Ditolak', semantic: 'danger' };
    case 'draft':
      return { label: 'Draft', semantic: 'neutral' };
    default:
      return { label: 'Belum Ada', semantic: 'neutral' };
  }
}

function mapPaymentStatusLabel(status?: string | null): {
  label: string;
  semantic: StatusSemantic;
} {
  switch (status) {
    case 'paid':
      return { label: 'Lunas', semantic: 'success' };
    case 'waived':
      return { label: 'Dibebaskan', semantic: 'success' };
    case 'partial':
      return { label: 'Sebagian', semantic: 'warning' };
    case 'unpaid':
      return { label: 'Belum Bayar', semantic: 'danger' };
    default:
      return { label: '-', semantic: 'neutral' };
  }
}

function mapProcessStatusLabel(
  status: string | null | undefined,
  kind: 'interview' | 'exam',
): { label: string; semantic: StatusSemantic } {
  switch (status) {
    case 'completed':
      return { label: 'Selesai', semantic: 'success' };
    case 'scheduled':
      return { label: 'Terjadwal', semantic: 'warning' };
    case 'in_progress':
      return { label: 'Sedang Berlangsung', semantic: 'warning' };
    case 'not_scheduled':
      return { label: 'Belum Dijadwalkan', semantic: 'neutral' };
    case 'not_assigned':
      return { label: 'Belum Mengikuti', semantic: 'neutral' };
    default:
      return {
        label: kind === 'interview' ? 'Belum Dijadwalkan' : 'Belum Ujian',
        semantic: 'neutral',
      };
  }
}

async function fetchSchoolReportMeta(): Promise<{ schoolName: string; academicYear: string }> {
  try {
    const { data } = await supabase
      .from('app_config')
      .select('key, value')
      .in('key', ['school_name', 'academic_year']);

    let schoolName = 'SPMB Online';
    let academicYear = '';
    for (const row of data || []) {
      if (row.key === 'school_name' && typeof row.value === 'string' && row.value.trim()) {
        schoolName = row.value.trim();
      }
      if (row.key === 'academic_year' && typeof row.value === 'string' && row.value.trim()) {
        academicYear = row.value.trim();
      }
    }
    return { schoolName, academicYear };
  } catch {
    return { schoolName: 'SPMB Online', academicYear: '' };
  }
}

function addReportBanner(
  sheet: ExcelJS.Worksheet,
  schoolName: string,
  title: string,
  subtitle: string,
  colCount: number,
): number {
  const safeColCount = Math.max(colCount, 2);
  const lastColLetter = sheet.getColumn(safeColCount).letter;

  sheet.mergeCells(`A1:${lastColLetter}1`);
  const r1 = sheet.getCell('A1');
  r1.value = schoolName.toUpperCase();
  r1.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF475569' } };
  r1.alignment = { vertical: 'middle', horizontal: 'left' };
  sheet.getRow(1).height = 20;

  sheet.mergeCells(`A2:${lastColLetter}2`);
  const r2 = sheet.getCell('A2');
  r2.value = title;
  r2.font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FF0F172A' } };
  r2.alignment = { vertical: 'middle', horizontal: 'left' };
  sheet.getRow(2).height = 26;

  sheet.mergeCells(`A3:${lastColLetter}3`);
  const r3 = sheet.getCell('A3');
  r3.value = subtitle;
  r3.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF64748B' } };
  r3.alignment = { vertical: 'middle', horizontal: 'left' };
  r3.border = { bottom: { style: 'medium', color: { argb: 'FF0F766E' } } };
  sheet.getRow(3).height = 20;

  // Spacer row 4
  sheet.getRow(4).height = 10;
  return 5; // table header row index
}

function styleTableHeader(row: ExcelJS.Row) {
  row.height = 28;
  row.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E3A5F' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF1E3A5F' } },
      bottom: { style: 'thin', color: { argb: 'FF1E3A5F' } },
      left: { style: 'thin', color: { argb: 'FF334E68' } },
      right: { style: 'thin', color: { argb: 'FF334E68' } },
    };
  });
}

function applyZebraAndBorders(
  sheet: ExcelJS.Worksheet,
  startRow: number,
  endRow: number,
  colCount: number,
) {
  for (let r = startRow; r <= endRow; r++) {
    const row = sheet.getRow(r);
    const isEven = (r - startRow) % 2 === 1;
    row.height = 22;
    for (let c = 1; c <= colCount; c++) {
      const cell = row.getCell(c);
      if (!cell.fill || cell.fill.type !== 'pattern') {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: isEven ? 'FFF8FAFC' : 'FFFFFFFF' },
        };
      }
      if (!cell.font) {
        cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } };
      }
      cell.alignment = {
        ...cell.alignment,
        vertical: 'middle',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    }
  }
}

function styleStatusCell(cell: ExcelJS.Cell, semantic: StatusSemantic) {
  const palette: Record<StatusSemantic, { bg: string; fg: string }> = {
    success: { bg: 'FFDCFCE7', fg: 'FF166534' },
    warning: { bg: 'FFFEF3C7', fg: 'FF92400E' },
    danger: { bg: 'FFFEE2E2', fg: 'FF991B1B' },
    neutral: { bg: 'FFF1F5F9', fg: 'FF475569' },
  };
  const { bg, fg } = palette[semantic];
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
  cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: fg } };
  cell.alignment = { horizontal: 'center', vertical: 'middle' };
}

function autoFitColumns(
  sheet: ExcelJS.Worksheet,
  headerRowIndex: number,
  minWidth = 10,
  maxWidth = 42,
) {
  sheet.columns.forEach((col, idx) => {
    let longest = minWidth;
    col.eachCell?.({ includeEmpty: false }, (cell, rowNumber) => {
      if (rowNumber < headerRowIndex) return;
      const raw = cell.value;
      if (raw && typeof raw === 'object' && 'formula' in raw) {
        longest = Math.max(longest, 18);
        return;
      }
      const len = raw ? String(raw).split('\n')[0].length + 4 : 0;
      if (len > longest) longest = len;
    });
    col.width = Math.min(Math.max(longest, idx === 0 ? 6 : minWidth), maxWidth);
  });
}

async function saveWorkbook(workbook: ExcelJS.Workbook, filenameWithExt: string) {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filenameWithExt;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// =========================================================================
// 1. Data Pendaftar Export
// =========================================================================
export const exportApplicantsToExcel = async (
  applicants: Applicant[],
  filename: string = 'Data_Pendaftar',
): Promise<ExportQualityReport> => {
  const qualityReport: ExportQualityReport = {
    totalRecords: applicants.length,
    missingEmail: 0,
    missingPhone: 0,
    missingParentPhone: 0,
    fieldsFound: {
      phoneStandard: 0,
      phoneLegacy: 0,
      parentPhoneStandard: 0,
      parentPhoneLegacy: 0,
    },
  };

  const discoveredKeys = new Set<string>();
  applicants.forEach((a) => {
    if (a.dynamic_data) {
      Object.keys(a.dynamic_data).forEach((k) => discoveredKeys.add(k));
    }
  });

  const orderedDynamicKeys: string[] = [];
  for (const key of PRIORITIZED_DYNAMIC_KEYS) {
    if (discoveredKeys.has(key)) {
      orderedDynamicKeys.push(key);
      discoveredKeys.delete(key);
    }
  }
  const remainingKeys = Array.from(discoveredKeys).sort((a, b) => a.localeCompare(b));
  const finalDynamicKeys = [...orderedDynamicKeys, ...remainingKeys];

  // Collect quality metrics while preparing rows
  const dataRows = applicants.map((applicant, index) => {
    const dd = applicant.dynamic_data || {};
    const email = applicant.profiles?.email || '';
    if (!email) qualityReport.missingEmail++;

    const phoneStandard = dd[FIELD_NAMES.NO_TELEPON];
    const phoneLegacy = dd.no_hp || dd.telepon || dd.phone_number;
    if (phoneStandard) qualityReport.fieldsFound.phoneStandard++;
    else if (phoneLegacy) qualityReport.fieldsFound.phoneLegacy++;
    else qualityReport.missingPhone++;

    const parentPhoneStandard = dd[FIELD_NAMES.NO_TELEPON_ORTU];
    const parentPhoneLegacy = dd.no_hp_ortu || dd.orang_tua?.no_hp;
    if (parentPhoneStandard) qualityReport.fieldsFound.parentPhoneStandard++;
    else if (parentPhoneLegacy) qualityReport.fieldsFound.parentPhoneLegacy++;
    else qualityReport.missingParentPhone++;

    const statusInfo = mapFormStatusLabel(applicant.status);

    return {
      no: index + 1,
      registrationNumber: sanitizeExcelText(applicant.registration_number),
      email: sanitizeExcelText(email || '-'),
      statusInfo,
      createdAt: formatDateTimeId(applicant.created_at),
      updatedAt: formatDateTimeId(applicant.updated_at),
      dynamicValues: finalDynamicKeys.map((key) => {
        const val = dd[key];
        if (val === null || val === undefined || val === '') return '-';
        if (isImagePath(val)) return 'Terunggah';
        if (typeof val === 'object') return sanitizeExcelText(JSON.stringify(val));
        return sanitizeExcelText(val);
      }),
    };
  });

  const { schoolName, academicYear } = await fetchSchoolReportMeta();
  const exportTime = formatDateTimeId(new Date().toISOString());
  const subtitle = `Tahun Pelajaran: ${academicYear || '-'}  |  Diekspor: ${exportTime}  |  Total: ${applicants.length} pendaftar`;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = schoolName;
  workbook.created = new Date();

  // Sheet 1: Ringkasan & Statistik
  const statsSheet = workbook.addWorksheet('Ringkasan & Statistik');
  const statsHeaderRowIdx = addReportBanner(
    statsSheet,
    schoolName,
    'Ringkasan Statistik Pendaftar SPMB',
    subtitle,
    4,
  );

  const statsHeaders = ['Kategori / Status', 'Jumlah', 'Persentase', 'Keterangan'];
  const sHeader = statsSheet.getRow(statsHeaderRowIdx);
  sHeader.values = statsHeaders;
  styleTableHeader(sHeader);

  const countByStatus = (target: string[]) =>
    applicants.filter((a) => target.includes(a.status)).length;

  const totalCount = applicants.length;
  const statsRows: Array<[string, number, string, string]> = [
    ['Total Pendaftar', totalCount, totalCount > 0 ? '100.0%' : '0.0%', 'Seluruh data yang diekspor'],
    [
      'Diterima',
      countByStatus(['approved', 'accepted']),
      totalCount > 0 ? `${((countByStatus(['approved', 'accepted']) / totalCount) * 100).toFixed(1)}%` : '0.0%',
      'Sudah disetujui / lulus',
    ],
    [
      'Menunggu Verifikasi',
      countByStatus(['submitted']),
      totalCount > 0 ? `${((countByStatus(['submitted']) / totalCount) * 100).toFixed(1)}%` : '0.0%',
      'Sudah dikirim oleh siswa',
    ],
    [
      'Dalam Review',
      countByStatus(['review', 'reviewed']),
      totalCount > 0 ? `${((countByStatus(['review', 'reviewed']) / totalCount) * 100).toFixed(1)}%` : '0.0%',
      'Sedang diperiksa panitia',
    ],
    [
      'Draft',
      countByStatus(['draft']),
      totalCount > 0 ? `${((countByStatus(['draft']) / totalCount) * 100).toFixed(1)}%` : '0.0%',
      'Belum disubmit siswa',
    ],
    [
      'Ditolak',
      countByStatus(['rejected']),
      totalCount > 0 ? `${((countByStatus(['rejected']) / totalCount) * 100).toFixed(1)}%` : '0.0%',
      'Tidak lolos / ditolak',
    ],
  ];

  statsRows.forEach((vals, idx) => {
    const r = statsSheet.getRow(statsHeaderRowIdx + 1 + idx);
    r.values = vals;
    r.getCell(2).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(2).numFmt = '#,##0';
    r.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
  });
  applyZebraAndBorders(statsSheet, statsHeaderRowIdx + 1, statsHeaderRowIdx + statsRows.length, 4);

  // Quality Report table below
  const qTitleRowIdx = statsHeaderRowIdx + statsRows.length + 2;
  statsSheet.mergeCells(`A${qTitleRowIdx}:D${qTitleRowIdx}`);
  const qTitleCell = statsSheet.getCell(`A${qTitleRowIdx}`);
  qTitleCell.value = 'Kelengkapan Data Kontak';
  qTitleCell.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF0F172A' } };

  const qHeaderIdx = qTitleRowIdx + 1;
  const qHeader = statsSheet.getRow(qHeaderIdx);
  qHeader.values = ['Field Kontak', 'Lengkap', 'Kosong', 'Catatan'];
  styleTableHeader(qHeader);

  const qRows: Array<[string, number, number, string]> = [
    ['Email Akun', totalCount - qualityReport.missingEmail, qualityReport.missingEmail, 'Email login akun siswa'],
    ['No. HP Siswa', totalCount - qualityReport.missingPhone, qualityReport.missingPhone, 'Untuk notifikasi WA siswa'],
    ['No. HP Orang Tua', totalCount - qualityReport.missingParentPhone, qualityReport.missingParentPhone, 'Kontak orang tua / wali'],
  ];

  qRows.forEach((vals, idx) => {
    const r = statsSheet.getRow(qHeaderIdx + 1 + idx);
    r.values = vals;
    r.getCell(2).numFmt = '#,##0';
    r.getCell(3).numFmt = '#,##0';
    r.getCell(2).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
  });
  applyZebraAndBorders(statsSheet, qHeaderIdx + 1, qHeaderIdx + qRows.length, 4);
  statsSheet.columns = [{ width: 24 }, { width: 14 }, { width: 14 }, { width: 32 }];

  // Sheet 2: Data Pendaftar
  const dataSheet = workbook.addWorksheet('Data Pendaftar');
  const dynamicHeaders = finalDynamicKeys.map((k) => formatColumnName(k));
  const fullHeaders = [
    'No',
    'No. Pendaftaran',
    ...dynamicHeaders,
    'Email',
    'Status',
    'Tanggal Daftar',
    'Terakhir Update',
  ];

  const headerRowIdx = addReportBanner(
    dataSheet,
    schoolName,
    `Laporan ${filename.replace(/_/g, ' ')}`,
    subtitle,
    fullHeaders.length,
  );

  const headerRow = dataSheet.getRow(headerRowIdx);
  headerRow.values = fullHeaders;
  styleTableHeader(headerRow);

  const statusColIdx = 2 + dynamicHeaders.length + 2;

  dataRows.forEach((item, idx) => {
    const rowIdx = headerRowIdx + 1 + idx;
    const row = dataSheet.getRow(rowIdx);
    row.values = [
      item.no,
      item.registrationNumber,
      ...item.dynamicValues,
      item.email,
      item.statusInfo.label,
      item.createdAt,
      item.updatedAt,
    ];

    row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell(2).numFmt = '@';

    finalDynamicKeys.forEach((key, dIdx) => {
      if (TEXT_FORMAT_DYNAMIC_KEYS.has(key)) {
        row.getCell(3 + dIdx).numFmt = '@';
      }
    });

    styleStatusCell(row.getCell(statusColIdx), item.statusInfo.semantic);
  });

  if (dataRows.length > 0) {
    applyZebraAndBorders(
      dataSheet,
      headerRowIdx + 1,
      headerRowIdx + dataRows.length,
      fullHeaders.length,
    );
  }

  dataSheet.views = [{ state: 'frozen', ySplit: headerRowIdx }];
  dataSheet.autoFilter = {
    from: { row: headerRowIdx, column: 1 },
    to: { row: headerRowIdx, column: fullHeaders.length },
  };
  autoFitColumns(dataSheet, headerRowIdx, 12, 42);

  const timestamp = new Date().toISOString().slice(0, 10);
  await saveWorkbook(workbook, `${filename}_${timestamp}.xlsx`);

  return qualityReport;
};

export const exportAcceptedApplicantsToExcel = async (
  applicants: Applicant[],
): Promise<ExportQualityReport> => {
  const acceptedApplicants = applicants.filter(
    (a) => a.status === 'approved' || a.status === 'accepted',
  );
  return exportApplicantsToExcel(acceptedApplicants, 'Pendaftar_Diterima');
};

// =========================================================================
// 2. Monitoring Siswa Export
// =========================================================================
export const exportMonitoringToExcel = async (
  rows: MonitoringExportRow[],
  wawancaraMap: Record<string, { status: string; score: number }>,
  options?: { academicYearName?: string; filterSummary?: string },
): Promise<void> => {
  const { schoolName, academicYear } = await fetchSchoolReportMeta();
  const exportTime = formatDateTimeId(new Date().toISOString());
  const yearDisplay = options?.academicYearName || academicYear || '-';
  const subtitle = `Tahun Pelajaran: ${yearDisplay}  |  Filter: ${options?.filterSummary || 'Semua Siswa'}  |  Diekspor: ${exportTime}`;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = schoolName;
  workbook.created = new Date();

  // Sheet 1: Ringkasan Monitoring
  const summarySheet = workbook.addWorksheet('Ringkasan Monitoring');
  const sHeaderIdx = addReportBanner(
    summarySheet,
    schoolName,
    'Ringkasan Monitoring & Keuangan Siswa',
    subtitle,
    3,
  );
  const sHeader = summarySheet.getRow(sHeaderIdx);
  sHeader.values = ['Indikator Monitoring', 'Nilai', 'Keterangan'];
  styleTableHeader(sHeader);

  const totalUsers = rows.length;
  const approvedCount = rows.filter((r) => r.form_status === 'approved').length;
  const interviewDoneCount = rows.filter(
    (r) =>
      r.interview_status === 'completed' ||
      (r.applicant_id && wawancaraMap[r.applicant_id]?.status === 'completed'),
  ).length;
  const examDoneCount = rows.filter((r) => r.exam_status === 'completed').length;

  const totalEntranceBill = rows.reduce((sum, r) => sum + (Number(r.entrance_fee_total) || 0), 0);
  const totalEntrancePaid = rows.reduce((sum, r) => sum + (Number(r.entrance_fee_paid) || 0), 0);
  const totalAdminBill = rows.reduce(
    (sum, r) => sum + (Number(r.administration_fee_total) || 0),
    0,
  );
  const totalAdminPaid = rows.reduce(
    (sum, r) => sum + (Number(r.administration_fee_paid) || 0),
    0,
  );

  const funnelRows: Array<{ label: string; value: number; isCurrency: boolean; note: string }> = [
    { label: 'Total Siswa / Akun', value: totalUsers, isCurrency: false, note: 'Sesuai filter aktif' },
    { label: 'Formulir Diterima', value: approvedCount, isCurrency: false, note: 'Status formulir approved' },
    { label: 'Wawancara Selesai', value: interviewDoneCount, isCurrency: false, note: 'Sudah dinilai atau selesai' },
    { label: 'Ujian Selesai', value: examDoneCount, isCurrency: false, note: 'Sudah menyelesaikan ujian' },
    { label: 'Total Tagihan Uang Masuk', value: totalEntranceBill, isCurrency: true, note: 'Akumulasi seluruh siswa' },
    { label: 'Total Uang Masuk Dibayar', value: totalEntrancePaid, isCurrency: true, note: 'Sudah dibayarkan' },
    {
      label: 'Sisa Tagihan Uang Masuk',
      value: Math.max(0, totalEntranceBill - totalEntrancePaid),
      isCurrency: true,
      note: 'Belum terbayar',
    },
    { label: 'Total Tagihan Biaya Admin', value: totalAdminBill, isCurrency: true, note: 'Akumulasi seluruh siswa' },
    { label: 'Total Biaya Admin Dibayar', value: totalAdminPaid, isCurrency: true, note: 'Sudah dibayarkan' },
    {
      label: 'Sisa Tagihan Biaya Admin',
      value: Math.max(0, totalAdminBill - totalAdminPaid),
      isCurrency: true,
      note: 'Belum terbayar',
    },
  ];

  funnelRows.forEach((item, idx) => {
    const r = summarySheet.getRow(sHeaderIdx + 1 + idx);
    r.values = [item.label, item.value, item.note];
    const valCell = r.getCell(2);
    valCell.alignment = { horizontal: 'right', vertical: 'middle' };
    valCell.numFmt = item.isCurrency ? CURRENCY_FORMAT : '#,##0';
    valCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
  });
  applyZebraAndBorders(summarySheet, sHeaderIdx + 1, sHeaderIdx + funnelRows.length, 3);
  summarySheet.columns = [{ width: 30 }, { width: 22 }, { width: 32 }];

  // Sheet 2: Detail Monitoring Siswa
  const detailSheet = workbook.addWorksheet('Detail Monitoring Siswa');
  const headers = [
    'No',
    'Nama Lengkap',
    'Email',
    'No. HP',
    'No. Registrasi',
    'Status Formulir',
    'Tanggal Daftar',
    'Dokumen',
    'Status Wawancara',
    'Nilai Wawancara',
    'Status Ujian',
    'Percobaan Ujian',
    'Nilai Ujian',
    'Status Uang Masuk',
    'Tagihan Uang Masuk',
    'Uang Masuk Dibayar',
    'Sisa Uang Masuk',
    'Status Biaya Admin',
    'Tagihan Biaya Admin',
    'Biaya Admin Dibayar',
    'Sisa Biaya Admin',
    'Nilai Akhir',
  ];

  const headerIdx = addReportBanner(
    detailSheet,
    schoolName,
    'Laporan Detail Monitoring Siswa',
    subtitle,
    headers.length,
  );

  const dHeader = detailSheet.getRow(headerIdx);
  dHeader.values = headers;
  styleTableHeader(dHeader);

  const firstDataRow = headerIdx + 1;

  rows.forEach((item, idx) => {
    const rowIdx = firstDataRow + idx;
    const wawancara = item.applicant_id ? wawancaraMap[item.applicant_id] : undefined;
    const effectiveInterviewScore =
      wawancara?.status === 'completed'
        ? Number(wawancara.score.toFixed(2))
        : item.interview_score ?? null;

    const formInfo = mapFormStatusLabel(item.form_status);
    const interviewInfo = mapProcessStatusLabel(
      wawancara?.status === 'completed' ? 'completed' : item.interview_status,
      'interview',
    );
    const examInfo = mapProcessStatusLabel(item.exam_status, 'exam');
    const entStatus = mapPaymentStatusLabel(item.entrance_fee_status);
    const admStatus = mapPaymentStatusLabel(item.administration_fee_status);

    const entTotal = Number(item.entrance_fee_total) || 0;
    const entPaid = Number(item.entrance_fee_paid) || 0;
    const entRemaining = Math.max(0, entTotal - entPaid);

    const admTotal = Number(item.administration_fee_total) || 0;
    const admPaid = Number(item.administration_fee_paid) || 0;
    const admRemaining = Math.max(0, admTotal - admPaid);

    const row = detailSheet.getRow(rowIdx);
    row.values = [
      idx + 1,
      sanitizeExcelText(item.full_name),
      sanitizeExcelText(item.email),
      sanitizeExcelText(item.phone_number),
      sanitizeExcelText(item.registration_number),
      formInfo.label,
      formatDateOnlyId(item.application_date),
      `${item.documents_downloaded_count}/${item.total_documents_count}`,
      interviewInfo.label,
      effectiveInterviewScore !== null ? Number(effectiveInterviewScore) : '-',
      examInfo.label,
      item.exam_attempts_count || 0,
      item.exam_score !== null && item.exam_score !== undefined ? Number(item.exam_score) : '-',
      entStatus.label,
      entTotal,
      entPaid,
      entRemaining,
      admStatus.label,
      admTotal,
      admPaid,
      admRemaining,
      item.final_score !== null && item.final_score !== undefined ? Number(item.final_score) : '-',
    ];

    row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell(4).numFmt = '@';
    row.getCell(5).numFmt = '@';

    [15, 16, 17, 19, 20, 21].forEach((cIdx) => {
      row.getCell(cIdx).numFmt = CURRENCY_FORMAT;
      row.getCell(cIdx).alignment = { horizontal: 'right', vertical: 'middle' };
    });

    styleStatusCell(row.getCell(6), formInfo.semantic);
    styleStatusCell(row.getCell(9), interviewInfo.semantic);
    styleStatusCell(row.getCell(11), examInfo.semantic);
    styleStatusCell(row.getCell(14), entStatus.semantic);
    styleStatusCell(row.getCell(18), admStatus.semantic);
  });

  if (rows.length > 0) {
    const lastDataRow = firstDataRow + rows.length - 1;
    applyZebraAndBorders(detailSheet, firstDataRow, lastDataRow, headers.length);

    // Totals row with SUM formulas
    const totalRowIdx = lastDataRow + 1;
    const totalRow = detailSheet.getRow(totalRowIdx);
    totalRow.height = 24;
    totalRow.getCell(1).value = '';
    totalRow.getCell(2).value = 'TOTAL';
    [
      { col: 15, letter: 'O' },
      { col: 16, letter: 'P' },
      { col: 17, letter: 'Q' },
      { col: 19, letter: 'S' },
      { col: 20, letter: 'T' },
      { col: 21, letter: 'U' },
    ].forEach(({ col, letter }) => {
      const cell = totalRow.getCell(col);
      cell.value = { formula: `SUM(${letter}${firstDataRow}:${letter}${lastDataRow})` };
      cell.numFmt = CURRENCY_FORMAT;
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
    });

    for (let c = 1; c <= headers.length; c++) {
      const cell = totalRow.getCell(c);
      cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      cell.border = {
        top: { style: 'medium', color: { argb: 'FF1E3A5F' } },
        bottom: { style: 'double', color: { argb: 'FF1E3A5F' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    }
  }

  detailSheet.views = [{ state: 'frozen', ySplit: headerIdx }];
  detailSheet.autoFilter = {
    from: { row: headerIdx, column: 1 },
    to: { row: headerIdx, column: headers.length },
  };
  autoFitColumns(detailSheet, headerIdx, 11, 36);

  const dateStr = new Date().toISOString().split('T')[0];
  await saveWorkbook(workbook, `Monitoring_Siswa_${dateStr}.xlsx`);
};

// =========================================================================
// 3. Exam Tokens Export
// =========================================================================
export const exportExamTokensToExcel = async (
  tokens: ExamTokenExportRow[],
  examTitle: string,
): Promise<void> => {
  const { schoolName, academicYear } = await fetchSchoolReportMeta();
  const exportTime = formatDateTimeId(new Date().toISOString());
  const activeCount = tokens.filter((t) => t.is_active).length;
  const subtitle = `Ujian: ${examTitle}  |  TA: ${academicYear || '-'}  |  Aktif: ${activeCount}/${tokens.length}  |  Diekspor: ${exportTime}`;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = schoolName;
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Token Ujian');
  const headers = [
    'No',
    'Kode Token',
    'Tipe Token',
    'Status',
    'Maks. Pakai',
    'Terpakai',
    'Batas Percobaan',
    'Ditugaskan Kepada',
    'No. Pendaftaran',
    'Berlaku Mulai',
    'Berlaku Sampai',
    'Dibuat Pada',
  ];

  const headerIdx = addReportBanner(
    sheet,
    schoolName,
    `Daftar Token Ujian - ${examTitle}`,
    subtitle,
    headers.length,
  );

  const hRow = sheet.getRow(headerIdx);
  hRow.values = headers;
  styleTableHeader(hRow);

  const typeLabelMap: Record<string, string> = {
    single_use: 'Sekali Pakai',
    multi_use: 'Multi Pakai',
    unlimited: 'Tanpa Batas',
  };

  tokens.forEach((token, idx) => {
    const rowIdx = headerIdx + 1 + idx;
    const row = sheet.getRow(rowIdx);
    row.values = [
      idx + 1,
      sanitizeExcelText(token.token_code),
      typeLabelMap[token.token_type] || token.token_type,
      token.is_active ? 'Aktif' : 'Nonaktif',
      token.max_uses ?? 'Tak Terbatas',
      token.current_uses,
      token.allowed_attempts,
      sanitizeExcelText(token.applicant?.full_name || 'Belum Ditugaskan'),
      sanitizeExcelText(token.applicant?.registration_number || '-'),
      formatDateTimeId(token.valid_from),
      token.valid_until ? formatDateTimeId(token.valid_until) : 'Tanpa Kedaluwarsa',
      formatDateTimeId(token.created_at),
    ];

    row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell(2).numFmt = '@';
    row.getCell(2).font = { name: 'Consolas', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    row.getCell(9).numFmt = '@';
    styleStatusCell(row.getCell(4), token.is_active ? 'success' : 'neutral');
  });

  if (tokens.length > 0) {
    applyZebraAndBorders(sheet, headerIdx + 1, headerIdx + tokens.length, headers.length);
  }

  sheet.views = [{ state: 'frozen', ySplit: headerIdx }];
  sheet.autoFilter = {
    from: { row: headerIdx, column: 1 },
    to: { row: headerIdx, column: headers.length },
  };
  autoFitColumns(sheet, headerIdx, 12, 36);

  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const safeExam = examTitle.replace(/[<>:"/\\|?*]+/g, '_').trim() || 'exam';
  await saveWorkbook(workbook, `${safeExam}_tokens_${datePart}.xlsx`);
};
