import type { AppLanguage, WorkspaceView } from '../types/analytics';

export const UI_COPY: Record<
  AppLanguage,
  {
    brand: string;
    pipelineSection: string;
    labsSection: string;
    activeWorkbook: string;
    exportXlsx: string;
    importFile: string;
    commandPalette: string;
    views: Record<WorkspaceView, { label: string; short: string; subtitle: string }>;
  }
> = {
  en: {
    brand: 'SheetSense',
    pipelineSection: 'Guided Workflow',
    labsSection: 'Analytics Labs',
    activeWorkbook: 'Active Workbook',
    exportXlsx: 'Export .xlsx',
    importFile: 'Import File',
    commandPalette: 'Quick Jump (Ctrl+K)',
    views: {
      upload: { label: '1. Upload & Import', short: 'Upload', subtitle: 'Excel, CSV, clipboard' },
      profile: { label: '2. Data Profiling', short: 'Profile', subtitle: 'Health score & stats' },
      clean: { label: '3. Auto-Clean Engine', short: 'Clean', subtitle: 'Diff preview & recipes' },
      excel: { label: '4. Formula Studio', short: 'Formulas', subtitle: 'Grid, AI fx & pivot' },
      dashboard: { label: '5. Dashboard Builder', short: 'Dashboard', subtitle: 'Charts, Q&A & insights' },
      powerbi: { label: '6. Power BI & Export', short: 'Power BI', subtitle: 'DAX, M-script & .pbids' },
      sql: { label: 'SQL Query Lab', short: 'SQL', subtitle: 'Joins & window SQL' },
      numpy: { label: 'Python & NumPy', short: 'NumPy', subtitle: 'Stats & Monte Carlo' },
    },
  },
  hi: {
    brand: 'SheetSense',
    pipelineSection: 'मुख्य वर्कफ़्लो',
    labsSection: 'एनालिटिक्स लैब्स',
    activeWorkbook: 'सक्रिय वर्कबुक',
    exportXlsx: 'एक्सपोर्ट .xlsx',
    importFile: 'फ़ाइल इम्पोर्ट करें',
    commandPalette: 'क्विक सर्च (Ctrl+K)',
    views: {
      upload: { label: '1. अपलोड और इम्पोर्ट', short: 'अपलोड', subtitle: 'Excel, CSV, क्लिपबोर्ड' },
      profile: { label: '2. डेटा प्रोफ़ाइलिंग', short: 'प्रोफ़ाइल', subtitle: 'हेल्थ स्कोर और आँकड़े' },
      clean: { label: '3. ऑटो-क्लीन इंजन', short: 'क्लीन', subtitle: 'डिफ़ प्रिव्यू और रेसिपी' },
      excel: { label: '4. फ़ॉर्मूला स्टूडियो', short: 'फ़ॉर्मूला', subtitle: 'ग्रिड, AI fx और पिवट' },
      dashboard: { label: '5. डैशबोर्ड बिल्डर', short: 'डैशबोर्ड', subtitle: 'चार्ट, प्रश्नोत्तर और इनसाइट्स' },
      powerbi: { label: '6. Power BI एक्सपोर्ट', short: 'Power BI', subtitle: 'DAX, M-स्क्रिप्ट और .pbids' },
      sql: { label: 'SQL क्वेरी लैब', short: 'SQL', subtitle: 'जॉइन्स और विंडो क्वेरी' },
      numpy: { label: 'Python और NumPy', short: 'NumPy', subtitle: 'सांख्यिकी और पूर्वानुमान' },
    },
  },
};
