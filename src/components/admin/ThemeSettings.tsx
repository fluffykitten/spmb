import React, { useEffect, useState } from 'react';
import { Check, Loader2, Palette, Save } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';
import {
  DEFAULT_ACCENT_COLOR,
  getContrastTextColor,
  isValidHexColor,
  THEME_REGISTRY,
  ThemeDefinition,
  ThemeId,
} from '../../lib/themes';

export const ThemeSettings: React.FC = () => {
  const { theme, accentColor, setThemeConfig } = useTheme();
  const [selectedTheme, setSelectedTheme] = useState<ThemeId>(theme);
  const [selectedAccent, setSelectedAccent] = useState<string>(accentColor);
  const [hexInput, setHexInput] = useState<string>(accentColor);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setSelectedTheme(theme);
    setSelectedAccent(accentColor);
    setHexInput(accentColor);
  }, [theme, accentColor]);

  const activeDefinition = THEME_REGISTRY.find((t) => t.id === selectedTheme);
  const currentPresets = activeDefinition?.accentPresets || [];

  const handleSelectTheme = (nextThemeDef: ThemeDefinition) => {
    setSelectedTheme(nextThemeDef.id);
    setSavedMsg(null);
    setErrorMsg(null);

    if (nextThemeDef.supportsAccentPicker) {
      const matchesNewPreset = nextThemeDef.accentPresets.some(
        (p) => p.hex.toUpperCase() === selectedAccent.toUpperCase(),
      );
      if (!matchesNewPreset) {
        setSelectedAccent(nextThemeDef.defaultAccent);
        setHexInput(nextThemeDef.defaultAccent);
      }
    }
  };

  const handleHexChange = (val: string) => {
    setHexInput(val);
    const formatted = val.startsWith('#') ? val : `#${val}`;
    if (isValidHexColor(formatted)) {
      setSelectedAccent(formatted.toUpperCase());
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedMsg(null);

    if (activeDefinition?.supportsAccentPicker && !isValidHexColor(selectedAccent)) {
      setErrorMsg('Kode warna hex tidak valid. Gunakan format 6 digit seperti #0F766E.');
      return;
    }

    try {
      setSaving(true);
      await setThemeConfig(
        selectedTheme,
        selectedAccent || activeDefinition?.defaultAccent || DEFAULT_ACCENT_COLOR,
      );
      setSavedMsg('Pengaturan tema global berhasil disimpan dan langsung diterapkan.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan tema');
    } finally {
      setSaving(false);
    }
  };

  const accentFg = getContrastTextColor(selectedAccent);
  const isHeritageSelected = selectedTheme === 'heritage';

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-5xl">
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-6">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">Pilih Tema Portal SPMB</h3>
          <p className="text-sm text-slate-600 mt-1">
            Tema yang dipilih berlaku global untuk seluruh pengunjung, halaman pendaftaran siswa,
            dan panel admin.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {errorMsg}
          </div>
        )}

        {savedMsg && (
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
            {savedMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {THEME_REGISTRY.map((item) => {
            const isSelected = selectedTheme === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTheme(item)}
                className={`text-left rounded-xl border p-5 transition-all flex flex-col justify-between ${
                  isSelected
                    ? 'border-blue-600 ring-2 ring-blue-100 bg-blue-50/30'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="inline-block text-xs font-medium uppercase tracking-wider text-slate-500">
                        {item.tagline}
                      </span>
                      <h4 className="text-base font-semibold text-slate-900 mt-0.5">{item.name}</h4>
                    </div>
                    <div
                      className={`h-5 w-5 rounded-full border flex items-center justify-center flex-shrink-0 ${
                        isSelected
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {isSelected && <Check className="h-3.5 w-3.5" />}
                    </div>
                  </div>

                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">{item.description}</p>
                </div>

                {/* Mini schematic preview */}
                <div
                  className="mt-4 rounded-lg p-3 border"
                  style={{
                    backgroundColor: item.previewBg,
                    borderColor: item.previewBorder,
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div
                      className="h-2 w-16 rounded-sm"
                      style={{
                        backgroundColor: item.id === 'heritage' ? '#1C1917' : '#1E293B',
                      }}
                    />
                    <div
                      className="h-2 w-10 rounded-sm"
                      style={{
                        backgroundColor:
                          item.id === selectedTheme && item.supportsAccentPicker
                            ? selectedAccent
                            : item.defaultAccent,
                      }}
                    />
                  </div>
                  {item.id === 'heritage' && (
                    <div className="h-[1px] w-10 mb-2" style={{ backgroundColor: '#B08D57' }} />
                  )}
                  <div
                    className="rounded p-2 border space-y-1.5"
                    style={{
                      backgroundColor: item.previewSurface,
                      borderColor: item.previewBorder,
                    }}
                  >
                    <div className="h-1.5 w-24 rounded-sm bg-slate-400" />
                    <div className="h-1.5 w-full rounded-sm bg-slate-200" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {activeDefinition?.supportsAccentPicker && (
          <div className="pt-5 border-t border-slate-200 space-y-5">
            <div>
              <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Palette className="h-4 w-4 text-slate-600" />
                {isHeritageSelected
                  ? 'Warna Utama Academic Heritage'
                  : 'Single Signal Color (Warna Aksen Tunggal)'}
              </h4>
              <p className="text-xs text-slate-600 mt-1">
                {isHeritageSelected
                  ? 'Dipadukan dengan kanvas kertas gading (#FAF8F5), border parchment (#E7E2D8), dan garis aksen emas (#B08D57).'
                  : 'Lebih dari 90% antarmuka tema Minimalist dipertahankan monokrom. Warna tunggal ini digunakan khusus untuk tombol utama, indikator langkah, dan fokus input aktif.'}
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {currentPresets.map((preset) => {
                const active = selectedAccent.toUpperCase() === preset.hex.toUpperCase();
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => {
                      setSelectedAccent(preset.hex);
                      setHexInput(preset.hex);
                      setSavedMsg(null);
                    }}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-sm font-medium transition-colors ${
                      active
                        ? 'border-slate-900 bg-slate-50 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full border border-black/10"
                      style={{ backgroundColor: preset.hex }}
                    />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-medium text-slate-600">Warna Kustom:</label>
              <input
                type="color"
                value={selectedAccent}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  setSelectedAccent(val);
                  setHexInput(val);
                  setSavedMsg(null);
                }}
                className="h-9 w-12 rounded border border-slate-300 cursor-pointer bg-white p-0.5"
              />
              <input
                type="text"
                value={hexInput}
                onChange={(e) => handleHexChange(e.target.value)}
                placeholder={activeDefinition.defaultAccent}
                maxLength={7}
                className="w-28 px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg uppercase"
              />
            </div>

            {/* Live Preview */}
            <div
              className="rounded-lg border p-5 space-y-4"
              style={{
                backgroundColor: isHeritageSelected ? '#FAF8F5' : '#FFFFFF',
                borderColor: isHeritageSelected ? '#E7E2D8' : '#E5E5E5',
              }}
            >
              <div
                className="flex items-center justify-between border-b pb-3"
                style={{ borderColor: isHeritageSelected ? '#E7E2D8' : '#E5E5E5' }}
              >
                <div className="space-y-1">
                  <span
                    className="text-sm font-semibold tracking-tight block"
                    style={{
                      color: isHeritageSelected ? '#1C1917' : '#111111',
                      fontFamily: isHeritageSelected
                        ? "'Newsreader', Georgia, serif"
                        : undefined,
                    }}
                  >
                    {isHeritageSelected
                      ? 'Pratinjau Academic Heritage'
                      : 'Pratinjau Komponen Minimalist'}
                  </span>
                  {isHeritageSelected && (
                    <div className="h-[1.5px] w-12" style={{ backgroundColor: '#B08D57' }} />
                  )}
                </div>
                <span className="text-xs text-[#666666] tabular-nums">01 / 04</span>
              </div>
              <div
                className="h-[2px] w-full overflow-hidden"
                style={{ backgroundColor: isHeritageSelected ? '#E7E2D8' : '#E5E5E5' }}
              >
                <div className="h-full w-1/3" style={{ backgroundColor: selectedAccent }} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span
                  className="inline-flex items-center gap-2 px-3 py-1 rounded-full border bg-white text-xs font-medium"
                  style={{
                    borderColor: isHeritageSelected ? '#E7E2D8' : '#E5E5E5',
                    color: isHeritageSelected ? '#1C1917' : '#111111',
                  }}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-600" />
                  Terverifikasi
                </span>
                <span
                  className="px-4 py-2 rounded-md text-xs font-medium"
                  style={{ backgroundColor: selectedAccent, color: accentFg }}
                >
                  Simpan & Lanjutkan
                </span>
              </div>
            </div>
          </div>
        )}

        <div className="pt-4 border-t border-slate-200 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Simpan Pengaturan Tema
          </button>
        </div>
      </div>
    </form>
  );
};
