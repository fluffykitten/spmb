export const DEFAULT_CRITERIA_QUICK_TAGS: string[] = [
  'Sopan & komunikatif',
  'Percaya diri',
  'Menjawab jelas & runtut',
  'Antusias & termotivasi',
  'Cukup baik namun masih malu-malu',
  'Perlu pendampingan belajar',
  'Perlu penguatan fokus',
];

export const DEFAULT_QUESTION_QUICK_TAGS: string[] = [
  'Menjawab lancar & jelas',
  'Jawaban sesuai rubrik',
  'Perlu dipancing pertanyaan lanjutan',
  'Kurang tepat / belum menguasai',
];

export const GENERAL_QUICK_TAG_GROUPS: Array<{ label: string; tags: string[] }> = [
  {
    label: 'Positif / Kekuatan',
    tags: [
      'Sopan & komunikatif',
      'Mandiri & percaya diri',
      'Motivasi belajar tinggi',
      'Siap mengikuti aturan sekolah',
    ],
  },
  {
    label: 'Perlu Perhatian',
    tags: [
      'Cenderung pendiam / pemalu',
      'Perlu pendampingan akademik',
      'Perlu penguatan kedisiplinan',
    ],
  },
  {
    label: 'Dukungan Orang Tua',
    tags: [
      'Orang tua sangat kooperatif',
      'Komunikasi keluarga baik',
      'Orang tua siap mendampingi belajar',
    ],
  },
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function hasChipInText(currentText: string, phrase: string): boolean {
  if (!currentText || !phrase) return false;
  const trimmed = phrase.trim();
  if (!trimmed) return false;
  const pattern = new RegExp(`(^|[,;\\n\\r•-])\\s*${escapeRegExp(trimmed)}(?=\\s*([,;\\n\\r]|$))`, 'i');
  return pattern.test(currentText);
}

export function toggleChipInText(currentText: string, phrase: string): string {
  const trimmed = phrase.trim();
  if (!trimmed) return currentText;

  if (hasChipInText(currentText, trimmed)) {
    const lines = currentText
      .split(/\r?\n/)
      .map((line) => {
        const parts = line
          .split(',')
          .map((p) => p.trim())
          .filter((p) => p.length > 0 && p.toLowerCase() !== trimmed.toLowerCase());
        return parts.join(', ');
      })
      .filter((line) => line.length > 0);

    return lines.join('\n');
  }

  const base = (currentText || '').trim();
  if (!base) return trimmed;

  const endsWithPunctuation = /[,.;:\n]$/.test(base);
  return endsWithPunctuation ? `${base} ${trimmed}` : `${base}, ${trimmed}`;
}

export function appendVoiceTranscript(currentText: string, spokenText: string): string {
  const cleaned = spokenText.trim();
  if (!cleaned) return currentText;
  const base = (currentText || '').trim();
  if (!base) return cleaned;
  const needsSpace = !/[\s\n]$/.test(base);
  return needsSpace ? `${base} ${cleaned}` : `${base}${cleaned}`;
}

export interface SummaryCriteriaInput {
  id: string;
  name: string;
  weight: number;
}

export interface SummaryScoreInput {
  score: number;
  notes: string;
}

export function generateInterviewSummary(params: {
  candidateName: string;
  weightedScore: number;
  recommendationLabel: string;
  criteria: SummaryCriteriaInput[];
  scores: Record<string, SummaryScoreInput>;
}): string {
  const { candidateName, weightedScore, recommendationLabel, criteria, scores } = params;
  const name = candidateName?.trim() || 'Calon siswa';

  const rated = criteria
    .map((c) => ({
      criteria: c,
      score: scores[c.id]?.score || 0,
      notes: (scores[c.id]?.notes || '').trim(),
    }))
    .filter((item) => item.score > 0);

  if (rated.length === 0) {
    return `${name} belum memiliki skor kriteria yang diisi. Silakan beri nilai bintang pada kriteria terlebih dahulu.`;
  }

  const sortedDesc = [...rated].sort((a, b) => b.score - a.score);
  const strengths = sortedDesc.filter((r) => r.score >= 4).slice(0, 3);
  const attention = [...rated]
    .filter((r) => r.score <= 3)
    .sort((a, b) => a.score - b.score)
    .slice(0, 3);

  const lines: string[] = [];
  lines.push(
    `Berdasarkan hasil wawancara, ${name} memperoleh skor tertimbang ${weightedScore.toFixed(2)}/5.00 dengan status rekomendasi: ${recommendationLabel}.`,
  );

  if (strengths.length > 0) {
    const strengthList = strengths
      .map((s) => `${s.criteria.name} (${s.score}/5)`)
      .join(', ');
    lines.push(`Aspek unggulan yang menonjol meliputi ${strengthList}.`);
  }

  if (attention.length > 0) {
    const attentionList = attention
      .map((a) => `${a.criteria.name} (${a.score}/5)`)
      .join(', ');
    lines.push(`Area yang perlu perhatian atau pendampingan lebih lanjut: ${attentionList}.`);
  }

  const noteHighlights = rated
    .filter((r) => r.notes.length > 0)
    .slice(0, 3)
    .map((r) => `- ${r.criteria.name}: ${r.notes}`);

  if (noteHighlights.length > 0) {
    lines.push(`Catatan observasi utama:\n${noteHighlights.join('\n')}`);
  }

  return lines.join('\n\n');
}
