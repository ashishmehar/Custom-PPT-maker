import { ArrowLeft, ExternalLink, MapPin, ShieldCheck } from 'lucide-react';
import { AppView } from '../types/deck';
import { LEGAL_NAV_VIEWS, ROUTES, SITE_BRAND } from '../utils/seo';

interface InfoPageProps {
  view: Extract<AppView, 'about' | 'privacy' | 'terms' | 'disclaimer' | 'contact'>;
  onNavigate: (view: AppView) => void;
}

const LAST_UPDATED = 'December 28, 2026';

function LegalSection({
  heading,
  children,
}: {
  heading: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2.5 border-t border-[#ECEFF4] pt-6 first:border-t-0 first:pt-0">
      <h2 className="font-display text-lg font-semibold text-[#111827]">{heading}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-[#475569]">{children}</div>
    </section>
  );
}

export default function LegalPages({ view, onNavigate }: InfoPageProps) {
  const meta = ROUTES[view];

  return (
    <main className="max-w-[1040px] mx-auto px-4 sm:px-6 py-6 md:py-12">
      <div className="mb-6">
        <a
          href="/builder"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('builder');
          }}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E40AF] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Builder
        </a>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        {/* Sidebar Navigation across Info & Legal Pages */}
        <aside className="md:col-span-3 md:sticky md:top-[84px]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-2.5">
            About &amp; Legal
          </p>
          <nav className="flex md:flex-col gap-1 overflow-x-auto pb-2 md:pb-0">
            {LEGAL_NAV_VIEWS.map((item) => {
              const active = view === item;
              return (
                <a
                  key={item}
                  href={ROUTES[item].path}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(item);
                  }}
                  className={`px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#EFF6FF] text-[#1E40AF]'
                      : 'text-[#525B6C] hover:bg-white hover:text-[#111827]'
                  }`}
                >
                  {ROUTES[item].label}
                </a>
              );
            })}
          </nav>

          <div className="hidden md:block mt-6 rounded-xl border border-[#E2E5EB] bg-white p-4">
            <p className="text-xs font-semibold text-[#111827]">Made by {SITE_BRAND.creatorName}</p>
            <p className="mt-1 text-xs text-[#64748B] flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              {SITE_BRAND.location}
            </p>
            <a
              href={SITE_BRAND.creatorUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[#1E40AF] hover:underline"
            >
              {SITE_BRAND.creatorDisplayUrl}
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </aside>

        {/* Main Content Card */}
        <article className="md:col-span-9 bg-white border border-[#E2E5EB] rounded-2xl p-6 md:p-10 space-y-6">
          <header className="border-b border-[#E2E5EB] pb-5">
            <p className="text-xs font-medium text-[#1E40AF] mb-1.5">
              {SITE_BRAND.appName} ({SITE_BRAND.appSubtitle}) · {SITE_BRAND.creatorName} · {SITE_BRAND.city}
            </p>
            <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-[#111827]">
              {view === 'about' && 'About Board Deck & Ashish Mehar'}
              {view === 'privacy' && 'Privacy Policy'}
              {view === 'terms' && 'Terms of Service'}
              {view === 'disclaimer' && 'Disclaimer & Copyright Notice'}
              {view === 'contact' && 'Contact Ashish Mehar'}
            </h1>
            {view !== 'about' && view !== 'contact' && (
              <p className="mt-2 text-xs text-[#64748B]">Last updated: {LAST_UPDATED}</p>
            )}
            <p className="mt-2.5 text-sm text-[#525B6C] leading-relaxed">{meta.description}</p>
          </header>

          {view === 'about' && (
            <div className="space-y-6">
              <LegalSection heading="Built for Teaching Institutes & Digital Boards">
                <p>
                  <strong>Board Deck</strong> is a dedicated{' '}
                  <strong>PPT maker for teaching institutes</strong>, coaching classes, and
                  independent educators across <strong>Bilaspur, Chhattisgarh</strong> and India,
                  hosted at{' '}
                  <a
                    href={SITE_BRAND.appUrl}
                    className="font-medium text-[#1E40AF] hover:underline"
                  >
                    {SITE_BRAND.appDisplayUrl}
                  </a>
                  . Created by{' '}
                  <a
                    href={SITE_BRAND.creatorUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[#1E40AF] hover:underline"
                  >
                    Ashish Mehar
                  </a>
                  , it turns handwritten notes, scanned question papers, PDFs, and Word documents
                  into crisp, classroom-ready PowerPoint (`.pptx`), high-resolution 140×78 cm PDF,
                  LaTeX Beamer (`.tex`), and Python (`python-pptx`) decks.
                </p>
                <p>
                  Whether you teach CGPSC, SSC, JEE, NEET, or school board batches on a smart
                  interactive flat panel, Board Deck supports bilingual Hindi–English MCQs (side-by-side
                  and Hindi-first stacked layouts with open solving space), Google Poppins typography,
                  global classroom text scaling, answer-key toggles, and custom institute branding.
                </p>
              </LegalSection>

              <LegalSection heading="Core Workspace Pages">
                <ul className="list-disc pl-5 space-y-1.5">
                  <li>
                    <strong>Builder:</strong> Upload notes, PDFs, or DOCX files, choose slide
                    style and bilingual MCQ layout, and generate complete classroom decks.
                  </li>
                  <li>
                    <strong>Slide Studio:</strong> Review and edit text, options, and solving space,
                    adjust global text size for back-row visibility, and export PPTX or PDF.
                  </li>
                  <li>
                    <strong>Brand Kit:</strong> Save your coaching institute’s name, logo, colors,
                    and footer rules once and reuse them across every deck.
                  </li>
                  <li>
                    <strong>Code Export:</strong> Copy or download clean LaTeX Beamer and Python
                    slide-generation scripts for automated workflows.
                  </li>
                </ul>
              </LegalSection>

              <LegalSection heading="About the Creator">
                <p>
                  <strong>{SITE_BRAND.creatorName}</strong> is a developer and digital product
                  builder based in <strong>{SITE_BRAND.location}</strong>, focused on practical web
                  tools and presentation automation for educators and teaching institutes. Visit{' '}
                  <a
                    href={SITE_BRAND.creatorUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[#1E40AF] hover:underline"
                  >
                    https://ashishmehar.in/
                  </a>{' '}
                  to explore more work and get in touch.
                </p>
              </LegalSection>
            </div>
          )}

          {view === 'privacy' && (
            <div className="space-y-6">
              <LegalSection heading="1. Overview">
                <p>
                  Board Deck (created by <strong>{SITE_BRAND.creatorName}</strong>,{' '}
                  <a
                    href={SITE_BRAND.creatorUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#1E40AF] hover:underline"
                  >
                    {SITE_BRAND.creatorDisplayUrl}
                  </a>
                  ) respects your privacy. This Privacy Policy explains how information is handled
                  when you use this PPT maker for teaching institutes.
                </p>
              </LegalSection>

              <LegalSection heading="2. Uploaded Notes, Images, PDFs & Documents">
                <p>
                  Files and prompts you upload to generate slides are transmitted securely to our
                  server endpoint solely to extract text, tables, formulas, and MCQs and return
                  structured slide data to your browser. We do <strong>not</strong> sell your study
                  material or maintain a permanent server-side database of your decks or logos.
                </p>
              </LegalSection>

              <LegalSection heading="3. Third-Party AI Processing">
                <p>
                  Slide extraction and drafting are processed via the server-configured Google
                  Gemini API. Uploaded content is sent over HTTPS strictly for fulfilling your
                  generation request. Please avoid uploading sensitive personal records, student
                  identity documents, or confidential institutional data.
                </p>
              </LegalSection>

              <LegalSection heading="4. Local Browser Storage">
                <p>
                  Your active deck, recent deck history, and institute Brand Kit (name, colors,
                  logo, font scale) are stored locally in your own browser using{' '}
                  <code>localStorage</code> so you can return to your work without creating an
                  account. You can clear this data at any time through your browser settings or the
                  delete buttons in the app.
                </p>
              </LegalSection>

              <LegalSection heading="5. Cookies & Analytics">
                <p>
                  Board Deck does not run third-party advertising trackers or cross-site profiling
                  cookies. Standard server logs may temporarily record basic operational diagnostics
                  (such as error status codes) to keep the service reliable.
                </p>
              </LegalSection>

              <LegalSection heading="6. Changes & Contact">
                <p>
                  We may update this policy as features evolve. Any questions about privacy can be
                  directed to {SITE_BRAND.creatorName} via{' '}
                  <a
                    href={SITE_BRAND.creatorUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#1E40AF] hover:underline"
                  >
                    https://ashishmehar.in/
                  </a>
                  .
                </p>
              </LegalSection>
            </div>
          )}

          {view === 'terms' && (
            <div className="space-y-6">
              <LegalSection heading="1. Acceptance of Terms">
                <p>
                  By accessing or using Board Deck, a PPT maker for teaching institutes operated by{' '}
                  <strong>{SITE_BRAND.creatorName}</strong> ({SITE_BRAND.location}), you agree to
                  these Terms of Service. If you do not agree, please discontinue use of the app.
                </p>
              </LegalSection>

              <LegalSection heading="2. Ownership of Content & Exported Slides">
                <p>
                  You retain full ownership of all notes, question banks, logos, and teaching
                  materials you upload, as well as the PPTX, PDF, LaTeX, and Python slide decks you
                  export. You are responsible for ensuring you have the right to use any uploaded
                  copyrighted textbook excerpts, exam papers, or institute trademarks.
                </p>
              </LegalSection>

              <LegalSection heading="3. Acceptable Use">
                <p>
                  You agree not to misuse the service, attempt to bypass rate limits, disrupt server
                  infrastructure, upload unlawful or malicious files, or extract/reverse-engineer
                  private server credentials.
                </p>
              </LegalSection>

              <LegalSection heading="4. Service Availability & External APIs">
                <p>
                  Slide generation depends on external AI services and network availability. While
                  we strive for reliable uptime, the service is provided on an &ldquo;as is&rdquo;
                  and &ldquo;as available&rdquo; basis without warranties of uninterrupted
                  operation, specific rate limits, or error-free extraction.
                </p>
              </LegalSection>

              <LegalSection heading="5. Intellectual Property">
                <p>
                  The Board Deck interface, templates, workflow design, and branding are ©{' '}
                  {SITE_BRAND.copyrightYear} {SITE_BRAND.creatorName} (
                  <a
                    href={SITE_BRAND.creatorUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#1E40AF] hover:underline"
                  >
                    {SITE_BRAND.creatorDisplayUrl}
                  </a>
                  ). Unauthorized resale or misrepresentation of this platform as your own software
                  is prohibited without permission.
                </p>
              </LegalSection>

              <LegalSection heading="6. Governing Law">
                <p>
                  These terms are governed by the laws of India, with courts located in{' '}
                  <strong>Bilaspur, Chhattisgarh</strong> holding jurisdiction over any disputes.
                </p>
              </LegalSection>
            </div>
          )}

          {view === 'disclaimer' && (
            <div className="space-y-6">
              <LegalSection heading="1. Educational & AI Accuracy Disclaimer">
                <p>
                  Board Deck uses automated optical character recognition (OCR) and AI drafting to
                  convert handwritten notes, screenshots, PDFs, and Word files into slides. While
                  built for high accuracy in English and Hindi (Devanagari), automated extraction
                  can occasionally misread blurred text, numbers, formulas, MCQ options, or printed
                  answer keys.
                </p>
                <p className="flex items-start gap-2 rounded-lg border border-[#DBEAFE] bg-[#EFF6FF] p-3.5 text-[#1E3A8A]">
                  <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Teachers and coaching institutes should always review generated questions,
                    options, calculations, and answer keys inside <strong>Slide Studio</strong>{' '}
                    before teaching live or distributing PDFs to students.
                  </span>
                </p>
              </LegalSection>

              <LegalSection heading="2. Third-Party Exam & Publisher Content">
                <p>
                  References to competitive exams (such as CGPSC, SSC, JEE, NEET, or state board
                  papers) are strictly for educational formatting and classroom teaching support.
                  Board Deck and {SITE_BRAND.creatorName} are independent and not affiliated with,
                  sponsored by, or endorsed by any government commission or exam board.
                </p>
              </LegalSection>

              <LegalSection heading="3. Limitation of Liability">
                <p>
                  In no event shall {SITE_BRAND.creatorName} or Board Deck be liable for academic
                  errors, missed exam marks, data loss from cleared browser storage, or indirect
                  damages arising from reliance on automatically generated slide content.
                </p>
              </LegalSection>

              <LegalSection heading="4. Copyright & Attribution">
                <p>
                  © {SITE_BRAND.copyrightYear}{' '}
                  <a
                    href={SITE_BRAND.creatorUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[#1E40AF] hover:underline"
                  >
                    {SITE_BRAND.creatorName}
                  </a>
                  . All rights reserved. Designed and developed in {SITE_BRAND.location}.
                </p>
              </LegalSection>
            </div>
          )}

          {view === 'contact' && (
            <div className="space-y-6">
              <LegalSection heading="Get in Touch">
                <p>
                  Board Deck is built and maintained by{' '}
                  <strong>{SITE_BRAND.creatorName}</strong> in{' '}
                  <strong>{SITE_BRAND.location}</strong>. Whether you run a coaching institute in
                  Bilaspur looking for custom slide layouts, found a formatting issue, or want to
                  collaborate on educational automation tools, reach out directly through the
                  official website.
                </p>
              </LegalSection>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="rounded-xl border border-[#E2E5EB] bg-[#F8FAFC] p-5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Official Website
                  </p>
                  <a
                    href={SITE_BRAND.creatorUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 text-base font-semibold text-[#1E40AF] hover:underline"
                  >
                    https://ashishmehar.in/
                    <ExternalLink className="h-4 w-4" />
                  </a>
                  <p className="mt-1.5 text-xs text-[#64748B]">
                    Portfolio, updates, and direct contact options for {SITE_BRAND.creatorName}.
                  </p>
                </div>

                <div className="rounded-xl border border-[#E2E5EB] bg-[#F8FAFC] p-5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Location
                  </p>
                  <p className="mt-2 flex items-center gap-1.5 text-base font-semibold text-[#111827]">
                    <MapPin className="h-4 w-4 text-[#1E40AF] shrink-0" />
                    {SITE_BRAND.location}
                  </p>
                  <p className="mt-1.5 text-xs text-[#64748B]">
                    Building digital-board PPT makers &amp; tools for teaching institutes.
                  </p>
                </div>
              </div>
            </div>
          )}
        </article>
      </div>
    </main>
  );
}
