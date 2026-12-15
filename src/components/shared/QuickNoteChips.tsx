import React from 'react';
import { Check, Plus } from 'lucide-react';
import { hasChipInText, toggleChipInText } from '../../lib/interviewHelpers';

interface QuickNoteChipsProps {
  tags?: string[];
  groups?: Array<{ label: string; tags: string[] }>;
  currentText: string;
  onChangeText: (nextText: string) => void;
  compact?: boolean;
}

export const QuickNoteChips: React.FC<QuickNoteChipsProps> = ({
  tags,
  groups,
  currentText,
  onChangeText,
  compact = false,
}) => {
  const renderChip = (tag: string) => {
    const active = hasChipInText(currentText, tag);
    return (
      <button
        key={tag}
        type="button"
        onClick={() => onChangeText(toggleChipInText(currentText, tag))}
        className={`inline-flex items-center gap-1 rounded-full border transition-colors ${
          compact ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
        } ${
          active
            ? 'border-teal-600 bg-teal-50 text-teal-800 font-medium'
            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
        }`}
      >
        {active ? (
          <Check className="h-3 w-3 flex-shrink-0 text-teal-600" />
        ) : (
          <Plus className="h-3 w-3 flex-shrink-0 text-slate-400" />
        )}
        <span>{tag}</span>
      </button>
    );
  };

  if (groups && groups.length > 0) {
    return (
      <div className="space-y-2">
        {groups.map((group) => (
          <div key={group.label} className="space-y-1">
            <span className="block text-[11px] font-medium text-slate-500">{group.label}</span>
            <div className="flex flex-wrap gap-1.5">{group.tags.map(renderChip)}</div>
          </div>
        ))}
      </div>
    );
  }

  if (!tags || tags.length === 0) {
    return null;
  }

  return <div className="flex flex-wrap gap-1.5">{tags.map(renderChip)}</div>;
};
