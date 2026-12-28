import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Code2,
  Eye,
  EyeOff,
  FileUp,
  Layers,
  LayoutTemplate,
  Monitor,
  Moon,
  Palette,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import classroomShowcase from '../assets/images/boarddeck_classroom_showcase_1798481564740.jpg';
import { PRESET_THEMES } from '../data/presets';
import { AppView, BrandKit, GeneratedDeck, Slide } from '../types/deck';
import { ROUTES, SITE_BRAND } from '../utils/seo';
import ResponsiveSlideFrame from './ResponsiveSlideFrame';

interface HomeViewProps {
  brandKit: BrandKit;
  recentDecks: GeneratedDeck[];
  onNavigate: (view: AppView) => void;
  onSelectDeck: (deck: GeneratedDeck) => void;
  onOpenTemplate: () => void;
}

const SHOWCASE_SLIDE: Slide = {
  id: 'home-preview-bilingual-mcq',
  layout: 'mcq-bilingual-stacked',
  kicker: 'Q4 · CGPSC / State PCS Practice',
  title: 'छत्तीसगढ़ सामान्य ज्ञान — जनजाति एवं संस्कृति',
  questionNumber: 4,
  examTag: 'CGPSC',
  difficulty: 'Moderate',
  questionTextHi: 'निम्नलिखित में से असत्य युग्म कौन-सा है?',
  questionText: 'Which of the following pairs is incorrect?',
  options: [
    { label: 'A', text: 'Most backward tribe — Abujhmaria' },
    { label: 'B', text: 'Economically developed — Halba' },
    { label: 'C', text: 'Most literate tribe — Binjhwar' },
    { label: 'D', text: 'Culturally rich tribe — Muria' },
  ],
  optionsHi: [
    { label: 'A', text: 'सबसे पिछड़ी जनजाति — अबूझमाड़िया' },
    { label: 'B', text: 'आर्थिक रूप से विकसित — हल्बा' },
    { label: 'C', text: 'सबसे साक्षर जनजाति — बिंझवार' },
    { label: 'D', text: 'सांस्कृतिक रूप से समृद्ध — मुड़िया' },
  ],
  correctAnswer: 'C',
  explanation: 'Oraon (उरांव) is recognized as the most literate tribe in Chhattisgarh.',
  explanationHi: 'छत्तीसगढ़ में सबसे साक्षर जनजाति उरांव है।',
};

const CORE_PAGES: Array<{
  num: string;
  view: AppView;
  title: string;
  summary: string;
  cta: string;
  icon: typeof FileUp;
}> = [
  {
    num: '01.',
    view: 'builder',
    title: 'Builder',
    summary:
      'Upload handwritten notes, scanned PDFs, images, or Word sheets and draft structured classroom slides or bilingual MCQ sets.',
    cta: 'Open Builder',
    icon: FileUp,
  },
  {
    num: '02.',
    view: 'studio',
    title: 'Slide Studio',
    summary:
      'Inspect every slide at full 16:9 ratio, switch MCQ layouts, scale text globally for back-bench visibility, and present fullscreen.',
    cta: 'Open Slide Studio',
    icon: Layers,
  },
  {
    num: '03.',
    view: 'brand',
    title: 'Brand Kit',
    summary:
      'Set your coaching institute name, logo, footer line, default board palette, and font scale once across all generated decks.',
    cta: 'Configure Brand Kit',
    icon: Palette,
  },
  {
    num: '04.',
    view: 'code',
    title: 'Code Export',
    summary:
      'Download clean, editable LaTeX Beamer (.tex) and Python python-pptx (.py) scripts styled with Google Poppins typography.',
    cta: 'View Code Export',
    icon: Code2,
  },
];

const WORKFLOW_STEPS = [
  {
    num: '01.',
    title: 'Upload study material',
    body: 'Drop photos of handwritten notes, PDF question papers, or DOCX worksheets, or type a chapter prompt directly in Builder.',
  },
  {
    num: '02.',
    title: 'Review & scale in Slide Studio',
    body: 'Verify every Hindi and English question, tune global font size (85%–130%), edit answers, and reorder slides on desktop, tablet, or phone.',
  },
  {
    num: '03.',
    title: 'Export for board or print',
    body: 'Download editable PowerPoint (.pptx), high-resolution 140×78 cm digital-board PDFs with or without answers, or LaTeX/Python source.',
  },
];

export default function HomeView({
  brandKit,
  recentDecks,
  onNavigate,
  onSelectDeck,
  onOpenTemplate,
}: HomeViewProps) {
  const [previewAnswers, setPreviewAnswers] = useState(true);
  const [previewThemeMode, setPreviewThemeMode] = useState<'dark' | 'light'>('dark');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const previewBrandKit = useMemo<BrandKit>(() => {
    const darkPalette =
      PRESET_THEMES.find((p) => p.id === 'studio-chalkboard') ?? PRESET_THEMES[0];
    const lightPalette =
      PRESET_THEMES.find((p) => p.id === 'crisp-editorial-light') ?? PRESET_THEMES[2];
    return {
      ...brandKit,
      instituteName: brandKit.instituteName || 'Board Deck Academy',
      classLabel: brandKit.classLabel || 'Digital Classroom · Bilingual',
      footerText: `${SITE_BRAND.appName} · ${SITE_BRAND.appDisplayUrl}`,
      palette: previewThemeMode === 'dark' ? darkPalette : lightPalette,
      fontScale: 1.05,
    };
  }, [brandKit, previewThemeMode]);

  const displayedRecentDecks = recentDecks.slice(0, 4);

  return (
    <main className="w-full overflow-x-clip">
      {/* Band 1: Branded Editorial Hero with Glacial Sky Atmosphere & Live Interactive Slide Preview */}
      <section className="hero-atmosphere border-b border-[#E2E6EE]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-10 pb-12 sm:pt-14 sm:pb-16 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Copy Column */}
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-[13px] font-medium text-[#475569] tracking-[-0.005em] mb-4">
                <span className="font-semibold text-[#1E40AF]">{SITE_BRAND.appName}</span>
                <span className="mx-2 text-[#CBD5E1]">·</span>
                <span>
                  Made by{' '}
                  <a
                    href={SITE_BRAND.creatorUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#0F172A] hover:text-[#1E40AF] underline decoration-[#CBD5E1] underline-offset-4 transition-colors"
                  >
                    {SITE_BRAND.creatorName}
                  </a>
                </span>
                <span className="mx-2 text-[#CBD5E1]">·</span>
                <span>{SITE_BRAND.city}</span>
              </p>

              <h1
                className="font-display font-medium tracking-[-0.032em] text-[#0F172A] leading-[1.06]"
                style={{
                  fontSize: 'clamp(2.25rem, 4.1vw, 3.55rem)',
                  textWrap: 'balance',
                }}
              >
                The PPT maker built for teaching institutes.
              </h1>

              <p className="mt-5 text-[15px] sm:text-[17px] leading-[1.6] text-[#475569] max-w-[54ch] font-normal">
                Turn handwritten notes, PDFs, and Word sheets into classroom-ready PowerPoint,
                140×78 cm smartboard PDFs, and bilingual Hindi–English MCQ slides with clean
                solving space and Google Poppins slide typography.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3 sm:gap-4">
                <a
                  href={ROUTES.builder.path}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('builder');
                  }}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] transition-colors whitespace-nowrap"
                >
                  Open Builder
                  <ArrowRight className="h-4 w-4" />
                </a>

                <a
                  href={ROUTES.studio.path}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('studio');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-[#111827] bg-white border border-[#DCE1E8] rounded-lg hover:border-[#94A3B8] hover:bg-[#F8FAFC] transition-colors whitespace-nowrap"
                >
                  Explore Slide Studio
                </a>
              </div>

              <div className="mt-7 pt-5 border-t border-[#DBE3EF] flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-[#525B6C]">
                <span>Works on phone, tablet &amp; board</span>
                <span className="text-[#CBD5E1]">·</span>
                <span>Slides stay in Google Poppins</span>
                <span className="text-[#CBD5E1]">·</span>
                <a
                  href={SITE_BRAND.appUrl}
                  className="text-[#1E40AF] font-medium hover:underline"
                >
                  {SITE_BRAND.appDisplayUrl}
                </a>
              </div>
            </div>

            {/* Right Interactive Live Slide Preview */}
            <div className="lg:col-span-6 flex flex-col justify-center">
              <div className="rounded-2xl border border-[#DCE3EE] bg-white/95 backdrop-blur-sm p-2.5 sm:p-3 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.22)]">
                <div className="rounded-xl overflow-hidden border border-[#CBD5E1]/70 bg-[#12221D]">
                  <ResponsiveSlideFrame
                    slide={SHOWCASE_SLIDE}
                    slideNumber={4}
                    totalSlides={12}
                    brandKit={previewBrandKit}
                    showAnswer={previewAnswers}
                  />
                </div>

                {/* Real Interactive Preview Controls */}
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="inline-flex items-center rounded-lg border border-[#DCE1E8] bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() => setPreviewAnswers(true)}
                      aria-pressed={previewAnswers}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                        previewAnswers
                          ? 'bg-[#1E40AF] text-white'
                          : 'text-[#525B6C] hover:text-[#111827]'
                      }`}
                    >
                      <Eye className="h-3 w-3" />
                      With answers
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewAnswers(false)}
                      aria-pressed={!previewAnswers}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                        !previewAnswers
                          ? 'bg-[#1E40AF] text-white'
                          : 'text-[#525B6C] hover:text-[#111827]'
                      }`}
                    >
                      <EyeOff className="h-3 w-3" />
                      Without answers
                    </button>
                  </div>

                  <div className="inline-flex items-center rounded-lg border border-[#DCE1E8] bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() => setPreviewThemeMode('dark')}
                      aria-pressed={previewThemeMode === 'dark'}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                        previewThemeMode === 'dark'
                          ? 'bg-[#0F172A] text-white'
                          : 'text-[#525B6C] hover:text-[#111827]'
                      }`}
                    >
                      <Moon className="h-3 w-3" />
                      Dark board
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewThemeMode('light')}
                      aria-pressed={previewThemeMode === 'light'}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                        previewThemeMode === 'light'
                          ? 'bg-[#0F172A] text-white'
                          : 'text-[#525B6C] hover:text-[#111827]'
                      }`}
                    >
                      <Sun className="h-3 w-3" />
                      Light theme
                    </button>
                  </div>
                </div>
              </div>
              <div className="mt-2.5 px-1 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#525B6C]">
                <span>Live 16:9 preview · Slide font locked to Poppins</span>
                <a
                  href={ROUTES.studio.path}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('studio');
                  }}
                  className="font-medium text-[#1E40AF] hover:underline whitespace-nowrap"
                >
                  Open in Studio →
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Hairline Output Formats & Specifications Ribbon */}
      <section className="bg-white border-b border-[#E2E6EE]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#ECEFF4]">
            <div className="py-5 pr-4 lg:pr-6">
              <p className="text-[13px] font-semibold text-[#0F172A] tracking-[-0.01em]">
                PowerPoint (.pptx)
              </p>
              <p className="mt-0.5 text-[12px] text-[#64748B]">
                Editable slides &amp; master layouts
              </p>
            </div>
            <div className="py-5 pl-4 lg:px-6">
              <p className="text-[13px] font-semibold text-[#0F172A] tracking-[-0.01em]">
                Board PDF (140×78 cm)
              </p>
              <p className="mt-0.5 text-[12px] text-[#64748B] tabular-nums">
                4267 × 2400 px smartboard output
              </p>
            </div>
            <div className="py-5 pr-4 lg:px-6">
              <p className="text-[13px] font-semibold text-[#0F172A] tracking-[-0.01em]">
                Bilingual MCQs
              </p>
              <p className="mt-0.5 text-[12px] text-[#64748B]">
                Hindi-first stacked or split HI | EN
              </p>
            </div>
            <div className="py-5 pl-4 lg:pl-6">
              <p className="text-[13px] font-semibold text-[#0F172A] tracking-[-0.01em]">
                LaTeX &amp; Python
              </p>
              <p className="mt-0.5 text-[12px] text-[#64748B]">
                .tex Beamer &amp; .py deck scripts
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Band 2: Four Organized Workspace Pages */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7 sm:mb-9">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1E40AF] mb-1.5">
              Workspace Architecture
            </p>
            <h2
              className="font-display font-medium tracking-[-0.025em] text-[#0F172A]"
              style={{ fontSize: 'clamp(1.6rem, 2.7vw, 2.25rem)', textWrap: 'balance' }}
            >
              Four focused pages from notes to board
            </h2>
          </div>
          <p className="text-[14px] leading-relaxed text-[#525B6C] max-w-md">
            Each stage of slide creation lives in its own dedicated page so teachers can move
            quickly without cluttered sidebars.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {CORE_PAGES.map((page) => {
            const Icon = page.icon;
            return (
              <a
                key={page.view}
                href={ROUTES[page.view].path}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(page.view);
                }}
                className="group card-surface card-surface-hover flex flex-col h-full p-5 sm:p-6 rounded-2xl"
              >
                <div className="flex items-center justify-between mb-5">
                  <span className="font-mono text-xs font-medium text-[#1E40AF] tabular-nums">
                    {page.num}
                  </span>
                  <div className="w-8 h-8 rounded-lg bg-[#F1F5F9] group-hover:bg-[#EFF6FF] flex items-center justify-center transition-colors">
                    <Icon className="h-4 w-4 text-[#475569] group-hover:text-[#1E40AF] transition-colors" />
                  </div>
                </div>

                <h3 className="font-display text-[19px] font-semibold tracking-[-0.02em] text-[#0F172A]">
                  {page.title}
                </h3>
                <p className="mt-2 text-[14px] leading-relaxed text-[#525B6C] flex-1">
                  {page.summary}
                </p>

                <span className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#1E40AF] group-hover:gap-2 transition-all">
                  {page.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </a>
            );
          })}
        </div>
      </section>

      {/* Band 3: Asymmetric Capabilities Bento Grid */}
      <section className="bg-white border-y border-[#E2E5EB]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12 sm:py-16">
          <div className="mb-7 sm:mb-9">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1E40AF] mb-1.5">
              Purpose-Built for Coaching &amp; Schools
            </p>
            <h2
              className="font-display font-medium tracking-[-0.025em] text-[#0F172A]"
              style={{ fontSize: 'clamp(1.6rem, 2.7vw, 2.25rem)', textWrap: 'balance' }}
            >
              Designed around how real classes teach
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Wide Card 1 */}
            <div className="lg:col-span-7 p-6 sm:p-7 rounded-xl border border-[#E2E5EB] bg-[#F8FAFC] flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 text-[#1E40AF] mb-3">
                  <BookOpen className="h-4 w-4" />
                  <span className="text-xs font-semibold uppercase tracking-wider">
                    Bilingual MCQ Formats
                  </span>
                </div>
                <h3 className="font-display text-[21px] font-medium tracking-[-0.02em] text-[#0F172A]">
                  Hindi-first stacked or side-by-side layouts
                </h3>
                <p className="mt-2.5 text-[14px] leading-relaxed text-[#475569] max-w-[60ch]">
                  Generate Hindi and English questions in the exact layout your batch prefers:
                  Hindi question stacked directly above English with single-row inline (A)–(D)
                  options and generous solving space, or clean split HI | EN columns.
                </p>
              </div>
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-[#DCE1E8] bg-white p-4">
                  <p className="font-semibold text-[#0F172A]">Stacked (HI → EN)</p>
                  <p className="mt-1 text-[#64748B]">
                    Hindi line first, English below, single-row options, open area to solve.
                  </p>
                </div>
                <div className="rounded-xl border border-[#DCE1E8] bg-white p-4">
                  <p className="font-semibold text-[#0F172A]">Side-by-side (HI | EN)</p>
                  <p className="mt-1 text-[#64748B]">
                    Parallel Hindi and English columns for rapid bilingual comparison.
                  </p>
                </div>
              </div>
            </div>

            {/* Compact Card 2 */}
            <div className="lg:col-span-5 p-6 sm:p-7 rounded-2xl border border-[#E2E6EE] bg-white flex flex-col justify-between shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div>
                <div className="flex items-center gap-2 text-[#1E40AF] mb-3">
                  <LayoutTemplate className="h-4 w-4" />
                  <span className="text-xs font-semibold uppercase tracking-wider">
                    Print &amp; Smartboard Output
                  </span>
                </div>
                <h3 className="font-display text-[21px] font-medium tracking-[-0.02em] text-[#0F172A]">
                  140 × 78 cm PDF &amp; PPTX
                </h3>
                <p className="mt-2.5 text-[14px] leading-relaxed text-[#475569]">
                  Export razor-sharp widescreen smartboard PDFs sized specifically at 140×78 cm
                  alongside fully editable PowerPoint decks. Toggle answers on or off before
                  downloading for live tests or answer keys.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-[#ECEFF4] flex items-center justify-between text-xs text-[#64748B] tabular-nums">
                <span>Raster resolution</span>
                <span className="font-semibold text-[#0F172A]">4267 × 2400 px</span>
              </div>
            </div>

            {/* Compact Card 3 */}
            <div className="lg:col-span-5 p-6 sm:p-7 rounded-2xl border border-[#E2E6EE] bg-white flex flex-col justify-between shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div>
                <div className="flex items-center gap-2 text-[#1E40AF] mb-3">
                  <SlidersHorizontal className="h-4 w-4" />
                  <span className="text-xs font-semibold uppercase tracking-wider">
                    Global Readability
                  </span>
                </div>
                <h3 className="font-display text-[21px] font-medium tracking-[-0.02em] text-[#0F172A]">
                  Classroom text scaling &amp; Poppins font
                </h3>
                <p className="mt-2.5 text-[14px] leading-relaxed text-[#475569]">
                  Every deck uses Google Poppins across Hindi and English for clear projection.
                  Adjust text scale across the entire presentation at once from 85% up to 130%.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-[#ECEFF4] flex items-center justify-between text-xs text-[#64748B] tabular-nums">
                <span>Default classroom scale</span>
                <span className="font-semibold text-[#0F172A]">110% (85%–130%)</span>
              </div>
            </div>

            {/* Wide Card 4 */}
            <div className="lg:col-span-7 p-6 sm:p-7 rounded-2xl border border-[#E2E6EE] bg-[#F8FAFC] flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 text-[#1E40AF] mb-3">
                  <Monitor className="h-4 w-4" />
                  <span className="text-xs font-semibold uppercase tracking-wider">
                    Any Device, Any Screen
                  </span>
                </div>
                <h3 className="font-display text-[21px] font-medium tracking-[-0.02em] text-[#0F172A]">
                  Mobile, tablet &amp; digital-board ready
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#475569] max-w-[60ch]">
                  Draft decks from your phone, proofread slides in Slide Studio on a tablet with
                  exact proportional 16:9 slide previews, and switch straight to fullscreen mode
                  on your coaching institute&apos;s interactive flat panel.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-[#DCE1E8] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-[#334155]">
                <span>Dark Board &amp; Light Print palettes</span>
                <span className="text-[#CBD5E1]">·</span>
                <span>Institute logo &amp; footer branding</span>
                <span className="text-[#CBD5E1]">·</span>
                <span>Local deck history</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Band 4: Editorial Classroom Visual + 3-Step Workflow */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[240px] sm:min-h-[320px] rounded-xl overflow-hidden border border-[#E2E5EB] bg-[#0F172A]">
              {!heroImgFailed ? (
                <img
                  src={classroomShowcase}
                  alt="Modern sunlit Indian coaching classroom with a matte black digital smartboard and wooden student desks"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col justify-end p-8 bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#1E3A8A] text-white">
                  <p className="font-mono text-xs uppercase tracking-widest text-white/70">
                    {SITE_BRAND.appDisplayUrl}
                  </p>
                  <p className="mt-2 font-display text-2xl font-bold">
                    {SITE_BRAND.appName} — Classroom Presentation Workspace
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1E40AF] mb-1.5">
              Simple Three-Step Workflow
            </p>
            <h2
              className="font-display font-medium tracking-[-0.025em] text-[#0F172A]"
              style={{ fontSize: 'clamp(1.6rem, 2.5vw, 2.15rem)', textWrap: 'balance' }}
            >
              From raw notes to teaching deck in minutes
            </h2>

            <div className="mt-6 divide-y divide-[#E2E5EB] border-y border-[#E2E5EB]">
              {WORKFLOW_STEPS.map((step) => (
                <div key={step.num} className="py-4 flex gap-4">
                  <span className="font-mono text-xs font-semibold text-[#1E40AF] pt-0.5 tabular-nums shrink-0">
                    {step.num}
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-[#0F172A]">{step.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-[#525B6C]">{step.body}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                href={ROUTES.builder.path}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('builder');
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] transition-colors whitespace-nowrap"
              >
                Create a deck now
                <ArrowRight className="h-4 w-4" />
              </a>
              <button
                type="button"
                onClick={onOpenTemplate}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-[#111827] bg-white border border-[#DCE1E8] rounded-lg hover:border-[#94A3B8] hover:bg-[#F8FAFC] transition-colors whitespace-nowrap"
              >
                Try Tribal Heritage template
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Band 5A: Quick-Access Recent Decks (only if user has saved decks) */}
      {displayedRecentDecks.length > 0 && (
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6 pb-12 sm:pb-16">
          <div className="flex items-end justify-between gap-4 mb-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-1">
                Continue Working
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-medium tracking-[-0.02em] text-[#0F172A]">
                Your saved decks
              </h2>
            </div>
            <a
              href={ROUTES.builder.path}
              onClick={(e) => {
                e.preventDefault();
                onNavigate('builder');
              }}
              className="text-xs font-medium text-[#1E40AF] hover:underline whitespace-nowrap"
            >
              Manage all in Builder →
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {displayedRecentDecks.map((deck) => (
              <button
                key={deck.id}
                type="button"
                onClick={() => onSelectDeck(deck)}
                className="card-surface card-surface-hover text-left p-4 sm:p-5 rounded-2xl flex flex-col h-full"
              >
                <div
                  className="w-8 h-1 rounded-full mb-3"
                  style={{ backgroundColor: deck.brandKit?.palette?.primary || '#1E40AF' }}
                />
                <span className="text-[11px] font-medium text-[#64748B] truncate">
                  {deck.subject || 'General'}
                </span>
                <span className="mt-1 font-display text-[15px] font-medium tracking-[-0.01em] text-[#0F172A] line-clamp-2 flex-1">
                  {deck.title}
                </span>
                <div className="mt-4 pt-3 border-t border-[#ECEFF4] flex items-center justify-between text-[12px] text-[#525B6C] tabular-nums">
                  <span>{deck.slides.length} slides</span>
                  <span className="font-medium text-[#1E40AF]">Open →</span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Band 5B: Dark Branded Creator Anchor Band */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 pb-12 sm:pb-16">
        <div className="rounded-2xl bg-[#0F172A] bg-[radial-gradient(60%_100%_at_95%_0%,rgba(30,64,175,0.35)_0%,rgba(15,23,42,0)_70%)] text-white px-6 py-10 sm:px-10 sm:py-12 lg:px-12 shadow-[0_24px_60px_-28px_rgba(15,23,42,0.45)]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-7">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[#94A3B8] tracking-wide">
                {SITE_BRAND.appName} · {SITE_BRAND.appDisplayUrl}
              </p>
              <h2
                className="mt-2 font-display font-medium tracking-[-0.025em] text-white"
                style={{ fontSize: 'clamp(1.6rem, 2.8vw, 2.3rem)', textWrap: 'balance' }}
              >
                Ready for your next lecture or quiz session?
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#CBD5E1]">
                Designed and built by{' '}
                <a
                  href={SITE_BRAND.creatorUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-white font-semibold underline decoration-white/40 underline-offset-4 hover:decoration-white"
                >
                  {SITE_BRAND.creatorName}
                </a>{' '}
                in {SITE_BRAND.location} for coaching institutes, schools, and digital-board
                educators.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <a
                href={ROUTES.builder.path}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('builder');
                }}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#0F172A] bg-white rounded-lg hover:bg-[#E2E8F0] transition-colors whitespace-nowrap"
              >
                Start building a deck
                <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href={SITE_BRAND.creatorUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white border border-white/25 rounded-lg hover:border-white/60 hover:bg-white/5 transition-colors whitespace-nowrap"
              >
                Visit {SITE_BRAND.creatorDisplayUrl}
                <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
