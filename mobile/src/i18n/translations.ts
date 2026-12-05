/**
 * Mobile UI Localization Registry
 * Verified UI translations: English (en), Hindi (hi), Tamil (ta).
 * Telugu (te), Malayalam (ml), and Kannada (kn) fall back cleanly to English UI
 * strings while remaining fully supported as Primary Business Languages in the AI engine.
 */

import { AppLanguageCode, usePreferencesStore } from "../stores/preferences-store";

export interface AppLanguageOption {
  code: AppLanguageCode;
  name: string;
  nativeName: string;
  uiVerified: boolean;
}

export const APP_LANGUAGE_OPTIONS: AppLanguageOption[] = [
  { code: "en", name: "English", nativeName: "English", uiVerified: true },
  { code: "hi", name: "Hindi", nativeName: "हिन्दी", uiVerified: true },
  { code: "ta", name: "Tamil", nativeName: "தமிழ்", uiVerified: true },
  { code: "te", name: "Telugu", nativeName: "తెలుగు", uiVerified: false },
  { code: "ml", name: "Malayalam", nativeName: "മലയാളം", uiVerified: false },
  { code: "kn", name: "Kannada", nativeName: "ಕನ್ನಡ", uiVerified: false },
];

export const VERIFIED_UI_LANGUAGES: AppLanguageCode[] = ["en", "hi", "ta"];

const TRANSLATIONS: Record<"en" | "hi" | "ta", Record<string, string>> = {
  en: {
    "tabs.home": "Home",
    "tabs.inbox": "Inbox",
    "tabs.orders": "Orders",
    "tabs.products": "Products",
    "tabs.more": "More",
    "dashboard.overview": "Overview & Performance",
    "dashboard.quickActions": "Quick Actions",
    "dashboard.recentOrders": "Recent Orders",
    "dashboard.recentActivity": "Recent Activity & Alerts",
    "dashboard.openInbox": "Open Inbox",
    "dashboard.createOrder": "Create Order",
    "dashboard.addProduct": "Add Product",
    "dashboard.viewInventory": "View Inventory",
    "dashboard.viewAnalytics": "Analytics",
    "more.title": "Account & Tools",
    "more.business": "BUSINESS MANAGEMENT",
    "more.settings": "SETTINGS & PREFERENCES",
    "more.logout": "Log Out",
    "settings.title": "App Preferences",
    "settings.theme": "Appearance",
    "settings.language": "Language Settings",
    "settings.notifications": "Notification Preferences",
    "settings.workspace": "Workspace Settings",
    "settings.profile": "User Profile & Security",
    "settings.connected": "Connected Accounts",
    "notifications.title": "Notifications",
    "notifications.markAllRead": "Mark all read",
    "analytics.title": "Analytics",
  },
  hi: {
    "tabs.home": "होम",
    "tabs.inbox": "इनबॉक्स",
    "tabs.orders": "ऑर्डर",
    "tabs.products": "उत्पाद",
    "tabs.more": "अधिक",
    "dashboard.overview": "अवलोकन और प्रदर्शन",
    "dashboard.quickActions": "त्वरित कार्य",
    "dashboard.recentOrders": "हाल के ऑर्डर",
    "dashboard.recentActivity": "हाल की गतिविधि और अलर्ट",
    "dashboard.openInbox": "इनबॉक्स खोलें",
    "dashboard.createOrder": "ऑर्डर बनाएं",
    "dashboard.addProduct": "उत्पाद जोड़ें",
    "dashboard.viewInventory": "इन्वेंटरी देखें",
    "dashboard.viewAnalytics": "एनालिटिक्स",
    "more.title": "खाता और उपकरण",
    "more.business": "व्यवसाय प्रबंधन",
    "more.settings": "सेटिंग्स और प्राथमिकताएं",
    "more.logout": "लॉग आउट",
    "settings.title": "ऐप प्राथमिकताएं",
    "settings.theme": "थीम",
    "settings.language": "भाषा सेटिंग्स",
    "settings.notifications": "सूचना प्राथमिकताएं",
    "settings.workspace": "वर्कस्पेस सेटिंग्स",
    "settings.profile": "प्रोफ़ाइल और सुरक्षा",
    "settings.connected": "कनेक्टेड खाते",
    "notifications.title": "सूचनाएं",
    "notifications.markAllRead": "सभी को पढ़ा हुआ चिह्नित करें",
    "analytics.title": "एनालिटिक्स",
  },
  ta: {
    "tabs.home": "முகப்பு",
    "tabs.inbox": "இன்பாக்ஸ்",
    "tabs.orders": "ஆர்டர்கள்",
    "tabs.products": "பொருட்கள்",
    "tabs.more": "மேலும்",
    "dashboard.overview": "மேலோட்டம் & செயல்திறன்",
    "dashboard.quickActions": "விரைவு செயல்கள்",
    "dashboard.recentOrders": "சமீபத்திய ஆர்டர்கள்",
    "dashboard.recentActivity": "சமீபத்திய செயல்பாடு & எச்சரிக்கைகள்",
    "dashboard.openInbox": "இன்பாக்ஸ் திறக்க",
    "dashboard.createOrder": "ஆர்டர் உருவாக்க",
    "dashboard.addProduct": "பொருள் சேர்க்க",
    "dashboard.viewInventory": "சரக்கு பார்க்க",
    "dashboard.viewAnalytics": "பகுப்பாய்வு",
    "more.title": "கணக்கு & கருவிகள்",
    "more.business": "வணிக மேலாண்மை",
    "more.settings": "அமைப்புகள்",
    "more.logout": "வெளியேறு",
    "settings.title": "ஆப் விருப்பங்கள்",
    "settings.theme": "தோற்றம்",
    "settings.language": "மொழி அமைப்புகள்",
    "settings.notifications": "அறிவிப்பு விருப்பங்கள்",
    "settings.workspace": "பணியிட அமைப்புகள்",
    "settings.profile": "சுயவிவரம் & பாதுகாப்பு",
    "settings.connected": "இணைக்கப்பட்ட கணக்குகள்",
    "notifications.title": "அறிவிப்புகள்",
    "notifications.markAllRead": "அனைத்தையும் படித்ததாகக் குறி",
    "analytics.title": "பகுப்பாய்வு",
  },
};

export function translateKey(key: string, lang: AppLanguageCode = "en"): string {
  const dict =
    lang === "hi" || lang === "ta" ? TRANSLATIONS[lang] : TRANSLATIONS.en;
  return dict[key] || TRANSLATIONS.en[key] || key;
}

export function useT() {
  const appLanguage = usePreferencesStore((s) => s.appLanguage);
  return (key: string) => translateKey(key, appLanguage);
}
