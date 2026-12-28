import { AppView } from '../types/deck';

export interface RouteMeta {
  view: AppView;
  path: string;
  label: string;
  title: string;
  description: string;
}

export const SITE_BRAND = {
  appName: 'Board Deck',
  appSubtitle: 'PPT Maker',
  appUrl: 'https://pptmaker.developerbilaspur.in/',
  appDisplayUrl: 'pptmaker.developerbilaspur.in',
  creatorName: 'Ashish Mehar',
  creatorUrl: 'https://ashishmehar.in/',
  creatorDisplayUrl: 'ashishmehar.in',
  location: 'Bilaspur, Chhattisgarh, India',
  city: 'Bilaspur',
  region: 'Chhattisgarh',
  copyrightYear: 2026,
  tagline: 'PPT maker for teaching institutes & digital classrooms',
};

export const ROUTES: Record<AppView, RouteMeta> = {
  home: {
    view: 'home',
    path: '/',
    label: 'Home',
    title: 'Board Deck – PPT Maker by Ashish Mehar',
    description:
      'Board Deck (pptmaker.developerbilaspur.in) is a PPT maker for teaching institutes built by Ashish Mehar in Bilaspur. Turn notes, PDFs, and Word sheets into bilingual MCQ, PPTX, and 140×78 cm PDF slides.',
  },
  builder: {
    view: 'builder',
    path: '/builder',
    label: 'Builder',
    title: 'Builder — Board Deck PPT Maker by Ashish Mehar',
    description:
      'Upload handwritten notes, PDFs, or Word sheets and generate branded PPTX, PDF, and bilingual MCQ digital-board slides. Made by Ashish Mehar in Bilaspur.',
  },
  studio: {
    view: 'studio',
    path: '/slide-studio',
    label: 'Slide Studio',
    title: 'Slide Studio — Edit Slides | Board Deck PPT Maker by Ashish Mehar',
    description:
      'Review, edit, resize classroom text, reorder slides, and preview Hindi-English bilingual MCQs before exporting to PowerPoint or 140×78 cm PDF.',
  },
  brand: {
    view: 'brand',
    path: '/brand-kit',
    label: 'Brand Kit',
    title: 'Brand Kit — Institute Themes | Board Deck PPT Maker by Ashish Mehar',
    description:
      'Customize your coaching or teaching institute name, logo, colors, footer, and slide text scale for consistent classroom presentations.',
  },
  code: {
    view: 'code',
    path: '/code-export',
    label: 'Code Export',
    title: 'Code Export — LaTeX & Python | Board Deck PPT Maker by Ashish Mehar',
    description:
      'Export generated teaching-institute presentations as editable LaTeX Beamer (.tex) or Python python-pptx (.py) scripts with Poppins font styling.',
  },
  about: {
    view: 'about',
    path: '/about',
    label: 'About',
    title: 'About Board Deck PPT Maker & Ashish Mehar — Bilaspur',
    description:
      'Learn about Board Deck, a PPT maker for teaching institutes and coaching classes hosted at pptmaker.developerbilaspur.in and made by Ashish Mehar in Bilaspur.',
  },
  privacy: {
    view: 'privacy',
    path: '/privacy-policy',
    label: 'Privacy Policy',
    title: 'Privacy Policy — Board Deck PPT Maker by Ashish Mehar',
    description:
      'How Board Deck (pptmaker.developerbilaspur.in) handles uploaded study materials, local browser storage, and API processing for teachers and institutes.',
  },
  terms: {
    view: 'terms',
    path: '/terms-of-service',
    label: 'Terms of Service',
    title: 'Terms of Service — Board Deck PPT Maker by Ashish Mehar',
    description:
      'Terms and conditions for using Board Deck (pptmaker.developerbilaspur.in), a PPT maker for teaching institutes developed by Ashish Mehar in Bilaspur.',
  },
  disclaimer: {
    view: 'disclaimer',
    path: '/disclaimer',
    label: 'Disclaimer',
    title: 'Disclaimer & Copyright — Board Deck PPT Maker by Ashish Mehar',
    description:
      'Educational accuracy notice, third-party exam content disclaimer, and copyright details for Board Deck (pptmaker.developerbilaspur.in) by Ashish Mehar.',
  },
  contact: {
    view: 'contact',
    path: '/contact',
    label: 'Contact',
    title: 'Contact Ashish Mehar — Board Deck PPT Maker (Bilaspur)',
    description:
      'Connect with Ashish Mehar in Bilaspur, Chhattisgarh for Board Deck PPT Maker feedback, coaching institute setup, or custom digital-board slide tooling.',
  },
};

export const WORKSPACE_NAV_VIEWS: AppView[] = ['builder', 'studio', 'brand', 'code'];
export const LEGAL_NAV_VIEWS: AppView[] = ['about', 'privacy', 'terms', 'disclaimer', 'contact'];

export function pathToView(pathname: string): AppView {
  const clean = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  switch (clean) {
    case '/':
      return 'home';
    case '/builder':
      return 'builder';
    case '/slide-studio':
    case '/studio':
      return 'studio';
    case '/brand-kit':
    case '/brand':
      return 'brand';
    case '/code-export':
    case '/code':
      return 'code';
    case '/about':
      return 'about';
    case '/privacy':
    case '/privacy-policy':
      return 'privacy';
    case '/terms':
    case '/terms-of-service':
      return 'terms';
    case '/disclaimer':
    case '/copyright':
      return 'disclaimer';
    case '/contact':
      return 'contact';
    default:
      return 'home';
  }
}

export function applyDocumentMeta(view: AppView) {
  const meta = ROUTES[view];
  document.title = meta.title;

  const setMeta = (selector: string, attr: 'name' | 'property', key: string, content: string) => {
    let el = document.querySelector<HTMLMetaElement>(selector);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };

  setMeta('meta[name="description"]', 'name', 'description', meta.description);
  setMeta('meta[property="og:title"]', 'property', 'og:title', meta.title);
  setMeta('meta[property="og:description"]', 'property', 'og:description', meta.description);
  setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', meta.title);
  setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', meta.description);

  const baseOrigin = SITE_BRAND.appUrl.replace(/\/$/, '');
  const canonicalUrl = view === 'home' ? `${baseOrigin}/` : `${baseOrigin}${meta.path}`;

  setMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);

  let canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonicalLink) {
    canonicalLink = document.createElement('link');
    canonicalLink.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalLink);
  }
  canonicalLink.setAttribute('href', canonicalUrl);
}
