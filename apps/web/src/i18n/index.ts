import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

const resources = {
  en: {
    translation: {
      brand: 'SudsFlow',
      tagline: "Your car's ready. Without the phone call.",
      nav: {
        home: 'Home',
        about: 'About',
        design: 'Design System',
        login: 'Studio Login',
        dashboard: 'Dashboard',
        employees: 'Employees',
        settings: 'Settings',
        audit: 'Audit Logs',
      },
      empty: {
        noCars: 'No cars in the bay yet. Perfect time for a coffee.',
        noEmployees: 'No team members added yet.',
      },
    },
  },
  ml: {
    translation: {
      brand: 'SudsFlow',
      tagline: 'നിങ്ങളുടെ കാർ തയ്യാറാണ്. ഫോൺ കോൾ ഇല്ലാതെ തന്നെ.',
      nav: {
        home: 'ഹോം',
        about: 'ഞങ്ങളെക്കുറിച്ച്',
      },
    },
  },
};

i18n.use(initReactI18next).init({
  resources,
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export default i18n;
