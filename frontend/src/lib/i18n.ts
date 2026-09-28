export type Lang = "en" | "sw";

const dict = {
  en: {
    dashboard: "Dashboard",
    upload: "Upload letter",
    letters: "All letters",
    review: "Human review",
    inbox: "Inbox",
    analytics: "Analytics",
    audit: "Audit log",
    users: "Users",
    departments: "Departments",
    signOut: "Sign out",
    search: "Search registry…",
    lang: "Language",
  },
  sw: {
    dashboard: "Dashibodi",
    upload: "Pakia barua",
    letters: "Barua zote",
    review: "Ukaguzi wa binadamu",
    inbox: "Kikasha",
    analytics: "Takwimu",
    audit: "Kumbukumbu",
    users: "Watumiaji",
    departments: "Idara",
    signOut: "Toka",
    search: "Tafuta rejista…",
    lang: "Lugha",
  },
} as const;

export type DictKey = keyof typeof dict.en;

export function t(lang: Lang, key: DictKey) {
  return dict[lang][key];
}

export function loadLang(): Lang {
  if (typeof window === "undefined") return "en";
  return localStorage.getItem("intellipost.lang") === "sw" ? "sw" : "en";
}

export function saveLang(lang: Lang) {
  localStorage.setItem("intellipost.lang", lang);
}
