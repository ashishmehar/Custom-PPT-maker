import { Check, Plus, Trash2, Upload } from 'lucide-react';
import { ChangeEvent, useRef, useState } from 'react';
import { PRESET_THEMES } from '../data/presets';
import { BrandKit, Slide, ThemePalette } from '../types/deck';
import {
  buildPaletteFromBrandColors,
  extractColorsFromLogo,
  getContrastRatio,
  pickReadableText,
} from '../utils/colorExtractor';
import ResponsiveSlideFrame from './ResponsiveSlideFrame';

interface BrandKitViewProps {
  brandKit: BrandKit;
  savedKits: BrandKit[];
  onChangeBrandKit: (kit: BrandKit) => void;
  onSaveKit: (kit: BrandKit) => void;
  onDeleteKit: (id: string) => void;
  onOpenTemplate?: (palette?: ThemePalette) => void;
}

const PREVIEW_SLIDE: Slide = {
  id: 'brand-preview-mcq',
  layout: 'mcq',
  questionNumber: 1,
  examTag: 'Theme Preview',
  difficulty: 'Moderate',
  title: 'Brand Contrast & Layout Check',
  questionText:
    'How clearly do your logo, headings, formulas, and option boxes stand out from the back row of a classroom?',
  options: [
    { label: 'A', text: 'High contrast and easy to scan' },
    { label: 'B', text: 'Balanced colors for long lectures' },
    { label: 'C', text: 'Crisp print-ready PDF output' },
    { label: 'D', text: 'Matched directly to institute logo' },
  ],
  correctAnswer: 'A',
  explanation: 'Verify WCAG contrast ratios below before exporting a full batch of slides.',
};

export default function BrandKitView({
  brandKit,
  savedKits,
  onChangeBrandKit,
  onSaveKit,
  onDeleteKit,
  onOpenTemplate,
}: BrandKitViewProps) {
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [swatches, setSwatches] = useState<string[]>([]);
  const [extractMode, setExtractMode] = useState<'dark' | 'light'>(
    brandKit.palette.isDark ? 'dark' : 'light',
  );
  const [logoMessage, setLogoMessage] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const contrastTextBg = getContrastRatio(brandKit.palette.text, brandKit.palette.background);
  const contrastPrimaryBg = getContrastRatio(
    brandKit.palette.primary,
    brandKit.palette.background,
  );

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setLogoMessage('Please upload a PNG, JPEG, or WEBP logo image.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setLogoMessage('Logo file must be under 4 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result);
      try {
        const extracted = await extractColorsFromLogo(dataUrl);
        setSwatches(extracted.swatches);
        const matched = buildPaletteFromBrandColors(
          extracted.primary,
          extracted.accent,
          extractMode,
          `${brandKit.instituteName || 'Institute'} Logo Match`,
        );
        onChangeBrandKit({
          ...brandKit,
          logoDataUrl: dataUrl,
          palette: matched,
        });
        setLogoMessage(
          `Extracted ${extracted.swatches.length} dominant brand color${
            extracted.swatches.length === 1 ? '' : 's'
          } and generated a matching ${extractMode} slide theme.`,
        );
      } catch {
        onChangeBrandKit({ ...brandKit, logoDataUrl: dataUrl });
        setLogoMessage('Logo attached. You can adjust theme colors manually below.');
      }
    };
    reader.readAsDataURL(file);
    if (logoInputRef.current) logoInputRef.current.value = '';
  };

  const applyLogoMode = (mode: 'dark' | 'light') => {
    setExtractMode(mode);
    const primary = swatches[0] || brandKit.palette.primary;
    const accent = swatches[1] || brandKit.palette.accent;
    const next = buildPaletteFromBrandColors(
      primary,
      accent,
      mode,
      `${brandKit.instituteName || 'Institute'} ${mode === 'dark' ? 'Dark' : 'Light'} Match`,
    );
    onChangeBrandKit({ ...brandKit, palette: next });
  };

  const updatePaletteColor = (key: keyof ThemePalette, value: string) => {
    const next: ThemePalette = {
      ...brandKit.palette,
      id: `custom-${Date.now()}`,
      name: 'Custom Brand Palette',
      [key]: value,
    };
    if (key === 'primary') {
      next.onPrimary = pickReadableText(value);
    }
    onChangeBrandKit({ ...brandKit, palette: next });
  };

  const handleSave = () => {
    onSaveKit({
      ...brandKit,
      id: `kit-${Date.now()}`,
    });
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1800);
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 md:py-10">
      <div className="mb-6 md:mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E2E5EB] pb-6">
        <div>
          <p className="text-xs font-medium text-[#1E40AF] mb-1.5">
            Institute Identity · Logo Color Extraction
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111827]">
            Brand kit &amp; slide themes
          </h1>
          <p className="text-sm text-[#525B6C] mt-1.5">
            Upload your institute logo to generate matching slide colors automatically, or pick a
            pre-designed digital-board preset.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          className="self-start md:self-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#111827] text-white text-xs font-semibold hover:bg-[#1F2937] transition-colors whitespace-nowrap shrink-0"
        >
          {justSaved ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {justSaved ? 'Brand kit saved' : 'Save as preset'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Controls */}
        <div className="lg:col-span-5 space-y-6">
          {/* Logo Upload & Auto-Match */}
          <section className="bg-white border border-[#E2E5EB] rounded-xl p-6">
            <h2 className="font-display text-base font-semibold text-[#111827] mb-3">
              Institute logo
            </h2>

            <div className="flex items-center gap-4">
              <div className="h-20 w-20 rounded-xl border border-[#E2E5EB] bg-[#F8FAFC] flex items-center justify-center overflow-hidden shrink-0">
                {brandKit.logoDataUrl ? (
                  <img
                    src={brandKit.logoDataUrl}
                    alt={brandKit.instituteName}
                    className="h-full w-full object-contain p-2"
                  />
                ) : (
                  <span className="text-xs text-[#94A3B8] text-center px-2">No logo</span>
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E40AF] text-white text-xs font-semibold hover:bg-[#1E3A8A]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {brandKit.logoDataUrl ? 'Replace logo' : 'Upload logo'}
                  </button>
                  {brandKit.logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangeBrandKit({ ...brandKit, logoDataUrl: undefined });
                        setSwatches([]);
                        setLogoMessage(null);
                      }}
                      className="text-xs text-[#64748B] hover:text-[#DC2626]"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-[#64748B]">
                  PNG, JPG, or WEBP · dominant hues are sampled locally in your browser.
                </p>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </div>
            </div>

            {swatches.length > 0 && (
              <div className="mt-4 pt-4 border-t border-[#ECEFF4]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[#525B6C]">Extracted swatches</span>
                  <div className="flex items-center gap-1 p-0.5 bg-[#F1F5F9] rounded-md">
                    <button
                      type="button"
                      onClick={() => applyLogoMode('dark')}
                      className={`px-2 py-1 text-[11px] font-medium rounded ${
                        extractMode === 'dark' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#64748B]'
                      }`}
                    >
                      Dark board
                    </button>
                    <button
                      type="button"
                      onClick={() => applyLogoMode('light')}
                      className={`px-2 py-1 text-[11px] font-medium rounded ${
                        extractMode === 'light' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#64748B]'
                      }`}
                    >
                      Light print
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {swatches.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => updatePaletteColor('primary', hex)}
                      title={`Use ${hex} as primary color`}
                      className="h-8 flex-1 rounded-md border border-black/10"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            )}

            {logoMessage && (
              <p className="mt-3 text-xs text-[#334155]">{logoMessage}</p>
            )}
          </section>

          {/* Institute Text Metadata */}
          <section className="bg-white border border-[#E2E5EB] rounded-xl p-6 space-y-3.5 text-xs">
            <h2 className="font-display text-base font-semibold text-[#111827] mb-1">
              Class &amp; footer details
            </h2>

            <div>
              <label className="block font-medium text-[#525B6C] mb-1">Institute name</label>
              <input
                type="text"
                value={brandKit.instituteName}
                placeholder="Kalpvriksha Tutorials"
                onChange={(e) => onChangeBrandKit({ ...brandKit, instituteName: e.target.value })}
                className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs text-[#111827] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E40AF]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-[#525B6C] mb-1">Class / batch</label>
                <input
                  type="text"
                  value={brandKit.classLabel}
                  placeholder="Optional"
                  onChange={(e) => onChangeBrandKit({ ...brandKit, classLabel: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs text-[#111827] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E40AF]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#525B6C] mb-1">Subject</label>
                <input
                  type="text"
                  value={brandKit.subject}
                  placeholder="Optional"
                  onChange={(e) => onChangeBrandKit({ ...brandKit, subject: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs text-[#111827] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E40AF]"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-[#525B6C] mb-1">Instructor / faculty</label>
              <input
                type="text"
                value={brandKit.instructorName}
                placeholder="Optional"
                onChange={(e) => onChangeBrandKit({ ...brandKit, instructorName: e.target.value })}
                className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs text-[#111827] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E40AF]"
              />
            </div>

            <div>
              <label className="block font-medium text-[#525B6C] mb-1">Slide footer text</label>
              <input
                type="text"
                value={brandKit.footerText}
                placeholder="Optional (defaults to institute name)"
                onChange={(e) => onChangeBrandKit({ ...brandKit, footerText: e.target.value })}
                className="w-full rounded-lg border border-[#D4DAE3] px-3 py-2 text-xs text-[#111827] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E40AF]"
              />
            </div>
          </section>

          {/* Fine-tune Colors */}
          <section className="bg-white border border-[#E2E5EB] rounded-xl p-6 space-y-3 text-xs">
            <h2 className="font-display text-base font-semibold text-[#111827]">
              Palette tuning
            </h2>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { key: 'background', label: 'Canvas' },
                  { key: 'surface', label: 'Card surface' },
                  { key: 'primary', label: 'Primary brand' },
                  { key: 'accent', label: 'Highlight accent' },
                  { key: 'text', label: 'Main text' },
                  { key: 'textMuted', label: 'Secondary text' },
                ] as const
              ).map(({ key, label }) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[#E2E5EB] bg-[#F8FAFC]"
                >
                  <span className="text-[#334155] font-medium">{label}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] text-[#64748B]">
                      {brandKit.palette[key]}
                    </span>
                    <input
                      type="color"
                      value={brandKit.palette[key]}
                      onChange={(e) => updatePaletteColor(key, e.target.value.toUpperCase())}
                      className="h-5 w-5 rounded border-0 cursor-pointer bg-transparent"
                    />
                  </div>
                </label>
              ))}
            </div>

            <div className="pt-2 flex items-center justify-between text-[11px] text-[#525B6C] tabular-nums">
              <span>
                Text contrast: <strong className="font-mono">{contrastTextBg.toFixed(1)}:1</strong>{' '}
                {contrastTextBg >= 4.5 ? '(AA Pass)' : '(Low)'}
              </span>
              <span>
                Primary contrast:{' '}
                <strong className="font-mono">{contrastPrimaryBg.toFixed(1)}:1</strong>
              </span>
            </div>
          </section>
        </div>

        {/* Right Preview & Presets */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white border border-[#E2E5EB] rounded-xl p-4 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-1.5 mb-3">
              <h2 className="font-display text-base font-semibold text-[#111827]">
                Live slide preview
              </h2>
              <span className="text-xs text-[#64748B]">
                {brandKit.palette.name} · 16:9 widescreen
              </span>
            </div>
            <div className="rounded-lg overflow-hidden border border-black/10 shadow-sm">
              <ResponsiveSlideFrame
                slide={PREVIEW_SLIDE}
                slideNumber={2}
                totalSlides={10}
                brandKit={brandKit}
                showAnswer
              />
            </div>
          </section>

          <section className="bg-white border border-[#E2E5EB] rounded-xl p-4 sm:p-6">
            <h2 className="font-display text-base font-semibold text-[#111827] mb-3">
              Pre-designed classroom themes
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {PRESET_THEMES.map((theme) => {
                const active = brandKit.palette.id === theme.id;
                const isDualTone = Boolean(theme.bookendBg);
                if (isDualTone) {
                  return (
                    <div
                      key={theme.id}
                      className={`sm:col-span-2 md:col-span-3 rounded-lg border p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 sm:gap-4 transition-all ${
                        active
                          ? 'border-[#1E40AF] ring-2 ring-[#1E40AF]/20 bg-[#F8FAFF]'
                          : 'border-[#E2E5EB] hover:border-[#CBD5E1] bg-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onChangeBrandKit({ ...brandKit, palette: theme })}
                        className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1 text-left"
                      >
                        <div className="h-12 sm:h-14 w-24 sm:w-36 shrink-0 rounded-md overflow-hidden border border-black/10 grid grid-cols-2">
                          <div
                            className="p-2.5 flex flex-col justify-between"
                            style={{ backgroundColor: theme.bookendBg }}
                          >
                            <span
                              className="h-1.5 w-8 rounded-full"
                              style={{ backgroundColor: theme.bookendAccent || theme.primary }}
                            />
                            <span
                              className="h-1.5 w-10 rounded-full"
                              style={{ backgroundColor: theme.bookendText || '#F8F5EF' }}
                            />
                          </div>
                          <div
                            className="p-2.5 flex flex-col justify-between"
                            style={{ backgroundColor: theme.background }}
                          >
                            <span
                              className="h-1.5 w-8 rounded-full"
                              style={{ backgroundColor: theme.primary }}
                            />
                            <div className="flex items-center gap-1.5">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: theme.accent }}
                              />
                              <span
                                className="h-1.5 w-7 rounded-full opacity-80"
                                style={{ backgroundColor: theme.text }}
                              />
                            </div>
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#111827]">{theme.name}</div>
                          <div className="text-[11px] text-[#64748B] mt-0.5 leading-snug">
                            {theme.description}
                          </div>
                        </div>
                      </button>

                      {onOpenTemplate && (
                        <button
                          type="button"
                          onClick={() => onOpenTemplate(theme)}
                          className="shrink-0 px-3 py-2 rounded-lg bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-xs font-semibold whitespace-nowrap transition-colors"
                        >
                          Open 12-slide template
                        </button>
                      )}
                    </div>
                  );
                }
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onChangeBrandKit({ ...brandKit, palette: theme })}
                    className={`rounded-lg border p-3 text-left transition-all ${
                      active
                        ? 'border-[#1E40AF] ring-2 ring-[#1E40AF]/20'
                        : 'border-[#E2E5EB] hover:border-[#CBD5E1]'
                    }`}
                  >
                    <>
                        <div
                          className="h-14 rounded-md p-2.5 flex flex-col justify-between border border-black/10"
                          style={{ backgroundColor: theme.background }}
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className="h-1.5 w-10 rounded-full"
                              style={{ backgroundColor: theme.primary }}
                            />
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: theme.accent }}
                            />
                          </div>
                          <div
                            className="h-1.5 w-16 rounded-full opacity-75"
                            style={{ backgroundColor: theme.text }}
                          />
                        </div>
                        <div className="mt-2.5 text-xs font-semibold text-[#111827]">
                          {theme.name}
                        </div>
                        <div className="text-[11px] text-[#64748B] mt-0.5 leading-snug">
                          {theme.category}
                        </div>
                      </>
                  </button>
                );
              })}
            </div>
          </section>

          {savedKits.length > 0 && (
            <section className="bg-white border border-[#E2E5EB] rounded-xl p-6">
              <h2 className="font-display text-base font-semibold text-[#111827] mb-3">
                Saved institute presets
              </h2>
              <div className="divide-y divide-[#ECEFF4]">
                {savedKits.map((kit) => (
                  <div
                    key={kit.id}
                    className="py-3 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="h-8 w-8 rounded-md border border-black/10 shrink-0 flex items-center justify-center overflow-hidden"
                        style={{ backgroundColor: kit.palette.background }}
                      >
                        {kit.logoDataUrl ? (
                          <img
                            src={kit.logoDataUrl}
                            alt={kit.instituteName}
                            className="h-full w-full object-contain p-0.5"
                          />
                        ) : (
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: kit.palette.primary }}
                          />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#111827] truncate">
                          {kit.instituteName}
                        </div>
                        <div className="text-[11px] text-[#64748B] truncate">
                          {[kit.classLabel, kit.palette.name].filter(Boolean).join(' · ')}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => onChangeBrandKit(kit)}
                        className="text-xs font-semibold text-[#1E40AF] hover:underline"
                      >
                        Apply
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteKit(kit.id)}
                        className="text-[#94A3B8] hover:text-[#DC2626]"
                        aria-label={`Delete ${kit.instituteName}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
