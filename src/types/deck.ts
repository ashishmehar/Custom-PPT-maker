export type DeckType =
  | 'mcq'
  | 'notes'
  | 'hybrid'
  | 'revision'
  | 'worked-examples';

export type CompilerTarget = 'pptx' | 'latex-beamer' | 'python-pptx';

export type SlideLayout =
  | 'title'
  | 'section'
  | 'concept'
  | 'two-column'
  | 'card-grid-3'
  | 'card-grid-4'
  | 'table'
  | 'chart'
  | 'timeline'
  | 'kpi-grid'
  | 'process-flow'
  | 'mindmap'
  | 'labeled-diagram'
  | 'image-text'
  | 'quote'
  | 'comparison'
  | 'visual'
  | 'closing'
  | 'formula'
  | 'mcq'
  | 'mcq-bilingual'
  | 'mcq-bilingual-stacked'
  | 'worked-example'
  | 'summary';

export type BilingualMcqLayout = 'split' | 'stacked';

export type ChartType = 'bar' | 'horizontal-bar' | 'line' | 'area' | 'pie' | 'donut';

export interface ChartSeriesItem {
  label: string;
  value: number;
  color?: string;
}

export interface ChartData {
  type: ChartType;
  unit?: string;
  series: ChartSeriesItem[];
  sourceNote?: string;
}

export interface TimelineItem {
  label: string;
  title: string;
  body?: string;
}

export interface KpiStat {
  value: string;
  label: string;
  detail?: string;
}

export interface FlowStep {
  badge?: string;
  title: string;
  detail?: string;
}

export interface MindMapBranch {
  title: string;
  detail?: string;
  children?: string[];
  accent?: 'primary' | 'secondary';
}

export interface MindMapData {
  center: string;
  subtitle?: string;
  style?: 'radial' | 'tree';
  branches: MindMapBranch[];
}

export type ImageFilterMode = 'original' | 'clean' | 'bw' | 'high-contrast';

export interface DiagramPin {
  id: string;
  number: number;
  x: number; // 0-100% anchor on map/diagram
  y: number; // 0-100% anchor on map/diagram
  labelX?: number; // 0-100% callout box center X
  labelY?: number; // 0-100% callout box center Y
  label: string;
  detail?: string;
  color?: string;
  showLeader?: boolean;
  region?: string;
}

export interface DiagramArrow {
  id: string;
  fromX: number; // 0-100%
  fromY: number; // 0-100%
  toX: number; // 0-100%
  toY: number; // 0-100%
  label?: string;
  color?: string;
  dashed?: boolean;
}

export interface DiagramShape {
  id: string;
  kind: 'region' | 'ellipse' | 'box' | 'path';
  x: number; // 0-100%
  y: number; // 0-100%
  width?: number; // 0-100%
  height?: number; // 0-100%
  points?: Array<{ x: number; y: number }>;
  label?: string;
  fill?: string;
  stroke?: string;
}

export interface DiagramLegendItem {
  label: string;
  color: string;
}

export interface LabeledDiagramData {
  diagramTitle?: string;
  diagramType?: 'map' | 'anatomy' | 'physics' | 'chemistry' | 'flowchart' | 'custom';
  backgroundMode?: 'image' | 'vector' | 'hybrid';
  showLabels?: boolean;
  showPinNumbers?: boolean;
  showLeaderLines?: boolean;
  showLegend?: boolean;
  imageFilter?: ImageFilterMode;
  aspectRatio?: number;
  pins: DiagramPin[];
  arrows?: DiagramArrow[];
  shapes?: DiagramShape[];
  legend?: DiagramLegendItem[];
}

export interface SlideImageOverlay {
  id: string;
  dataUrl: string;
  name?: string;
  x: number; // 0-100% of slide width
  y: number; // 0-100% of slide height
  width: number; // 0-100% of slide width
  height: number; // 0-100% of slide height
  naturalAspect?: number;
  opacity?: number; // 0.1 - 1
  fit?: 'contain' | 'cover';
  borderRadius?: number; // logical px
  shadow?: boolean;
  border?: boolean;
  filter?: ImageFilterMode;
  caption?: string;
}

export interface McqOption {
  label: 'A' | 'B' | 'C' | 'D';
  text: string;
}

export interface WorkedStep {
  stepTitle: string;
  content: string;
  formula?: string;
}

export interface TemplateCard {
  marker?: string;
  title: string;
  body: string;
  accent?: 'primary' | 'secondary';
}

export interface SplitPanelContent {
  eyebrow?: string;
  title: string;
  body: string;
  variant?: 'dark' | 'soft' | 'white';
}

export interface ComparisonSide {
  title: string;
  items: string[];
}

export interface Slide {
  id: string;
  layout: SlideLayout;
  title: string;
  subtitle?: string;
  kicker?: string;
  bullets?: string[];
  formula?: string;
  formulaCaption?: string;
  questionNumber?: number;
  questionText?: string;
  options?: McqOption[];
  questionTextHi?: string;
  optionsHi?: McqOption[];
  explanationHi?: string;
  correctAnswer?: 'A' | 'B' | 'C' | 'D';
  explanation?: string;
  difficulty?: 'Easy' | 'Moderate' | 'Advanced';
  examTag?: string;
  steps?: WorkedStep[];
  callout?: string;
  speakerNotes?: string;
  // Reusable Master Template fields
  cards?: TemplateCard[];
  tableHeaders?: string[];
  tableRows?: string[][];
  tableHeaderTone?: 'primary' | 'secondary';
  tableNote?: string;
  leftPanel?: SplitPanelContent;
  rightHeading?: string;
  rightBody?: string;
  comparisonLeft?: ComparisonSide;
  comparisonRight?: ComparisonSide;
  quoteText?: string;
  quoteAttribution?: string;
  quoteDark?: boolean;
  imageLabel?: string;
  imageCaption?: string;
  imageDataUrl?: string;
  showAccentRule?: boolean;
  chartData?: ChartData;
  timelineItems?: TimelineItem[];
  stats?: KpiStat[];
  flowSteps?: FlowStep[];
  mindmapData?: MindMapData;
  diagramData?: LabeledDiagramData;
  imageOverlays?: SlideImageOverlay[];
  elementOffsets?: Record<string, { dx: number; dy: number }>;
  slideFontScale?: number;
  fitToSlide?: boolean;
}

export interface ThemePalette {
  id: string;
  name: string;
  description: string;
  category: 'Dark Board' | 'Light Print' | 'Institute';
  background: string;
  surface: string;
  surfaceBorder: string;
  primary: string;
  secondary: string;
  accent: string;
  text: string;
  textMuted: string;
  onPrimary: string;
  isDark: boolean;
  bookendBg?: string;
  bookendText?: string;
  bookendMuted?: string;
  bookendAccent?: string;
  alternateBackground?: string;
  alternateSurface?: string;
  surfaceSoft?: string;
  calloutBg?: string;
  calloutText?: string;
  noTopRule?: boolean;
  displayFont?: string;
  bodyFont?: string;
  pptxDisplayFont?: string;
  pptxBodyFont?: string;
  motifStyle?: 'none' | 'tribal-geometric';
}

export interface BrandKit {
  id: string;
  instituteName: string;
  tagline: string;
  classLabel: string;
  subject: string;
  instructorName: string;
  footerText: string;
  logoDataUrl?: string;
  palette: ThemePalette;
  fontScale?: number;
}

export interface UploadedNoteImage {
  id: string;
  name: string;
  kind: 'image' | 'pdf' | 'docx';
  mimeType:
    | 'image/jpeg'
    | 'image/png'
    | 'image/webp'
    | 'application/pdf'
    | 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  dataUrl: string;
  sizeBytes: number;
  fromPdf?: string;
  pageNumber?: number;
}

export interface GeneratedDeck {
  id: string;
  title: string;
  subtitle: string;
  subject: string;
  classLabel: string;
  deckType: DeckType;
  compilerTarget: CompilerTarget;
  slides: Slide[];
  brandKit: BrandKit;
  sourcePrompt: string;
  extractedSummary?: string;
  createdAt: string;
  updatedAt: string;
}

export type AppView =
  | 'home'
  | 'builder'
  | 'studio'
  | 'brand'
  | 'code'
  | 'about'
  | 'privacy'
  | 'terms'
  | 'disclaimer'
  | 'contact';

export type GenerationStepStatus = 'pending' | 'active' | 'done' | 'error';

export interface GenerationStep {
  id: string;
  label: string;
  detail?: string;
  status: GenerationStepStatus;
  startedAt?: number;
  durationMs?: number;
}

export interface GenerationProgressState {
  phase: 'prepare' | 'analyze' | 'thinking' | 'generating' | 'finalize' | 'done' | 'error';
  percent: number;
  headline: string;
  elapsedMs: number;
  thinkingMs: number;
  thoughtText: string;
  slidesDetected: number;
  targetSlides: number | 'auto';
  steps: GenerationStep[];
  outputItems: string[];
}
