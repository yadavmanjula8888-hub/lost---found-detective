import type { ItemStatus, LanguageCode } from '../../shared/types.ts';

export const LANGUAGE_OPTIONS: Array<{ code: LanguageCode; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'de', label: 'Deutsch' },
];

export const UI_COPY: Record<
  LanguageCode,
  {
    navHome: string;
    navSearch: string;
    navReportLost: string;
    navReportFound: string;
    navAbout: string;
    dashboard: string;
    reportLostBtn: string;
    reportFoundBtn: string;
    heroHeadline: string;
    heroSubtitle: string;
    searchPlaceholder: string;
  }
> = {
  en: {
    navHome: 'Home',
    navSearch: 'Search',
    navReportLost: 'Report Lost',
    navReportFound: 'Report Found',
    navAbout: 'About',
    dashboard: 'Dashboard',
    reportLostBtn: 'Report Lost Item',
    reportFoundBtn: 'Report Found Item',
    heroHeadline: 'Reuniting lost belongings across every transit hub and city.',
    heroSubtitle:
      'Report lost or found property in minutes. Multimodal AI compares photographs, descriptions, dates, and locations while human verification keeps every handover private and secure.',
    searchPlaceholder: 'Search by item name, brand, color, city, or station...',
  },
  es: {
    navHome: 'Inicio',
    navSearch: 'Buscar',
    navReportLost: 'Reportar Perdido',
    navReportFound: 'Reportar Hallazgo',
    navAbout: 'Acerca de',
    dashboard: 'Panel',
    reportLostBtn: 'Reportar Objeto Perdido',
    reportFoundBtn: 'Reportar Objeto Encontrado',
    heroHeadline: 'Reuniendo pertenencias perdidas en cada ciudad y estación.',
    heroSubtitle:
      'Reporta objetos perdidos o encontrados en minutos. La IA multimodal compara fotografías, descripciones, fechas y ubicaciones con verificación humana.',
    searchPlaceholder: 'Buscar por objeto, marca, color, ciudad o estación...',
  },
  fr: {
    navHome: 'Accueil',
    navSearch: 'Rechercher',
    navReportLost: 'Objet Perdu',
    navReportFound: 'Objet Trouvé',
    navAbout: 'À propos',
    dashboard: 'Tableau de bord',
    reportLostBtn: 'Déclarer un Objet Perdu',
    reportFoundBtn: 'Déclarer un Objet Trouvé',
    heroHeadline: 'Retrouver vos effets personnels dans chaque ville et gare.',
    heroSubtitle:
      'Déclarez un objet perdu ou trouvé en quelques minutes. L’IA multimodale compare photos, descriptions, dates et lieux avec vérification humaine.',
    searchPlaceholder: 'Rechercher par nom, marque, couleur, ville ou gare...',
  },
  hi: {
    navHome: 'होम',
    navSearch: 'खोजें',
    navReportLost: 'खोया सामान',
    navReportFound: 'मिला सामान',
    navAbout: 'परिचय',
    dashboard: 'डैशबोर्ड',
    reportLostBtn: 'खोया सामान रिपोर्ट करें',
    reportFoundBtn: 'मिला सामान रिपोर्ट करें',
    heroHeadline: 'हर शहर और यात्रा केंद्र पर खोए सामान को मालिकों तक पहुँचाएँ।',
    heroSubtitle:
      'मिनटों में खोई या मिली वस्तुओं की रिपोर्ट दर्ज करें। मल्टीमॉडल AI फोटो, विवरण, तारीख और स्थान का मिलान करता है और सुरक्षित सत्यापन सुनिश्चित करता है।',
    searchPlaceholder: 'वस्तु, ब्रांड, रंग, शहर या स्टेशन से खोजें...',
  },
  de: {
    navHome: 'Startseite',
    navSearch: 'Suchen',
    navReportLost: 'Verlust melden',
    navReportFound: 'Fund melden',
    navAbout: 'Über uns',
    dashboard: 'Dashboard',
    reportLostBtn: 'Verlorenen Gegenstand melden',
    reportFoundBtn: 'Gefundenen Gegenstand melden',
    heroHeadline: 'Verlorene Gegenstände weltweit sicher zu ihren Besitzern zurückbringen.',
    heroSubtitle:
      'Melden Sie verlorene oder gefundene Gegenstände in Minuten. Multimodale KI vergleicht Fotos, Beschreibungen, Daten und Orte mit menschlicher Prüfung.',
    searchPlaceholder: 'Nach Gegenstand, Marke, Farbe, Stadt oder Bahnhof suchen...',
  },
};

export function formatItemStatus(status: ItemStatus): string {
  switch (status) {
    case 'active':
      return 'Active';
    case 'possible_match_found':
      return 'Possible Match Found';
    case 'verification_pending':
      return 'Verification Pending';
    case 'under_admin_review':
      return 'Under Admin Review';
    case 'approved_for_handover':
      return 'Approved for Handover';
    case 'recovered':
      return 'Recovered';
    case 'closed':
      return 'Closed';
    case 'expired':
      return 'Expired';
    default:
      return status;
  }
}

export function statusColorClass(status: ItemStatus): string {
  switch (status) {
    case 'recovered':
    case 'approved_for_handover':
      return 'text-emerald-700';
    case 'possible_match_found':
      return 'text-indigo-700';
    case 'verification_pending':
    case 'under_admin_review':
      return 'text-amber-700';
    case 'expired':
    case 'closed':
      return 'text-slate-500';
    default:
      return 'text-blue-700';
  }
}
