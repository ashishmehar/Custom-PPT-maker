import { ExternalLink, MapPin } from 'lucide-react';
import { AppView } from '../types/deck';
import { LEGAL_NAV_VIEWS, ROUTES, SITE_BRAND, WORKSPACE_NAV_VIEWS } from '../utils/seo';

interface SiteFooterProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
}

export default function SiteFooter({ activeView, onNavigate }: SiteFooterProps) {
  return (
    <footer className="mt-auto border-t border-[#E2E5EB] bg-white">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
          {/* Brand Column */}
          <div className="md:col-span-6 space-y-2.5">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('home');
                }}
                className="inline-flex items-center gap-2 font-display text-base font-semibold tracking-[-0.02em] text-[#0F172A] hover:text-[#1E40AF] transition-colors"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="w-5 h-5 shrink-0"
                  fill="none"
                >
                  <rect width="24" height="24" rx="6" fill="#0F172A" />
                  <rect x="4.5" y="6" width="15" height="10.5" rx="1.5" stroke="#FFFFFF" strokeWidth="1.5" />
                  <rect x="7" y="9" width="6.5" height="1.5" rx="0.75" fill="#60A5FA" />
                  <rect x="7" y="12" width="10" height="1.4" rx="0.7" fill="#FFFFFF" fillOpacity="0.78" />
                  <path d="M9.5 18.5h5" stroke="#94A3B8" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
                <span>{SITE_BRAND.appName}</span>
              </a>
              <span className="text-xs font-medium text-[#1E40AF]">
                {SITE_BRAND.appSubtitle}
              </span>
              <span className="text-xs text-[#64748B]">
                · Made by{' '}
                <a
                  href={SITE_BRAND.creatorUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#1E40AF] hover:underline inline-flex items-center gap-0.5"
                >
                  {SITE_BRAND.creatorName}
                  <ExternalLink className="h-3 w-3" />
                </a>
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#525B6C] max-w-md">
              A fast PPT maker for teaching institutes and coaching classes. Convert handwritten
              notes, PDFs, Word sheets, and bilingual Hindi–English MCQs into branded digital-board
              PowerPoint, 140×78 cm PDF, LaTeX Beamer, and Python slide decks.
            </p>
            <p className="text-xs text-[#64748B] flex items-center gap-1.5 pt-0.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
              <span>{SITE_BRAND.location}</span>
            </p>
          </div>

          {/* Pages Column */}
          <div className="md:col-span-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-3">
              Pages
            </h3>
            <ul className="space-y-2">
              {WORKSPACE_NAV_VIEWS.map((view) => {
                const isActive = activeView === view;
                return (
                  <li key={view}>
                    <a
                      href={ROUTES[view].path}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(view);
                      }}
                      className={`text-xs transition-colors ${
                        isActive
                          ? 'font-semibold text-[#1E40AF]'
                          : 'text-[#525B6C] hover:text-[#111827]'
                      }`}
                    >
                      {ROUTES[view].label}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Legal & Info Column */}
          <div className="md:col-span-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-3">
              About &amp; Legal
            </h3>
            <ul className="space-y-2">
              {LEGAL_NAV_VIEWS.map((view) => {
                const isActive = activeView === view;
                return (
                  <li key={view}>
                    <a
                      href={ROUTES[view].path}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(view);
                      }}
                      className={`text-xs transition-colors ${
                        isActive
                          ? 'font-semibold text-[#1E40AF]'
                          : 'text-[#525B6C] hover:text-[#111827]'
                      }`}
                    >
                      {ROUTES[view].label}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Bottom Copyright Strip */}
        <div className="mt-8 pt-5 border-t border-[#ECEFF4] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#64748B]">
          <p>
            © {SITE_BRAND.copyrightYear} {SITE_BRAND.appName} ({SITE_BRAND.appSubtitle}) · Made by{' '}
            <a
              href={SITE_BRAND.creatorUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#111827] hover:text-[#1E40AF] hover:underline"
            >
              {SITE_BRAND.creatorName}
            </a>{' '}
            ·{' '}
            <a
              href={SITE_BRAND.appUrl}
              className="font-medium text-[#111827] hover:text-[#1E40AF] hover:underline"
            >
              {SITE_BRAND.appDisplayUrl}
            </a>
          </p>
          <p>Built for coaching institutes, schools &amp; digital-board educators</p>
        </div>
      </div>
    </footer>
  );
}
