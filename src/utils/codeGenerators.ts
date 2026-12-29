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
      if (slide.layout === 'title') {
        return `% --- Slide ${idx + 1}: Title ---
\\begin{frame}[plain]
  \\titlepage
\\end{frame}`;
      }

      if (slide.layout === 'section') {
        return `% --- Slide ${idx + 1}: Section Divider ---
\\begin{frame}[plain]
  \\vfill
  \\centering
  {\\color{BrandPrimary}\\small ${escapeLatex(slide.kicker || 'Section')}}\\\\[0.6em]
  {\\Huge\\bfseries\\color{BrandText} ${escapeLatex(slide.title)}}\\\\[0.5em]
  ${slide.subtitle ? `{\\large\\color{BrandMuted} ${escapeLatex(slide.subtitle)}}` : ''}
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
        return `% --- Slide ${idx + 1}: MCQ ---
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

      if (slide.layout === 'formula') {
        const bullets = (slide.bullets || [])
          .map((b) => `    \\item ${escapeLatex(b)}`)
          .join('\n');
        return `% --- Slide ${idx + 1}: Formula ---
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
        return `% --- Slide ${idx + 1}: Worked Example ---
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
        return `% --- Slide ${idx + 1}: Table ---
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
        return `% --- Slide ${idx + 1}: Chart (${slide.chartData.type}) ---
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
        return `% --- Slide ${idx + 1}: Comparison ---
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
        return `% --- Slide ${idx + 1}: Timeline ---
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
        return `% --- Slide ${idx + 1}: KPI Stats ---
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
        return `% --- Slide ${idx + 1}: Process Flow ---
\\begin{frame}{${escapeLatex(slide.title)}}
  \\begin{enumerate}
${steps}
  \\end{enumerate}
\\end{frame}`;
      }

      const bullets = (slide.bullets || [])
        .map((b) => `    \\item ${escapeLatex(b)}`)
        .join('\n');
      return `% --- Slide ${idx + 1}: ${slide.layout} ---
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

  return `% Generated by BoardDeck — Compile with: pdflatex deck.tex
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
\\institute{${escapeLatex(instituteName)} --- ${escapeLatex(classLabel)}}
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
      options: s.options || [],
      correctAnswer: s.correctAnswer || '',
      explanation: s.explanation || '',
      examTag: s.examTag || '',
      difficulty: s.difficulty || '',
      steps: s.steps || [],
      cards: s.cards || [],
      tableHeaders: s.tableHeaders || [],
      tableRows: s.tableRows || [],
      chartData: s.chartData || null,
      comparisonLeft: s.comparisonLeft || null,
      comparisonRight: s.comparisonRight || null,
      timelineItems: s.timelineItems || [],
      stats: s.stats || [],
      flowSteps: s.flowSteps || [],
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
from pptx.enum.text import PP_ALIGN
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
    p.text = f"{DECK['footerText']}   ·   {DECK['classLabel']}"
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

total = len(DECK["slides"])
for idx, s in enumerate(DECK["slides"], start=1):
    slide = prs.slides.add_slide(blank)
    is_bookend = bool(P.get("bookendBg")) and s["layout"] in ("title", "section")
    is_alt = (not is_bookend) and bool(P.get("alternateBg")) and ((idx - 1) % 2 == 0)
    bg_color = P["bookendBg"] if is_bookend else (P["alternateBg"] if is_alt else P["background"])
    card_color = P["alternateSurface"] if (is_alt and P.get("alternateSurface")) else P["surface"]
    text_color = P.get("bookendText", P["text"]) if is_bookend else P["text"]
    muted_color = P.get("bookendMuted", P["textMuted"]) if is_bookend else P["textMuted"]
    accent_primary = P.get("bookendAccent", P["primary"]) if is_bookend else (P["accent"] if is_alt else P["primary"])
    set_bg(slide, bg_color)

    if s["layout"] == "title":
        add_text(slide, 0.9, 1.5, 11.5, 0.45, DECK["instituteName"] + "  ·  " + DECK["classLabel"], size=14, bold=True, color=accent_primary)
        add_text(slide, 0.9, 2.1, 11.5, 2.1, s["title"], size=44, bold=True, color=text_color)
        if s["subtitle"]:
            add_text(slide, 0.9, 4.35, 9.8, 1.1, s["subtitle"], size=20, color=muted_color)
    elif s["layout"] == "mcq":
        meta = f"Q{s['questionNumber'] or idx}"
        if s["examTag"]:
            meta += f"  ·  {s['examTag']}"
        if s["difficulty"]:
            meta += f"  ·  {s['difficulty']}"
        add_text(slide, 0.7, 0.45, 10.0, 0.35, meta, size=12, bold=True, color=accent_primary)
        add_text(slide, 0.7, 0.85, 11.9, 0.65, s["title"], size=26, bold=True, color=text_color)
        add_card(slide, 0.7, 1.65, 11.9, 1.65, card_color, P["border"])
        add_text(slide, 1.0, 1.9, 11.3, 1.25, s["questionText"], size=18, color=text_color)

        positions = [(0.7, 3.65), (6.8, 3.65), (0.7, 4.85), (6.8, 4.85)]
        for i, opt in enumerate(s["options"][:4]):
            x, y = positions[i]
            is_correct = opt["label"] == s["correctAnswer"]
            add_card(slide, x, y, 5.8, 0.95, card_color, accent_primary if is_correct else P["border"])
            add_text(slide, x + 0.25, y + 0.22, 5.3, 0.55, f"{opt['label']}.  {opt['text']}", size=15, bold=is_correct, color=text_color)

        if s["correctAnswer"] or s["explanation"]:
            note = f"Answer {s['correctAnswer']}: {s['explanation']}" if s["correctAnswer"] else s["explanation"]
            add_text(slide, 0.7, 6.0, 11.9, 0.75, note, size=12, color=P["accent"])
    else:
        if s["kicker"]:
            add_text(slide, 0.7, 0.45, 10.5, 0.35, s["kicker"], size=12, bold=True, color=accent_primary)
        add_text(slide, 0.7, 0.85, 11.9, 0.7, s["title"], size=28, bold=True, color=text_color)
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
        if s["bullets"]:
            for b in s["bullets"][:6]:
                add_text(slide, 0.9, y, 11.5, 0.55, "•  " + b, size=16, color=text_color)
                y += 0.62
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
