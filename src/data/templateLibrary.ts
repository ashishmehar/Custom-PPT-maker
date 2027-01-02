import { BrandKit, GeneratedDeck, Slide, ThemePalette } from '../types/deck';
import { PRESET_THEMES } from './presets';

export function getTribalHeritageTheme(dark = false) {
  const targetId = dark
    ? 'tribal-heritage-chhattisgarh-dark'
    : 'tribal-heritage-chhattisgarh';
  return (
    PRESET_THEMES.find((t) => t.id === targetId) ||
    PRESET_THEMES.find((t) => t.id === 'tribal-heritage-chhattisgarh') ||
    PRESET_THEMES[PRESET_THEMES.length - 1]
  );
}

/**
 * Reusable 12-slide Master Template Deck following the Tribal Heritage — Chhattisgarh
 * PowerPoint Template Design System blueprint. Intentionally uses pure structural
 * placeholders with zero subject-specific content.
 */
export function buildTribalHeritageTemplateDeck(
  currentBrandKit?: BrandKit,
  paletteOverride?: ThemePalette,
): GeneratedDeck {
  const palette = paletteOverride || getTribalHeritageTheme(false);
  const now = new Date().toISOString();

  const brandKit: BrandKit = {
    id: palette.isDark ? 'tribal-heritage-dark-template-kit' : 'tribal-heritage-template-kit',
    instituteName: currentBrandKit?.instituteName || 'Kalpvriksha Tutorials',
    tagline: currentBrandKit?.tagline ?? '',
    classLabel: currentBrandKit?.classLabel ?? '',
    subject: currentBrandKit?.subject ?? '',
    instructorName: currentBrandKit?.instructorName ?? '',
    footerText: currentBrandKit?.footerText ?? '',
    logoDataUrl: currentBrandKit?.logoDataUrl,
    palette,
  };

  const slides: Slide[] = [
    // Layout A — Cover / Title
    {
      id: 'tpl-a-cover',
      layout: 'title',
      kicker: '[Section Label / Eyebrow]',
      title: '[Presentation Title]',
      subtitle: '[Subtitle / Supporting Line]',
      showAccentRule: true,
      speakerNotes: 'Layout A — Cover / Title. Use BG-DARK (#2C1711) with terracotta accent rule.',
    },
    // Layout B — Section Divider
    {
      id: 'tpl-b-section',
      layout: 'section',
      kicker: '[01 / Section Number]',
      title: '[Section Title]',
      subtitle: '[Section Description]',
      showAccentRule: true,
      speakerNotes: 'Layout B — Section Divider. Keep sparse and centered on BG-DARK.',
    },
    // Layout C — Standard Information
    {
      id: 'tpl-c-info',
      layout: 'concept',
      kicker: '[Section Label]',
      title: '[Slide Title]',
      subtitle: '[Optional concise lead line introducing the key idea.]',
      bullets: [
        '[Body Text — primary point written concisely for classroom readability.]',
        '[Body Text — supporting detail or rule aligned to the left grid.]',
        '[Body Text — key observation with generous vertical breathing room.]',
        '[Body Text — additional point; keep line length calm and scannable.]',
      ],
      callout: '[Highlight Label]: [Concise takeaway or note in the emphasis panel.]',
      showAccentRule: true,
      speakerNotes: 'Layout C — Standard Information on Warm Ivory (#F8F5EF).',
    },
    // Layout D — Two-Column Split
    {
      id: 'tpl-d-split',
      layout: 'two-column',
      kicker: '[Section Label]',
      title: '[Slide Title]',
      leftPanel: {
        eyebrow: '[Eyebrow Label]',
        title: '[Key Point / Featured Title]',
        body: '[Short supporting paragraph or featured callout placed on the dark-brown emphasis panel.]',
        variant: 'dark',
      },
      rightHeading: '[Subheading]',
      rightBody:
        '[Body Text — Use this column for explanatory copy, bullet notes, or structured details aligned beside the featured panel.]',
      bullets: [
        '[Supporting Point 01]: [Concise explanation.]',
        '[Supporting Point 02]: [Concise explanation.]',
        '[Supporting Point 03]: [Concise explanation.]',
      ],
      showAccentRule: true,
      speakerNotes: 'Layout D — Two-Column Split (45/55 grid).',
    },
    // Layout E — Three-Card Grid
    {
      id: 'tpl-e-grid3',
      layout: 'card-grid-3',
      kicker: '[Section Label]',
      title: '[Slide Title]',
      cards: [
        {
          marker: '01',
          title: '[Card Title]',
          body: '[Short Description — keep text balanced so cards share equal height and calm spacing.]',
          accent: 'primary',
        },
        {
          marker: '02',
          title: '[Card Title]',
          body: '[Short Description — keep text balanced so cards share equal height and calm spacing.]',
          accent: 'secondary',
        },
        {
          marker: '03',
          title: '[Card Title]',
          body: '[Short Description — keep text balanced so cards share equal height and calm spacing.]',
          accent: 'primary',
        },
      ],
      showAccentRule: true,
      speakerNotes: 'Layout E — Three-Card Grid with equal column widths and soft elevation.',
    },
    // Layout F — Four-Card Grid
    {
      id: 'tpl-f-grid4',
      layout: 'card-grid-4',
      kicker: '[Section Label]',
      title: '[Slide Title]',
      cards: [
        {
          marker: '01',
          title: '[Card Title]',
          body: '[Body Text — concise concept or term definition.]',
          accent: 'primary',
        },
        {
          marker: '02',
          title: '[Card Title]',
          body: '[Body Text — concise concept or term definition.]',
          accent: 'secondary',
        },
        {
          marker: '03',
          title: '[Card Title]',
          body: '[Body Text — concise concept or term definition.]',
          accent: 'secondary',
        },
        {
          marker: '04',
          title: '[Card Title]',
          body: '[Body Text — concise concept or term definition.]',
          accent: 'primary',
        },
      ],
      showAccentRule: true,
      speakerNotes: 'Layout F — Four-Card Grid (2×2 layout for comfortable body copy).',
    },
    // Layout G — Table / Data
    {
      id: 'tpl-g-table',
      layout: 'table',
      kicker: '[Section Label]',
      title: '[Slide Title]',
      tableHeaderTone: 'secondary',
      tableHeaders: ['[Column 01]', '[Column 02]', '[Column 03]'],
      tableRows: [
        ['[Item Label]', '[Primary Value]', '[Supporting Description]'],
        ['[Item Label]', '[Primary Value]', '[Supporting Description]'],
        ['[Item Label]', '[Primary Value]', '[Supporting Description]'],
        ['[Item Label]', '[Primary Value]', '[Supporting Description]'],
      ],
      tableNote: '[Source / Note]: [Optional citation or short explanatory line.]',
      showAccentRule: true,
      speakerNotes: 'Layout G — Table / Data with Forest Teal header and alternating White/Soft Grey rows.',
    },
    // Layout H — Image + Text
    {
      id: 'tpl-h-image-text',
      layout: 'image-text',
      kicker: '[Section Label]',
      title: '[Slide Title]',
      imageLabel: '[Image]',
      imageCaption: '[Caption / Source]',
      rightHeading: '[Subheading]',
      rightBody:
        '[Body Text — Pair an authentic, high-resolution landscape visual with structured text. Never place text over busy photographs.]',
      bullets: [
        '[Key Observation 01]',
        '[Key Observation 02]',
        '[Key Observation 03]',
      ],
      showAccentRule: true,
      speakerNotes: 'Layout H — Image + Text (upload an image directly in the inspector).',
    },
    // Layout I — Quote / Key Takeaway
    {
      id: 'tpl-i-quote',
      layout: 'quote',
      kicker: '[Key Takeaway]',
      title: '[Quote / Key Takeaway]',
      quoteText:
        '[Key Statement — A concise, high-impact principle or quote presented with generous negative space.]',
      quoteAttribution: '[Attribution / Source]',
      quoteDark: true,
      speakerNotes: 'Layout I — Quote / Key Takeaway. Toggle Dark / Light variant in the inspector.',
    },
    // Layout J — Comparison
    {
      id: 'tpl-j-comparison',
      layout: 'comparison',
      kicker: '[Section Label]',
      title: '[Slide Title]',
      comparisonLeft: {
        title: '[Category Title A]',
        items: [
          '[Characteristic or criterion 01]',
          '[Characteristic or criterion 02]',
          '[Characteristic or criterion 03]',
          '[Characteristic or criterion 04]',
        ],
      },
      comparisonRight: {
        title: '[Category Title B]',
        items: [
          '[Characteristic or criterion 01]',
          '[Characteristic or criterion 02]',
          '[Characteristic or criterion 03]',
          '[Characteristic or criterion 04]',
        ],
      },
      showAccentRule: true,
      speakerNotes: 'Layout J — Comparison using terracotta (left) and forest teal (right) accents only.',
    },
    // Layout K — Full-Slide Visual
    {
      id: 'tpl-k-visual',
      layout: 'visual',
      kicker: '[Section Label]',
      title: '[Slide Title]',
      imageLabel: '[Image / Diagram / Map]',
      imageCaption: '[One-line caption describing the visual or data source.]',
      showAccentRule: true,
      speakerNotes: 'Layout K — Full-Slide Visual with clean rounded placeholder and minimal caption.',
    },
    // Layout L — Closing / Thank You
    {
      id: 'tpl-l-closing',
      layout: 'closing',
      title: '[Closing Text]',
      subtitle: '[Short Supporting Line]',
      showAccentRule: true,
      speakerNotes: 'Layout L — Closing / Thank You on BG-DARK (#2C1711) with terracotta bar.',
    },
  ];

  return {
    id: `template-tribal-heritage-${Date.now()}`,
    title: 'Tribal Heritage — Master Template',
    subtitle: '12 reusable widescreen layouts (Layouts A–L) · Hindi & English ready',
    subject: '[Subject Label]',
    classLabel: brandKit.classLabel,
    deckType: 'notes',
    compilerTarget: 'pptx',
    slides,
    brandKit,
    sourcePrompt: 'Tribal Heritage — Chhattisgarh reusable 12-layout template blueprint.',
    extractedSummary: '12 reusable placeholder layouts (A–L) with no pre-filled subject content.',
    createdAt: now,
    updatedAt: now,
  };
}
