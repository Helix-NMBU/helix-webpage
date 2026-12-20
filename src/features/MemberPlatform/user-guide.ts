import { articles } from "./guide-articles";
import type { GuideAccess } from "./guide-access";
import type { PlatformLanguage } from "./MemberLanguage";

export type GuideArticle = {
  title: string;
  introduction: string;
  steps: readonly string[];
  result: string;
  help: string;
};

export type GuideTopic = {
  id: string;
  group: "Navigation" | "Work" | "People" | "Finances" | "Partnerships and recruitment" | "Account and help";
  feature?: keyof GuideAccess;
  links?: readonly { label: string; to: string }[];
} & Record<PlatformLanguage, GuideArticle>;

const topics: readonly GuideTopic[] = [
  ...articles,
  {
    id: "language",
    group: "Account and help",
    en: {
      title: "Change the workspace language",
      introduction: "All members can choose English or Norwegian Bokmål for this browser.",
      steps: [
        "Open the account menu at the bottom of the sidebar by selecting your name or avatar.",
        "Select Settings.",
        "Under CV interface language, choose English or Norsk bokmål.",
      ],
      result: "The interface changes immediately. The language of your CV document stays the same.",
      help: "If your choice disappears, check that you are using the same account and browser and that the browser allows site storage.",
    },
    nb: {
      title: "Bytt språk i arbeidsområdet",
      introduction: "Alle medlemmer kan velge engelsk eller norsk bokmål i denne nettleseren.",
      steps: [
        "Velg navnet eller profilbildet ditt nederst i sidepanelet for å åpne kontomenyen.",
        "Velg Innstillinger.",
        "Velg English eller Norsk bokmål under Språk i CV-skjemaet.",
      ],
      result: "Språket i grensesnittet endres med en gang. Språket i selve CV-en forblir det samme.",
      help: "Hvis språkvalget forsvinner, sjekk at du bruker samme konto og nettleser, og at nettleseren tillater lagring av nettstedsdata.",
    },
  },
];

/** Resolve visibility before searching or selecting a topic. Callers must supply current grants. */
export function guideCatalog(language: PlatformLanguage, grants: Partial<GuideAccess>) {
  const visible = topics
    .filter(topic => !topic.feature || grants[topic.feature] === true)
    .map(topic => {
      const { title, introduction, steps, result, help } = topic[language];
      const text = [title, introduction, ...steps, result, help].join("\n");
      return { id: topic.id, group: topic.group, language, links: topic.links ?? [], href: `/user-guide#${topic.id}`, ...topic[language], text };
    });
  return {
    find: (id: string) => visible.find(article => article.id === id),
    search(query: string) {
      const words = query.trim().toLocaleLowerCase(language).split(/\s+/);
      return visible.filter(article => {
        const text = article.text.toLocaleLowerCase(language);
        return words.every(word => text.includes(word));
      });
    },
  };
}
