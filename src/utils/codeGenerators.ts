import { GeneratedDeck, Slide } from '../types/deck';

function escapeLatex(str = ''): string {
  return str
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/&/g, '\\&')
    .replace(/%/g, '\\%')
    .replace(/\$/g, '\\$')
    .replace(/#/g, '\\#')
    .replace(/_/g, '\\_')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

function hexNoHash(hex: string): string {
  return hex.replace('#', '').toUpperCase().slice(0, 6);
}

export function generateLatexBeamer(deck: GeneratedDeck): string {
  const { palette, instituteName, classLabel, footerText, instructorName } = deck.brandKit;

  const frames = deck.slides
    .map((slide: Slide, idx: number) => {
      const notesComment = slide.speakerNotes
        ? `\n% Speaker notes: ${slide.speakerNotes.replace(/\r?\n/g, ' ')}`
        : '';

      if (slide.layout === 'title') {
        return `% --- Slide ${idx + 1}: Title ---${notesComment}
\\begin{frame}[plain]
  \\titlepage
\\end{frame}`;
      }

      if (slide.layout === 'section') {
        return `% --- Slide ${idx + 1}: Section Divider ---${notesComment}
\\begin{frame}[plain]
  \\vfill
  \\centering
  {\\color{BrandPrimary}\\small ${escapeLatex(slide.kicker || 'Section')}}\\\\[0.6em]
  {\\Huge\\bfseries\\color{BrandText} ${escapeLatex(slide.title)}}\\\\[0.5em]
  ${slide.subtitle ? `{\\large\\color{BrandMuted} ${escapeLatex(slide.subtitle)}}` : ''}
  \\vfill
\\end{frame}`;
      }

      if (slide.layout === 'closing') {
        return `% --- Slide ${idx + 1}: Closing ---${notesComment}
\\begin{frame}[plain]
  \\vfill
  \\centering
  {\\Huge\\bfseries\\color{BrandText} ${escapeLatex(slide.title || 'Thank You')}}\\\\[0.6em]
  ${slide.subtitle ? `{\\large\\color{BrandPrimary} ${escapeLatex(slide.subtitle)}}\\\\[0.8em]` : ''}
  ${instituteName ? `{\\small\\color{BrandMuted} ${escapeLatex([instituteName, classLabel].filter(Boolean).join(' --- '))}}` : ''}
  \\vfill
\\end{frame}`;
      }

      if (slide.layout === 'mcq') {
        const opts = (slide.options || [])
          .map(
            (o) =>
              `  \\item[\\textbf{\\color{BrandPrimary}${o.label}.}] ${escapeLatex(o.text)}`,
          )
          .join('\n');
        const answerBlock = slide.correctAnswer
          ? `\n\\pause\n\\begin{block}{Answer: ${slide.correctAnswer}}\n  ${escapeLatex(
              slide.explanation || '',
            )}\n\\end{block}`
          : '';
        return `% --- Slide ${idx + 1}: MCQ ---${notesComment}
\\begin{frame}{${escapeLatex(slide.title)}}
  {\\small\\color{BrandMuted} Q${slide.questionNumber ?? idx} ${
          slide.examTag ? `$\\cdot$ ${escapeLatex(slide.examTag)}` : ''
        } ${slide.difficulty ? `$\\cdot$ ${escapeLatex(slide.difficulty)}` : ''}}\\\\[0.6em]
  {\\large ${escapeLatex(slide.questionText || slide.subtitle || '')}}\\\\[0.8em]
  \\begin{itemize}
${opts}
  \\end{itemize}${answerBlock}
\\end{frame}`;
      }

      if (slide.layout === 'mcq-bilingual' || slide.layout === 'mcq-bilingual-stacked') {
        const optsHi = (slide.optionsHi && slide.optionsHi.length > 0 ? slide.optionsHi : slide.options || [])
          .map((o) => `      \\item[\\textbf{${o.label}.}] ${escapeLatex(o.text)}`)
          .join('\n');
        const optsEn = (slide.options || [])
          .map((o) => `      \\item[\\textbf{${o.label}.}] ${escapeLatex(o.text)}`)
          .join('\n');
        const answerBlock = slide.correctAnswer
          ? `\n\\pause\n\\begin{block}{Answer: ${slide.correctAnswer}}\n  ${escapeLatex(
              slide.explanation || slide.explanationHi || '',
            )}\n\\end{block}`
          : '';

        if (slide.layout === 'mcq-bilingual') {
          return `% --- Slide ${idx + 1}: Bilingual MCQ (Side-by-Side) ---${notesComment}
\\begin{frame}{${escapeLatex(slide.title)}}
  {\\small\\color{BrandMuted} Q${slide.questionNumber ?? idx} ${
            slide.examTag ? `$\\cdot$ ${escapeLatex(slide.examTag)}` : ''
          }}\\\\[0.5em]
  \\begin{columns}[T]
    \\begin{column}{0.48\\textwidth}
      \\textbf{\\color{BrandPrimary}Hindi}\\\\[0.3em]
      ${escapeLatex(slide.questionTextHi || '')}
      \\begin{itemize}
${optsHi}
      \\end{itemize}
    \\end{column}
    \\begin{column}{0.48\\textwidth}
      \\textbf{\\color{BrandPrimary}English}\\\\[0.3em]
      ${escapeLatex(slide.questionText || '')}
      \\begin{itemize}
${optsEn}
      \\end{itemize}
    \\end{column}
  \\end{columns}${answerBlock}
\\end{frame}`;
        }

        const mergedOpts = (slide.options || [])
          .map((o, oIdx) => {
            const hiMatch = (slide.optionsHi || [])[oIdx]?.text;
            const text = hiMatch && hiMatch !== o.text ? `${hiMatch} / ${o.text}` : o.text;
            return `  \\item[\\textbf{\\color{BrandPrimary}${o.label}.}] ${escapeLatex(text)}`;
          })
          .join('\n');

        return `% --- Slide ${idx + 1}: Bilingual MCQ (Stacked) ---${notesComment}
\\begin{frame}{${escapeLatex(slide.title)}}
  {\\small\\color{BrandMuted} Q${slide.questionNumber ?? idx} ${
          slide.examTag ? `$\\cdot$ ${escapeLatex(slide.examTag)}` : ''
        }}\\\\[0.4em]
  ${slide.questionTextHi ? `{\\normalsize ${escapeLatex(slide.questionTextHi)}}\\\\[0.35em]` : ''}
  ${slide.questionText ? `{\\small\\color{BrandMuted} ${escapeLatex(slide.questionText)}}\\\\[0.5em]` : ''}
  \\begin{itemize}
${mergedOpts}
  \\end{itemize}${answerBlock}
\\end{frame}`;
      }

      if (slide.layout === 'two-column') {
        const bullets = (slide.bullets || []).map((b) => `        \\item ${escapeLatex(b)}`).join('\n');
        return `% --- Slide ${idx + 1}: Two-Column Split ---${notesComment}
\\begin{frame}{${escapeLatex(slide.title)}}
  \\begin{columns}[T]
    \\begin{column}{0.44\\textwidth}
      \\begin{block}{${escapeLatex(slide.leftPanel?.title || 'Key Idea')}}
        ${escapeLatex(slide.leftPanel?.body || '')}
      \\end{block}
    \\end{column}
    \\begin{column}{0.52\\textwidth}
      ${slide.rightHeading ? `\\textbf{\\color{BrandPrimary}${escapeLatex(slide.rightHeading)}}\\\\[0.4em]` : ''}
      ${slide.rightBody ? `${escapeLatex(slide.rightBody)}\\\\[0.4em]` : ''}
      ${bullets ? `\\begin{itemize}\n${bullets}\n      \\end{itemize}` : ''}
    \\end{column}
  \\end{columns}
\\end{frame}`;
      }

      if ((slide.layout === 'card-grid-3' || slide.layout === 'card-grid-4') && slide.cards) {
        const cols = slide.cards.slice(0, 4);
        const width = (0.94 / Math.max(1, cols.length)).toFixed(2);
        const blocks = cols
          .map(
            (c, cIdx) =>
              `    \\begin{column}{${width}\\textwidth}\n      \\begin{block}{${escapeLatex(
                c.marker ? `${c.marker}. ${c.title}` : c.title || `Card ${cIdx + 1}`,
              )}}\n        \\small ${escapeLatex(c.body)}\n      \\end{block}\n    \\end{column}`,
          )
          .join('\n');
        return `% --- Slide ${idx + 1}: Card Grid ---${notesComment}
\\begin{frame}{${escapeLatex(slide.title)}}
  \\begin{columns}[T]
${blocks}
  \\end{columns}
\\end{frame}`;
      }

      if (slide.layout === 'quote') {
        return `% --- Slide ${idx + 1}: Quote ---${notesComment}
\\begin{frame}{${escapeLatex(slide.title)}}
  \\vfill
  \\begin{block}{Key Takeaway}
    \\Large\\textit{\`\`${escapeLatex(slide.quoteText || slide.subtitle || '')}''}
    ${slide.quoteAttribution ? `\n    \\\\[0.6em]\\raggedleft\\small\\color{BrandMuted} --- ${escapeLatex(slide.quoteAttribution)}` : ''}
  \\end{block}
  \\vfill
\\end{frame}`;
      }

      if (slide.layout === 'formula') {
        const bullets = (slide.bullets || [])
          .map((b) => `    \\item ${escapeLatex(b)}`)
          .join('\n');
        return `% --- Slide ${idx + 1}: Formula ---${notesComment}
\\begin{frame}{${escapeLatex(slide.title)}}
  ${slide.kicker ? `{\\small\\color{BrandMuted} ${escapeLatex(slide.kicker)}}\\\\[0.3em]` : ''}
  \\begin{block}{Core Formula}
    \\[${slide.formula || 'E = mc^2'}\\]
    ${slide.formulaCaption ? `\\centering\\small\\color{BrandMuted} ${escapeLatex(slide.formulaCaption)}` : ''}
  \\end{block}
  ${bullets ? `\\vspace{0.5em}\n  \\begin{itemize}\n${bullets}\n  \\end{itemize}` : ''}
\\end{frame}`;
      }

      if (slide.layout === 'worked-example') {
        const steps = (slide.steps || [])
          .map(
            (s, i) =>
              `  \\item \\textbf{Step ${i + 1}: ${escapeLatex(s.stepTitle)}} --- ${escapeLatex(
                s.content,
              )}${s.formula ? ` \\\\ \\[${s.formula}\\]` : ''}`,
          )
          .join('\n');
        return `% --- Slide ${idx + 1}: Worked Example ---${notesComment}
\\begin{frame}{${escapeLatex(slide.title)}}
  ${slide.subtitle ? `\\textit{${escapeLatex(slide.subtitle)}}\\\\[0.5em]` : ''}
  \\begin{enumerate}
${steps}
  \\end{enumerate}
  ${
    slide.callout
      ? `\\begin{alertblock}{Final Answer}\n  ${escapeLatex(slide.callout)}\n\\end{alertblock}`
      : ''
  }
\\end{frame}`;
      }

      if (slide.layout === 'table' && slide.tableHeaders && slide.tableRows) {
        const cols = slide.tableHeaders.map(() => 'l').join(' | ');
        const header = slide.tableHeaders.map((h) => `\\textbf{${escapeLatex(h)}}`).join(' & ');
        const rows = slide.tableRows
          .map((r) => r.map((c) => escapeLatex(c)).join(' & ') + ' \\\\ \\hline')
          .join('\n    ');
        return `% --- Slide ${idx + 1}: Table ---${notesComment}
\\begin{frame}{${escapeLatex(slide.title)}}
  \\begin{center}
    \\small
    \\begin{tabular}{|${cols}|}
    \\hline
    ${header} \\\\ \\hline
    ${rows}
    \\end{tabular}
  \\end{center}
  ${slide.tableNote ? `{\\footnotesize\\color{BrandMuted} ${escapeLatex(slide.tableNote)}}` : ''}
\\end{frame}`;
      }

      if (slide.layout === 'chart' && slide.chartData) {
        const rows = slide.chartData.series
          .map((pt) => `${escapeLatex(pt.label)} & ${pt.value}${escapeLatex(slide.chartData?.unit || '')} \\\\`)
          .join('\n    ');
        return `% --- Slide ${idx + 1}: Chart (${slide.chartData.type}) ---${notesComment}
\\begin{frame}{${escapeLatex(slide.title)}}
  {\\small\\color{BrandMuted} Chart type: ${escapeLatex(slide.chartData.type)}}\\\\[0.5em]
  \\begin{tabular}{lr}
    \\textbf{Label} & \\textbf{Value} \\\\ \\hline
    ${rows}
  \\end{tabular}
  ${slide.chartData.sourceNote ? `\\\\[0.6em]{\\footnotesize\\color{BrandMuted} ${escapeLatex(slide.chartData.sourceNote)}}` : ''}
\\end{frame}`;
      }

      if (slide.layout === 'comparison') {
        const leftItems = (slide.comparisonLeft?.items || []).map((it) => `      \\item ${escapeLatex(it)}`).join('\n');
        const rightItems = (slide.comparisonRight?.items || []).map((it) => `      \\item ${escapeLatex(it)}`).join('\n');
        return `% --- Slide ${idx + 1}: Comparison ---${notesComment}
\\begin{frame}{${escapeLatex(slide.title)}}
  \\begin{columns}[T]
    \\begin{column}{0.48\\textwidth}
      \\begin{block}{${escapeLatex(slide.comparisonLeft?.title || 'Group A')}}
        \\begin{itemize}
${leftItems}
        \\end{itemize}
      \\end{block}
    \\end{column}
    \\begin{column}{0.48\\textwidth}
      \\begin{alertblock}{${escapeLatex(slide.comparisonRight?.title || 'Group B')}}
        \\begin{itemize}
${rightItems}
        \\end{itemize}
      \\end{alertblock}
    \\end{column}
  \\end{columns}
\\end{frame}`;
      }

      if (slide.layout === 'timeline' && slide.timelineItems) {
        const items = slide.timelineItems
          .map((t) => `  \\item[\\textbf{${escapeLatex(t.label)}}] \\textbf{${escapeLatex(t.title)}}${t.body ? ` --- ${escapeLatex(t.body)}` : ''}`)
          .join('\n');
        return `% --- Slide ${idx + 1}: Timeline ---${notesComment}
\\begin{frame}{${escapeLatex(slide.title)}}
  \\begin{description}
${items}
  \\end{description}
\\end{frame}`;
      }

      if (slide.layout === 'kpi-grid' && slide.stats) {
        const cols = slide.stats.slice(0, 4);
        const width = (0.94 / Math.max(1, cols.length)).toFixed(2);
        const blocks = cols
          .map((st) => `    \\begin{column}{${width}\\textwidth}\n      \\begin{block}{${escapeLatex(st.label)}}\n        {\\Large\\bfseries ${escapeLatex(st.value)}}\\\\ ${escapeLatex(st.detail || '')}\n      \\end{block}\n    \\end{column}`)
          .join('\n');
        return `% --- Slide ${idx + 1}: KPI Stats ---${notesComment}
\\begin{frame}{${escapeLatex(slide.title)}}
  \\begin{columns}[T]
${blocks}
  \\end{columns}
\\end{frame}`;
      }

      if (slide.layout === 'process-flow' && slide.flowSteps) {
        const steps = slide.flowSteps
          .map((st, i) => `  \\item \\textbf{${escapeLatex(st.badge || String(i + 1))}. ${escapeLatex(st.title)}}${st.detail ? ` --- ${escapeLatex(st.detail)}` : ''}`)
          .join('\n');
        return `% --- Slide ${idx + 1}: Process Flow ---${notesComment}
\\begin{frame}{${escapeLatex(slide.title)}}
  \\begin{enumerate}
${steps}
  \\end{enumerate}
\\end{frame}`;
      }

      if (slide.layout === 'mindmap' && slide.mindmapData) {
        const mm = slide.mindmapData;
        const branchesTex = (mm.branches || [])
          .slice(0, 6)
          .map((br) => {
            const subs = (br.children || [])
              .map((c) => `      \\item ${escapeLatex(c)}`)
              .join('\n');
            const detailLine = br.detail ? ` --- ${escapeLatex(br.detail)}` : '';
            return `  \\item \\textbf{\\color{BrandPrimary}${escapeLatex(br.title)}}${detailLine}${subs ? `\n    \\begin{itemize}\n${subs}\n    \\end{itemize}` : ''}`;
          })
          .join('\n');
        return `% --- Slide ${idx + 1}: Mind Map ---${notesComment}
\\begin{frame}{${escapeLatex(slide.title)}}
  \\begin{block}{${escapeLatex(mm.center || slide.title)}}
    ${mm.subtitle ? escapeLatex(mm.subtitle) : ''}
  \\end{block}
  \\begin{itemize}
${branchesTex}
  \\end{itemize}
\\end{frame}`;
      }

      if (slide.layout === 'image-text' || slide.layout === 'visual') {
        const bullets = (slide.bullets || []).map((b) => `    \\item ${escapeLatex(b)}`).join('\n');
        return `% --- Slide ${idx + 1}: Visual / Image Slide ---${notesComment}
\\begin{frame}{${escapeLatex(slide.title)}}
  \\begin{block}{Visual Placeholder}
    ${escapeLatex(slide.imageCaption || slide.imageLabel || 'Insert diagram or figure here')}
  \\end{block}
  ${bullets ? `\\begin{itemize}\n${bullets}\n  \\end{itemize}` : ''}
\\end{frame}`;
      }

      const bullets = (slide.bullets || [])
        .map((b) => `    \\item ${escapeLatex(b)}`)
        .join('\n');
      return `% --- Slide ${idx + 1}: ${slide.layout} ---${notesComment}
\\begin{frame}{${escapeLatex(slide.title)}}
  ${slide.subtitle ? `{\\color{BrandMuted} ${escapeLatex(slide.subtitle)}}\\\\[0.5em]` : ''}
  ${bullets ? `\\begin{itemize}\n${bullets}\n  \\end{itemize}` : ''}
  ${
    slide.callout
      ? `\\vspace{0.6em}\n  \\begin{block}{Key Note}\n    ${escapeLatex(slide.callout)}\n  \\end{block}`
      : ''
  }
\\end{frame}`;
    })
    .join('\n\n');

  return `% Generated by BoardDeck — Compile with: pdflatex deck.tex (or xelatex for Devanagari/Hindi Unicode)
\\documentclass[aspectratio=169,11pt]{beamer}
\\usepackage[utf8]{inputenc}
\\usepackage{amsmath, amssymb}
\\usepackage{xcolor}
\\usepackage{graphicx}

% --- Institute Brand Colors (${palette.name}) ---
\\definecolor{BrandBg}{HTML}{${hexNoHash(palette.background)}}
\\definecolor{BrandSurface}{HTML}{${hexNoHash(palette.surface)}}
\\definecolor{BrandPrimary}{HTML}{${hexNoHash(palette.primary)}}
\\definecolor{BrandAccent}{HTML}{${hexNoHash(palette.accent)}}
\\definecolor{BrandText}{HTML}{${hexNoHash(palette.text)}}
\\definecolor{BrandMuted}{HTML}{${hexNoHash(palette.textMuted)}}

\\setbeamercolor{background canvas}{bg=BrandBg}
\\setbeamercolor{normal text}{fg=BrandText}
\\setbeamercolor{frametitle}{fg=BrandPrimary}
\\setbeamercolor{title}{fg=BrandText}
\\setbeamercolor{subtitle}{fg=BrandMuted}
\\setbeamercolor{item}{fg=BrandPrimary}
\\setbeamercolor{block title}{bg=BrandSurface,fg=BrandPrimary}
\\setbeamercolor{block body}{bg=BrandSurface,fg=BrandText}
\\setbeamercolor{alertblock title}{bg=BrandSurface,fg=BrandAccent}
\\setbeamercolor{alertblock body}{bg=BrandSurface,fg=BrandText}
\\setbeamertemplate{navigation symbols}{}

\\setbeamertemplate{footline}{
  \\leavevmode\\hbox{%
    \\begin{beamercolorbox}[wd=.82\\paperwidth,ht=2.4ex,dp=1ex,leftskip=1em]{normal text}%
      \\tiny\\color{BrandMuted}${escapeLatex(footerText || instituteName)}
    \\end{beamercolorbox}%
    \\begin{beamercolorbox}[wd=.18\\paperwidth,ht=2.4ex,dp=1ex,rightskip=1em,right]{normal text}%
      \\tiny\\color{BrandMuted}\\insertframenumber{} / \\inserttotalframenumber
    \\end{beamercolorbox}%
  }
}

\\title{${escapeLatex(deck.title)}}
\\subtitle{${escapeLatex(deck.subtitle)}}
\\author{${escapeLatex(instructorName || instituteName)}}
\\institute{${escapeLatex([instituteName, classLabel].filter(Boolean).join(' --- '))}}
\\date{\\today}

\\begin{document}

${frames}

\\end{document}
`;
}

function pyStr(s = ''): string {
  return JSON.stringify(s);
}

export function generatePythonPptx(deck: GeneratedDeck): string {
  const { palette, instituteName, classLabel, footerText } = deck.brandKit;
  const deckPayload = {
    title: deck.title,
    subtitle: deck.subtitle,
    instituteName,
    classLabel,
    footerText: footerText || instituteName,
    palette: {
      background: hexNoHash(palette.background),
      surface: hexNoHash(palette.surface),
      border: hexNoHash(palette.surfaceBorder),
      primary: hexNoHash(palette.primary),
      accent: hexNoHash(palette.accent),
      text: hexNoHash(palette.text),
      textMuted: hexNoHash(palette.textMuted),
      onPrimary: hexNoHash(palette.onPrimary),
      bookendBg: palette.bookendBg ? hexNoHash(palette.bookendBg) : '',
      bookendText: palette.bookendText ? hexNoHash(palette.bookendText) : '',
      bookendMuted: palette.bookendMuted ? hexNoHash(palette.bookendMuted) : '',
      bookendAccent: palette.bookendAccent ? hexNoHash(palette.bookendAccent) : '',
      alternateBg: palette.alternateBackground ? hexNoHash(palette.alternateBackground) : '',
      alternateSurface: palette.alternateSurface ? hexNoHash(palette.alternateSurface) : '',
      calloutBg: palette.calloutBg ? hexNoHash(palette.calloutBg) : '',
      calloutText: palette.calloutText ? hexNoHash(palette.calloutText) : '',
    },
    slides: deck.slides.map((s) => ({
      layout: s.layout,
      title: s.title,
      subtitle: s.subtitle || '',
      kicker: s.kicker || '',
      bullets: s.bullets || [],
      formula: s.formula || '',
      formulaCaption: s.formulaCaption || '',
      questionNumber: s.questionNumber ?? null,
      questionText: s.questionText || '',
      questionTextHi: s.questionTextHi || '',
      options: s.options || [],
      optionsHi: s.optionsHi || [],
      correctAnswer: s.correctAnswer || '',
      explanation: s.explanation || '',
      explanationHi: s.explanationHi || '',
      examTag: s.examTag || '',
      difficulty: s.difficulty || '',
      steps: s.steps || [],
      cards: s.cards || [],
      leftPanel: s.leftPanel || null,
      rightHeading: s.rightHeading || '',
      rightBody: s.rightBody || '',
      tableHeaders: s.tableHeaders || [],
      tableRows: s.tableRows || [],
      tableNote: s.tableNote || '',
      chartData: s.chartData || null,
      comparisonLeft: s.comparisonLeft || null,
      comparisonRight: s.comparisonRight || null,
      timelineItems: s.timelineItems || [],
      stats: s.stats || [],
      flowSteps: s.flowSteps || [],
      mindmapData: s.mindmapData || null,
      quoteText: s.quoteText || '',
      quoteAttribution: s.quoteAttribution || '',
      imageLabel: s.imageLabel || '',
      imageCaption: s.imageCaption || '',
      callout: s.callout || '',
      speakerNotes: s.speakerNotes || '',
    })),
  };

  return `# Generated by BoardDeck
# Install dependency: pip install python-pptx
# Run: python build_deck.py

import json
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.util import Inches, Pt

DECK = json.loads(${pyStr(JSON.stringify(deckPayload, null, 2))})

def rgb(hex_code):
    h = hex_code.lstrip("#")
    return RGBColor(int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))

P = {k: rgb(v) for k, v in DECK["palette"].items() if v}

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
blank = prs.slide_layouts[6]

def set_bg(slide, color=None):
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = color or P["background"]

def add_footer(slide, index, total):
    bar = slide.shapes.add_textbox(Inches(0.6), Inches(6.95), Inches(10.5), Inches(0.35))
    tf = bar.text_frame
    p = tf.paragraphs[0]
    p.text = "   ·   ".join([part for part in (DECK["footerText"], DECK["classLabel"]) if part])
    p.font.size = Pt(10)
    p.font.color.rgb = P["textMuted"]

    num = slide.shapes.add_textbox(Inches(11.3), Inches(6.95), Inches(1.4), Inches(0.35))
    np = num.text_frame.paragraphs[0]
    np.alignment = PP_ALIGN.RIGHT
    np.text = f"{index} / {total}"
    np.font.size = Pt(10)
    np.font.color.rgb = P["textMuted"]

def add_text(slide, left, top, width, height, text, size=18, bold=False, color=None, align=PP_ALIGN.LEFT):
    box = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = box.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.alignment = align
    p.text = text
    p.font.size = Pt(size)
    p.font.bold = bold
    p.font.color.rgb = color or P["text"]
    return box

def add_card(slide, left, top, width, height, fill_color=None, border_color=None):
    shape = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(left), Inches(top), Inches(width), Inches(height))
    shape.adjustments[0] = 0.04
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill_color or P["surface"]
    if border_color:
        shape.line.color.rgb = border_color
        shape.line.width = Pt(1)
    else:
        shape.line.fill.background()
    return shape

def add_header(slide, kicker, title, accent_color, text_color):
    if kicker:
        add_text(slide, 0.7, 0.42, 10.5, 0.35, kicker, size=12, bold=True, color=accent_color)
    add_text(slide, 0.7, 0.8, 11.9, 0.68, title, size=26, bold=True, color=text_color)

total = len(DECK["slides"])
for idx, s in enumerate(DECK["slides"], start=1):
    slide = prs.slides.add_slide(blank)
    layout = s["layout"]
    is_bookend = bool(P.get("bookendBg")) and layout in ("title", "section", "closing")
    is_alt = (not is_bookend) and bool(P.get("alternateBg")) and ((idx - 1) % 2 == 0)
    bg_color = P["bookendBg"] if is_bookend else (P["alternateBg"] if is_alt else P["background"])
    card_color = P["alternateSurface"] if (is_alt and P.get("alternateSurface")) else P["surface"]
    text_color = P.get("bookendText", P["text"]) if is_bookend else P["text"]
    muted_color = P.get("bookendMuted", P["textMuted"]) if is_bookend else P["textMuted"]
    accent_primary = P.get("bookendAccent", P["primary"]) if is_bookend else (P["accent"] if is_alt else P["primary"])
    set_bg(slide, bg_color)

    if layout == "title":
        eyebrow = "  ·  ".join([part for part in (DECK["instituteName"], DECK["classLabel"]) if part])
        if eyebrow:
            add_text(slide, 0.9, 1.5, 11.5, 0.45, eyebrow, size=14, bold=True, color=accent_primary)
        add_text(slide, 0.9, 2.1, 11.5, 2.1, s["title"], size=44, bold=True, color=text_color)
        if s["subtitle"]:
            add_text(slide, 0.9, 4.35, 9.8, 1.1, s["subtitle"], size=20, color=muted_color)

    elif layout in ("section", "closing"):
        if s["kicker"]:
            add_text(slide, 1.0, 2.0, 11.3, 0.4, s["kicker"], size=13, bold=True, color=accent_primary, align=PP_ALIGN.CENTER)
        add_text(slide, 1.0, 2.5, 11.3, 1.5, s["title"] or "Thank You", size=40, bold=True, color=text_color, align=PP_ALIGN.CENTER)
        bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(6.0), Inches(4.1), Inches(1.3), Inches(0.06))
        bar.fill.solid()
        bar.fill.fore_color.rgb = accent_primary
        bar.line.fill.background()
        if s["subtitle"]:
            add_text(slide, 1.2, 4.4, 10.9, 0.9, s["subtitle"], size=18, color=muted_color, align=PP_ALIGN.CENTER)

    elif layout == "mcq":
        meta = "  ·  ".join([part for part in (f"Q{s['questionNumber'] or idx}", s["examTag"], s["difficulty"]) if part])
        add_header(slide, meta, s["title"], accent_primary, text_color)
        add_card(slide, 0.7, 1.62, 11.9, 1.68, card_color, P["border"])
        add_text(slide, 0.95, 1.82, 11.4, 1.32, s["questionText"], size=17, color=text_color)
        positions = [(0.7, 3.62), (6.8, 3.62), (0.7, 4.82), (6.8, 4.82)]
        for i, opt in enumerate(s["options"][:4]):
            x, y = positions[i]
            is_correct = opt["label"] == s["correctAnswer"]
            add_card(slide, x, y, 5.8, 0.95, card_color, accent_primary if is_correct else P["border"])
            add_text(slide, x + 0.25, y + 0.2, 5.3, 0.6, f"{opt['label']}.  {opt['text']}", size=15, bold=is_correct, color=text_color)
        if s["correctAnswer"] or s["explanation"]:
            note = f"Answer {s['correctAnswer']}: {s['explanation']}" if s["correctAnswer"] else s["explanation"]
            add_text(slide, 0.7, 6.0, 11.9, 0.75, note, size=12, color=P["accent"])

    elif layout == "mcq-bilingual":
        meta = "  ·  ".join([part for part in (f"Q{s['questionNumber'] or idx}", s["examTag"], "HI | EN") if part])
        add_header(slide, meta, s["title"], accent_primary, text_color)
        cols = [
            ("हिन्दी (Hindi)", 0.65, s["questionTextHi"] or s["questionText"], s["optionsHi"] or s["options"]),
            ("English", 6.8, s["questionText"] or s["questionTextHi"], s["options"] or s["optionsHi"]),
        ]
        for heading, x, qtext, opts in cols:
            add_card(slide, x, 1.55, 5.88, 4.55, card_color, P["border"])
            add_text(slide, x + 0.2, 1.68, 5.48, 0.3, heading, size=11, bold=True, color=accent_primary)
            add_text(slide, x + 0.2, 2.0, 5.48, 1.65, qtext, size=13, color=text_color)
            for oi, opt in enumerate((opts or [])[:4]):
                oy = 3.72 + oi * 0.56
                is_correct = opt["label"] == s["correctAnswer"]
                add_text(slide, x + 0.24, oy, 5.4, 0.48, f"{opt['label']}.  {opt['text']}", size=12, bold=is_correct, color=accent_primary if is_correct else text_color)
        if s["correctAnswer"] or s["explanation"]:
            note = f"Answer {s['correctAnswer']}: {s['explanation'] or s['explanationHi']}"
            add_text(slide, 0.65, 6.22, 12.0, 0.6, note, size=11, color=P["accent"])

    elif layout == "mcq-bilingual-stacked":
        meta = "  ·  ".join([part for part in (f"Q{s['questionNumber'] or idx}", s["examTag"], "Bilingual") if part])
        add_header(slide, meta, s["title"], accent_primary, text_color)
        add_card(slide, 0.7, 1.55, 11.9, 2.1, card_color, P["border"])
        add_text(slide, 0.95, 1.68, 11.4, 0.95, s["questionTextHi"] or s["questionText"], size=15, bold=True, color=text_color)
        add_text(slide, 0.95, 2.65, 11.4, 0.85, s["questionText"] or "", size=13, color=muted_color)
        positions = [(0.7, 3.82), (6.8, 3.82), (0.7, 4.78), (6.8, 4.78)]
        opts_en = s["options"] or []
        opts_hi = s["optionsHi"] or []
        for i in range(min(4, max(len(opts_en), len(opts_hi)))):
            o_en = opts_en[i] if i < len(opts_en) else {"label": "ABCD"[i], "text": ""}
            o_hi = opts_hi[i] if i < len(opts_hi) else {"label": o_en["label"], "text": ""}
            lbl = o_en["label"]
            txt = f"{o_hi['text']} / {o_en['text']}" if (o_hi["text"] and o_en["text"] and o_hi["text"] != o_en["text"]) else (o_hi["text"] or o_en["text"])
            x, y = positions[i]
            is_correct = lbl == s["correctAnswer"]
            add_card(slide, x, y, 5.8, 0.82, card_color, accent_primary if is_correct else P["border"])
            add_text(slide, x + 0.22, y + 0.16, 5.36, 0.52, f"{lbl}.  {txt}", size=13, bold=is_correct, color=text_color)
        note = f"Answer {s['correctAnswer']}: {s['explanation'] or s['explanationHi']}" if s["correctAnswer"] else "Solving Space"
        add_text(slide, 0.7, 5.82, 11.9, 0.85, note, size=12, color=P["accent"])

    elif layout == "table" and s["tableHeaders"] and s["tableRows"]:
        add_header(slide, s["kicker"], s["title"], accent_primary, text_color)
        headers = s["tableHeaders"]
        rows = s["tableRows"][:8]
        n_rows = 1 + len(rows)
        n_cols = max(1, len(headers))
        t_shape = slide.shapes.add_table(n_rows, n_cols, Inches(0.7), Inches(1.65), Inches(11.9), Inches(min(4.7, 0.62 * n_rows)))
        tbl = t_shape.table
        for c_i, h in enumerate(headers):
            cell = tbl.cell(0, c_i)
            cell.fill.solid()
            cell.fill.fore_color.rgb = accent_primary
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            p = cell.text_frame.paragraphs[0]
            p.text = h
            p.font.size = Pt(13)
            p.font.bold = True
            p.font.color.rgb = P["onPrimary"]
        for r_i, row in enumerate(rows, start=1):
            for c_i in range(n_cols):
                cell = tbl.cell(r_i, c_i)
                cell.fill.solid()
                cell.fill.fore_color.rgb = card_color if r_i % 2 == 1 else bg_color
                cell.vertical_anchor = MSO_ANCHOR.MIDDLE
                p = cell.text_frame.paragraphs[0]
                p.text = row[c_i] if c_i < len(row) else ""
                p.font.size = Pt(12)
                p.font.color.rgb = text_color
        if s["tableNote"]:
            add_text(slide, 0.7, 6.45, 11.9, 0.38, s["tableNote"], size=11, color=muted_color)

    elif layout == "chart" and s["chartData"] and s["chartData"].get("series"):
        cdata = s["chartData"]
        series = cdata["series"][:8]
        unit = cdata.get("unit", "")
        add_header(slide, s["kicker"] or f"Chart ({cdata.get('type', 'bar')})", s["title"], accent_primary, text_color)
        add_card(slide, 0.7, 1.65, 11.9, 4.75, card_color, P["border"])
        max_val = max([abs(pt["value"]) for pt in series] or [1]) or 1
        row_h = min(0.62, 4.1 / max(1, len(series)))
        for ci, pt in enumerate(series):
            ry = 1.9 + ci * row_h
            add_text(slide, 1.0, ry, 2.8, row_h * 0.8, pt["label"], size=13, bold=True, color=text_color)
            bar_w = max(0.2, (abs(pt["value"]) / max_val) * 6.8)
            bar = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(3.95), Inches(ry + 0.08), Inches(bar_w), Inches(row_h * 0.56))
            bar.fill.solid()
            bar.fill.fore_color.rgb = P["accent"] if ci % 2 == 1 else accent_primary
            bar.line.fill.background()
            add_text(slide, 3.95 + bar_w + 0.15, ry, 1.4, row_h * 0.8, f"{pt['value']}{unit}", size=13, bold=True, color=text_color)
        if cdata.get("sourceNote"):
            add_text(slide, 0.7, 6.48, 11.9, 0.35, cdata["sourceNote"], size=11, color=muted_color)

    elif layout == "comparison" and (s["comparisonLeft"] or s["comparisonRight"]):
        add_header(slide, s["kicker"], s["title"], accent_primary, text_color)
        left_d = s["comparisonLeft"] or {"title": "Group A", "items": []}
        right_d = s["comparisonRight"] or {"title": "Group B", "items": []}
        for col_title, col_items, x, hdr_color in [
            (left_d["title"], left_d.get("items", []), 0.7, accent_primary),
            (right_d["title"], right_d.get("items", []), 6.8, P["accent"]),
        ]:
            add_card(slide, x, 1.68, 5.8, 4.95, card_color, hdr_color)
            add_card(slide, x, 1.68, 5.8, 0.62, hdr_color, None)
            add_text(slide, x + 0.25, 1.8, 5.3, 0.4, col_title, size=16, bold=True, color=P["onPrimary"])
            for ii, item in enumerate(col_items[:6]):
                add_text(slide, x + 0.28, 2.5 + ii * 0.65, 5.24, 0.58, f"•  {item}", size=14, color=text_color)

    elif layout == "timeline" and s["timelineItems"]:
        add_header(slide, s["kicker"], s["title"], accent_primary, text_color)
        items = s["timelineItems"][:5]
        count = len(items)
        card_w = (11.9 - 0.25 * (count - 1)) / max(1, count)
        for ti, item in enumerate(items):
            x = 0.7 + ti * (card_w + 0.25)
            add_card(slide, x, 2.0, card_w, 4.3, card_color, P["border"])
            add_text(slide, x + 0.18, 2.2, card_w - 0.36, 0.38, item["label"], size=13, bold=True, color=accent_primary)
            add_text(slide, x + 0.18, 2.65, card_w - 0.36, 0.7, item["title"], size=15, bold=True, color=text_color)
            if item.get("body"):
                add_text(slide, x + 0.18, 3.45, card_w - 0.36, 2.6, item["body"], size=12, color=muted_color)

    elif layout == "kpi-grid" and s["stats"]:
        add_header(slide, s["kicker"], s["title"], accent_primary, text_color)
        stats = s["stats"][:4]
        count = len(stats)
        card_w = (11.9 - 0.3 * (count - 1)) / max(1, count)
        for si, st in enumerate(stats):
            x = 0.7 + si * (card_w + 0.3)
            add_card(slide, x, 2.0, card_w, 4.1, card_color, accent_primary if si % 2 == 0 else P["accent"])
            add_text(slide, x + 0.22, 2.35, card_w - 0.44, 1.0, st["value"], size=34, bold=True, color=accent_primary)
            add_text(slide, x + 0.22, 3.55, card_w - 0.44, 0.6, st["label"], size=16, bold=True, color=text_color)
            if st.get("detail"):
                add_text(slide, x + 0.22, 4.25, card_w - 0.44, 1.5, st["detail"], size=13, color=muted_color)

    elif layout == "process-flow" and s["flowSteps"]:
        add_header(slide, s["kicker"], s["title"], accent_primary, text_color)
        steps = s["flowSteps"][:5]
        count = len(steps)
        card_w = (11.9 - 0.25 * (count - 1)) / max(1, count)
        for fi, st in enumerate(steps):
            x = 0.7 + fi * (card_w + 0.25)
            add_card(slide, x, 2.0, card_w, 4.3, card_color, P["border"])
            add_card(slide, x + 0.18, 2.2, 0.75, 0.42, accent_primary, None)
            add_text(slide, x + 0.18, 2.26, 0.75, 0.34, st.get("badge") or str(fi + 1), size=12, bold=True, color=P["onPrimary"], align=PP_ALIGN.CENTER)
            add_text(slide, x + 0.18, 2.8, card_w - 0.36, 0.75, st["title"], size=15, bold=True, color=text_color)
            if st.get("detail"):
                add_text(slide, x + 0.18, 3.65, card_w - 0.36, 2.4, st["detail"], size=12, color=muted_color)

    elif layout == "mindmap" and s.get("mindmapData"):
        mm = s["mindmapData"]
        add_header(slide, s["kicker"] or "Mind Map", s["title"], accent_primary, text_color)
        branches = (mm.get("branches") or [])[:6]
        is_tree = mm.get("style") == "tree"
        if is_tree and branches:
            add_card(slide, 4.4, 1.72, 4.5, 0.85, accent_primary, None)
            add_text(slide, 4.55, 1.82, 4.2, 0.65, mm.get("center") or s["title"], size=15, bold=True, color=P["onPrimary"], align=PP_ALIGN.CENTER)
            cw = (11.9 - 0.2 * (len(branches) - 1)) / len(branches)
            for bi, br in enumerate(branches):
                bx = 0.7 + bi * (cw + 0.2)
                b_col = accent_primary if bi % 2 == 0 else P["accent"]
                add_card(slide, bx, 2.95, cw, 3.55, card_color, b_col)
                add_text(slide, bx + 0.14, 3.1, cw - 0.28, 0.5, br["title"], size=13, bold=True, color=b_col)
                lines = ([br["detail"]] if br.get("detail") else []) + ["• " + ch for ch in (br.get("children") or [])[:4]]
                if lines:
                    add_text(slide, bx + 0.14, 3.65, cw - 0.28, 2.7, "\\n".join(lines), size=11, color=text_color)
        elif branches:
            half = (len(branches) + 1) // 2
            left_b = branches[:half]
            right_b = branches[half:]
            add_card(slide, 5.15, 3.35, 3.0, 1.55, accent_primary, None)
            add_text(slide, 5.3, 3.55, 2.7, 1.15, mm.get("center") or s["title"], size=16, bold=True, color=P["onPrimary"], align=PP_ALIGN.CENTER)
            for side_list, x in [(left_b, 0.7), (right_b, 8.6)]:
                if not side_list:
                    continue
                ch_h = (4.8 - 0.2 * (len(side_list) - 1)) / len(side_list)
                for si, br in enumerate(side_list):
                    by = 1.78 + si * (ch_h + 0.2)
                    b_col = accent_primary if si % 2 == 0 else P["accent"]
                    add_card(slide, x, by, 4.0, ch_h, card_color, b_col)
                    add_text(slide, x + 0.16, by + 0.12, 3.68, 0.4, br["title"], size=13, bold=True, color=b_col)
                    lines = ([br["detail"]] if br.get("detail") else []) + ["• " + ch for ch in (br.get("children") or [])[:3]]
                    if lines:
                        add_text(slide, x + 0.16, by + 0.54, 3.68, max(0.4, ch_h - 0.65), "\\n".join(lines), size=10.5, color=text_color)

    elif layout in ("card-grid-3", "card-grid-4") and s["cards"]:
        add_header(slide, s["kicker"], s["title"], accent_primary, text_color)
        cards = s["cards"][:4]
        if layout == "card-grid-3" or len(cards) == 3:
            cw = (11.9 - 0.3 * 2) / 3
            for ci, c in enumerate(cards[:3]):
                x = 0.7 + ci * (cw + 0.3)
                add_card(slide, x, 1.85, cw, 4.6, card_color, P["border"])
                if c.get("marker"):
                    add_text(slide, x + 0.22, 2.05, cw - 0.44, 0.4, c["marker"], size=13, bold=True, color=accent_primary)
                add_text(slide, x + 0.22, 2.55, cw - 0.44, 0.65, c["title"], size=17, bold=True, color=text_color)
                add_text(slide, x + 0.22, 3.3, cw - 0.44, 2.9, c["body"], size=13, color=muted_color)
        else:
            positions = [(0.7, 1.75), (6.8, 1.75), (0.7, 4.25), (6.8, 4.25)]
            for ci, c in enumerate(cards[:4]):
                x, y = positions[ci]
                add_card(slide, x, y, 5.8, 2.25, card_color, P["border"])
                add_text(slide, x + 0.22, y + 0.2, 5.36, 0.45, f"{c.get('marker', '')}  {c['title']}".strip(), size=16, bold=True, color=accent_primary)
                add_text(slide, x + 0.22, y + 0.75, 5.36, 1.35, c["body"], size=13, color=text_color)

    elif layout == "two-column":
        add_header(slide, s["kicker"], s["title"], accent_primary, text_color)
        lp = s["leftPanel"] or {"eyebrow": "", "title": "Highlight", "body": ""}
        add_card(slide, 0.7, 1.75, 5.2, 4.85, accent_primary, None)
        if lp.get("eyebrow"):
            add_text(slide, 1.0, 2.0, 4.6, 0.35, lp["eyebrow"], size=11, bold=True, color=P["onPrimary"])
        add_text(slide, 1.0, 2.45, 4.6, 0.8, lp.get("title", ""), size=22, bold=True, color=P["onPrimary"])
        add_text(slide, 1.0, 3.35, 4.6, 2.9, lp.get("body", ""), size=14, color=P["onPrimary"])
        ry = 1.8
        if s["rightHeading"]:
            add_text(slide, 6.3, ry, 6.3, 0.5, s["rightHeading"], size=18, bold=True, color=accent_primary)
            ry += 0.6
        if s["rightBody"]:
            add_text(slide, 6.3, ry, 6.3, 1.1, s["rightBody"], size=14, color=text_color)
            ry += 1.2
        for b in s["bullets"][:5]:
            add_text(slide, 6.3, ry, 6.3, 0.55, "•  " + b, size=14, color=text_color)
            ry += 0.58

    elif layout == "quote":
        add_header(slide, s["kicker"], s["title"], accent_primary, text_color)
        add_card(slide, 1.0, 1.9, 11.3, 4.4, card_color, accent_primary)
        add_text(slide, 1.5, 2.35, 10.3, 2.6, f"“{s['quoteText'] or s['subtitle']}”", size=26, bold=True, color=text_color, align=PP_ALIGN.CENTER)
        if s["quoteAttribution"]:
            add_text(slide, 1.5, 5.2, 10.3, 0.55, f"— {s['quoteAttribution']}", size=15, color=muted_color, align=PP_ALIGN.CENTER)

    else:
        add_header(slide, s["kicker"], s["title"], accent_primary, text_color)
        y = 1.75
        if s["subtitle"]:
            add_text(slide, 0.7, y, 11.9, 0.55, s["subtitle"], size=15, color=muted_color)
            y += 0.65
        if s["formula"]:
            f_bg = P.get("calloutBg", card_color)
            f_fg = P.get("calloutText", accent_primary)
            add_card(slide, 0.7, y, 11.9, 1.35, f_bg, f_bg if P.get("calloutBg") else accent_primary)
            add_text(slide, 1.0, y + 0.28, 11.3, 0.75, s["formula"], size=22, bold=True, color=f_fg, align=PP_ALIGN.CENTER)
            y += 1.6
        if s["imageCaption"] or s["imageLabel"]:
            add_card(slide, 0.7, y, 5.0, 3.6, card_color, P["border"])
            add_text(slide, 0.9, y + 1.4, 4.6, 0.8, s["imageCaption"] or s["imageLabel"], size=13, color=muted_color, align=PP_ALIGN.CENTER)
        bx = 6.0 if (s["imageCaption"] or s["imageLabel"]) else 0.9
        bw = 6.6 if (s["imageCaption"] or s["imageLabel"]) else 11.5
        if s["bullets"]:
            by = y
            for b in s["bullets"][:6]:
                add_text(slide, bx, by, bw, 0.55, "•  " + b, size=16, color=text_color)
                by += 0.62
        if s["steps"]:
            for i, st in enumerate(s["steps"][:4], start=1):
                add_card(slide, 0.7, y, 11.9, 0.95, card_color, P["border"])
                add_text(slide, 1.0, y + 0.16, 11.3, 0.65, f"Step {i}: {st['stepTitle']} — {st['content']}", size=14, color=text_color)
                y += 1.1
        if s["callout"]:
            c_bg = P.get("calloutBg", card_color)
            c_fg = P.get("calloutText", P["accent"])
            add_card(slide, 0.7, 5.95, 11.9, 0.72, c_bg, c_bg if P.get("calloutBg") else P["accent"])
            add_text(slide, 0.95, 6.13, 11.4, 0.45, s["callout"], size=13, color=c_fg)

    if s["speakerNotes"]:
        slide.notes_slide.notes_text_frame.text = s["speakerNotes"]
    add_footer(slide, idx, total)

output_name = "boarddeck_presentation.pptx"
prs.save(output_name)
print(f"Saved {output_name} ({total} slides)")
`;
}

function vbaHexToRgbArgs(hex: string): string {
  const clean = hexNoHash(hex).padEnd(6, '0');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return `RGB(${r}, ${g}, ${b})`;
}

function vbaStringExpr(str = ''): string {
  return `"${str
    .replace(/\r?\n/g, '" & vbCrLf & "')
    .replace(/"/g, '""')}"`;
}

/**
 * Generates an executable Microsoft PowerPoint / WPS VBA macro (.bas) using native
 * Shapes, TextBoxes, Connectors, Tables, and Speaker Notes (inspired by xiaobei-skill-image-to-vba).
 */
export function generatePowerPointVba(deck: GeneratedDeck): string {
  const p = deck.brandKit.palette;
  const footerLine = [deck.brandKit.footerText || deck.brandKit.instituteName, deck.brandKit.classLabel]
    .filter(Boolean)
    .join('  ·  ');

  const slideBlocks = deck.slides.map((s, idx) => {
    const n = idx + 1;
    const isBookend = s.layout === 'title' || s.layout === 'closing';
    const bgHex = isBookend && p.bookendBg ? p.bookendBg : p.background;
    const fgHex = isBookend && p.bookendText ? p.bookendText : p.text;
    const mutedHex = isBookend && p.bookendMuted ? p.bookendMuted : p.textMuted;
    const accentHex = isBookend && p.bookendAccent ? p.bookendAccent : p.primary;

    const lines: string[] = [
      `  ' --- Slide ${n}: ${s.title.replace(/[\r\n]+/g, ' ').slice(0, 60)} ---`,
      `  Set sld = prs.Slides.Add(${n}, ppLayoutBlank)`,
      `  sld.FollowMasterBackground = msoFalse`,
      `  sld.Background.Fill.Solid`,
      `  sld.Background.Fill.ForeColor.RGB = ${vbaHexToRgbArgs(bgHex)}`,
    ];

    if (s.speakerNotes) {
      lines.push(
        `  sld.NotesPage.Shapes.Placeholders(2).TextFrame.TextRange.Text = ${vbaStringExpr(s.speakerNotes)}`,
      );
    }

    if (s.layout === 'title' || s.layout === 'section' || s.layout === 'closing') {
      if (s.kicker) {
        lines.push(
          `  Call BD_AddText(sld, "BD_Kicker_${n}", 54, 145, 760, 28, ${vbaStringExpr(s.kicker)}, 13, True, ${vbaHexToRgbArgs(accentHex)}, ${s.layout === 'title' ? 'ppAlignLeft' : 'ppAlignCenter'})`,
        );
      }
      lines.push(
        `  Call BD_AddText(sld, "BD_Title_${n}", 54, 182, 850, 120, ${vbaStringExpr(s.title)}, 36, True, ${vbaHexToRgbArgs(fgHex)}, ${s.layout === 'title' ? 'ppAlignLeft' : 'ppAlignCenter'})`,
      );
      if (s.subtitle) {
        lines.push(
          `  Call BD_AddText(sld, "BD_Sub_${n}", 54, 312, 780, 68, ${vbaStringExpr(s.subtitle)}, 16, False, ${vbaHexToRgbArgs(mutedHex)}, ${s.layout === 'title' ? 'ppAlignLeft' : 'ppAlignCenter'})`,
        );
      }
    } else {
      if (s.kicker) {
        lines.push(
          `  Call BD_AddText(sld, "BD_Kicker_${n}", 52, 30, 800, 22, ${vbaStringExpr(s.kicker)}, 11, True, ${vbaHexToRgbArgs(accentHex)}, ppAlignLeft)`,
        );
      }
      lines.push(
        `  Call BD_AddText(sld, "BD_Title_${n}", 52, 52, 840, 48, ${vbaStringExpr(s.title)}, 25, True, ${vbaHexToRgbArgs(fgHex)}, ppAlignLeft)`,
      );

      if (s.layout === 'table' && (s.tableHeaders?.length || 0) > 0) {
        const hdrs = s.tableHeaders || [];
        const rows = (s.tableRows || []).slice(0, 7);
        const cols = Math.max(1, hdrs.length);
        const rCount = 1 + rows.length;
        lines.push(`  Set tblShp = sld.Shapes.AddTable(${rCount}, ${cols}, 52, 134, 856, ${Math.min(340, rCount * 42)})`);
        lines.push(`  tblShp.Name = "BD_Table_${n}"`);
        hdrs.forEach((h, cIdx) => {
          lines.push(`  With tblShp.Table.Cell(1, ${cIdx + 1}).Shape`);
          lines.push(`    .Fill.Solid: .Fill.ForeColor.RGB = ${vbaHexToRgbArgs(accentHex)}`);
          lines.push(`    .TextFrame.TextRange.Text = ${vbaStringExpr(h)}`);
          lines.push(`    .TextFrame.TextRange.Font.Bold = msoTrue`);
          lines.push(`    .TextFrame.TextRange.Font.Size = 12`);
          lines.push(`    .TextFrame.TextRange.Font.Color.RGB = ${vbaHexToRgbArgs(p.onPrimary)}`);
          lines.push(`  End With`);
        });
        rows.forEach((row, rIdx) => {
          hdrs.forEach((_, cIdx) => {
            const val = row[cIdx] ?? '';
            lines.push(`  With tblShp.Table.Cell(${rIdx + 2}, ${cIdx + 1}).Shape`);
            lines.push(`    .Fill.Solid: .Fill.ForeColor.RGB = ${vbaHexToRgbArgs(p.surface)}`);
            lines.push(`    .TextFrame.TextRange.Text = ${vbaStringExpr(val)}`);
            lines.push(`    .TextFrame.TextRange.Font.Size = 11.5`);
            lines.push(`    .TextFrame.TextRange.Font.Color.RGB = ${vbaHexToRgbArgs(fgHex)}`);
            lines.push(`  End With`);
          });
        });
      } else if (s.layout === 'mindmap' && s.mindmapData) {
        const mm = s.mindmapData;
        const branches = (mm.branches || []).slice(0, 6);
        lines.push(
          `  Call BD_AddCard(sld, "BD_MM_Hub_${n}", 366, 232, 228, 92, ${vbaHexToRgbArgs(accentHex)}, ${vbaHexToRgbArgs(accentHex)}, ${vbaStringExpr(mm.center || s.title)}, 14, ${vbaHexToRgbArgs(p.onPrimary)})`,
        );
        const half = Math.ceil(branches.length / 2);
        branches.forEach((br, bIdx) => {
          const isLeft = bIdx < half;
          const colIdx = isLeft ? bIdx : bIdx - half;
          const colCount = isLeft ? half : Math.max(1, branches.length - half);
          const cardH = Math.floor((340 - 14 * (colCount - 1)) / colCount);
          const cy = 128 + colIdx * (cardH + 14);
          const cx = isLeft ? 52 : 636;
          const body = [br.title, ...(br.children || []).slice(0, 3).map((c) => `• ${c}`)].join('\n');
          lines.push(
            `  Call BD_AddConnector(sld, "BD_MM_Link_${n}_${bIdx}", ${isLeft ? cx + 272 : 594}, ${isLeft ? cy + Math.floor(cardH / 2) : 278}, ${isLeft ? 366 : cx}, ${isLeft ? 278 : cy + Math.floor(cardH / 2)}, ${vbaHexToRgbArgs(accentHex)}, False)`,
          );
          lines.push(
            `  Call BD_AddCard(sld, "BD_MM_Branch_${n}_${bIdx}", ${cx}, ${cy}, 272, ${cardH}, ${vbaHexToRgbArgs(p.surface)}, ${vbaHexToRgbArgs(p.surfaceBorder)}, ${vbaStringExpr(body)}, 11.5, ${vbaHexToRgbArgs(fgHex)})`,
          );
        });
      } else if (s.layout === 'process-flow' && (s.flowSteps?.length || 0) > 0) {
        const steps = (s.flowSteps || []).slice(0, 5);
        const gap = 24;
        const cardW = Math.floor((856 - gap * (steps.length - 1)) / steps.length);
        steps.forEach((st, fIdx) => {
          const cx = 52 + fIdx * (cardW + gap);
          const txt = `${st.badge || fIdx + 1}. ${st.title}${st.detail ? `\n${st.detail}` : ''}`;
          lines.push(
            `  Call BD_AddCard(sld, "BD_Flow_${n}_${fIdx}", ${cx}, 150, ${cardW}, 250, ${vbaHexToRgbArgs(p.surface)}, ${vbaHexToRgbArgs(p.surfaceBorder)}, ${vbaStringExpr(txt)}, 12, ${vbaHexToRgbArgs(fgHex)})`,
          );
          if (fIdx < steps.length - 1) {
            lines.push(
              `  Call BD_AddConnector(sld, "BD_FlowArrow_${n}_${fIdx}", ${cx + cardW + 3}, 275, ${cx + cardW + gap - 3}, 275, ${vbaHexToRgbArgs(accentHex)}, True)`,
            );
          }
        });
      } else if (
        s.layout === 'mcq' ||
        s.layout === 'mcq-bilingual' ||
        s.layout === 'mcq-bilingual-stacked'
      ) {
        const stem = [s.questionTextHi, s.questionText].filter(Boolean).join('\n');
        lines.push(
          `  Call BD_AddCard(sld, "BD_Stem_${n}", 52, 114, 856, 130, ${vbaHexToRgbArgs(p.surface)}, ${vbaHexToRgbArgs(p.surfaceBorder)}, ${vbaStringExpr(stem)}, 14, ${vbaHexToRgbArgs(fgHex)})`,
        );
        const opts = (s.options || []).slice(0, 4);
        opts.forEach((o, oIdx) => {
          const col = oIdx % 2;
          const row = Math.floor(oIdx / 2);
          const ox = 52 + col * 438;
          const oy = 258 + row * 78;
          const isRight = s.correctAnswer === o.label;
          lines.push(
            `  Call BD_AddCard(sld, "BD_Opt_${n}_${o.label}", ${ox}, ${oy}, 418, 66, ${vbaHexToRgbArgs(p.surface)}, ${vbaHexToRgbArgs(isRight ? accentHex : p.surfaceBorder)}, ${vbaStringExpr(`${o.label}. ${o.text}`)}, 12.5, ${vbaHexToRgbArgs(fgHex)})`,
          );
        });
      } else {
        const bodyLines = [
          ...(s.subtitle ? [s.subtitle] : []),
          ...(s.bullets || []).map((b) => `• ${b}`),
          ...(s.cards || []).map((c) => `• ${c.title}: ${c.body}`),
          ...(s.steps || []).map((st, si) => `Step ${si + 1} · ${st.stepTitle}: ${st.content}`),
          ...(s.stats || []).map((st) => `${st.value} — ${st.label}`),
          ...(s.timelineItems || []).map((tl) => `${tl.label}: ${tl.title}`),
          ...(s.quoteText ? [`"${s.quoteText}"`] : []),
        ].slice(0, 9);
        if (s.formula) bodyLines.unshift(`Formula: ${s.formula}`);
        if (bodyLines.length > 0) {
          lines.push(
            `  Call BD_AddText(sld, "BD_Body_${n}", 52, 124, 856, 330, ${vbaStringExpr(bodyLines.join('\n'))}, 15, False, ${vbaHexToRgbArgs(fgHex)}, ppAlignLeft)`,
          );
        }
      }

      if (s.callout) {
        lines.push(
          `  Call BD_AddCard(sld, "BD_Callout_${n}", 52, 434, 856, 46, ${vbaHexToRgbArgs(p.surface)}, ${vbaHexToRgbArgs(accentHex)}, ${vbaStringExpr(s.callout)}, 11.5, ${vbaHexToRgbArgs(fgHex)})`,
        );
      }
      if (footerLine) {
        lines.push(
          `  Call BD_AddText(sld, "BD_Footer_${n}", 52, 502, 720, 22, ${vbaStringExpr(footerLine)}, 9.5, False, ${vbaHexToRgbArgs(mutedHex)}, ppAlignLeft)`,
        );
      }
      lines.push(
        `  Call BD_AddText(sld, "BD_Page_${n}", 790, 502, 118, 22, "${n} / ${deck.slides.length}", 9.5, False, ${vbaHexToRgbArgs(mutedHex)}, ppAlignRight)`,
      );
    }
    return lines.join('\n');
  });

  return `Attribute VB_Name = "BoardDeckBuilder"
' Auto-generated Microsoft PowerPoint / WPS VBA Macro for "${deck.title}"
' Creates 100% native, named, editable Office Shapes, Tables, Vector Connectors & Notes.
' Usage: PowerPoint -> Alt+F11 -> Insert > Module -> Paste -> Run Sub BuildBoardDeck()
Option Explicit

Public Sub BuildBoardDeck()
  Dim prs As Presentation
  Dim sld As Slide
  Dim tblShp As Shape

  Set prs = Presentations.Add(msoTrue)
  prs.PageSetup.SlideSize = ppSlideSizeOnScreen16x9
  prs.PageSetup.SlideWidth = 960
  prs.PageSetup.SlideHeight = 540

${slideBlocks.join('\n\n')}

  MsgBox "Built ${deck.slides.length} editable slides in PowerPoint.", vbInformation, "Board Deck"
End Sub

Private Sub BD_AddText(ByVal sld As Slide, ByVal shpName As String, _
    ByVal x As Single, ByVal y As Single, ByVal w As Single, ByVal h As Single, _
    ByVal txt As String, ByVal fontSize As Single, ByVal isBold As Boolean, _
    ByVal fontColor As Long, ByVal alignMode As PpParagraphAlignment)
  Dim shp As Shape
  Set shp = sld.Shapes.AddTextbox(msoTextOrientationHorizontal, x, y, w, h)
  shp.Name = shpName
  With shp.TextFrame
    .WordWrap = msoTrue
    .AutoSize = ppAutoSizeNone
    .TextRange.Text = txt
    .TextRange.Font.Name = "Poppins"
    .TextRange.Font.Size = fontSize
    .TextRange.Font.Bold = IIf(isBold, msoTrue, msoFalse)
    .TextRange.Font.Color.RGB = fontColor
    .TextRange.ParagraphFormat.Alignment = alignMode
  End With
End Sub

Private Sub BD_AddCard(ByVal sld As Slide, ByVal shpName As String, _
    ByVal x As Single, ByVal y As Single, ByVal w As Single, ByVal h As Single, _
    ByVal fillColor As Long, ByVal borderColor As Long, _
    ByVal txt As String, ByVal fontSize As Single, ByVal textColor As Long)
  Dim shp As Shape
  Set shp = sld.Shapes.AddShape(msoShapeRoundedRectangle, x, y, w, h)
  shp.Name = shpName
  shp.Adjustments(1) = 0.08
  shp.Shadow.Visible = msoFalse
  shp.Fill.Solid
  shp.Fill.ForeColor.RGB = fillColor
  shp.Line.Visible = msoTrue
  shp.Line.Weight = 1
  shp.Line.ForeColor.RGB = borderColor
  With shp.TextFrame
    .WordWrap = msoTrue
    .AutoSize = ppAutoSizeNone
    .MarginLeft = 10: .MarginRight = 10: .MarginTop = 8: .MarginBottom = 8
    .TextRange.Text = txt
    .TextRange.Font.Name = "Poppins"
    .TextRange.Font.Size = fontSize
    .TextRange.Font.Color.RGB = textColor
  End With
End Sub

Private Sub BD_AddConnector(ByVal sld As Slide, ByVal shpName As String, _
    ByVal x1 As Single, ByVal y1 As Single, ByVal x2 As Single, ByVal y2 As Single, _
    ByVal lineColor As Long, ByVal hasArrow As Boolean)
  Dim shp As Shape
  Set shp = sld.Shapes.AddConnector(msoConnectorElbow, x1, y1, x2, y2)
  shp.Name = shpName
  shp.Line.Weight = 1.8
  shp.Line.ForeColor.RGB = lineColor
  If hasArrow Then
    shp.Line.EndArrowheadStyle = msoArrowheadTriangle
  End If
End Sub
`;
}

