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
  feature?: string;
} & Record<PlatformLanguage, GuideArticle>;

const topics: readonly GuideTopic[] = [
  {
    id: "language",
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
export function guideCatalog(language: PlatformLanguage, grants: readonly string[], source = topics) {
  const articles = source
    .filter(topic => !topic.feature || grants.includes(topic.feature))
    .map(topic => {
      const { title, introduction, steps, result, help } = topic[language];
      const text = [title, introduction, ...steps, result, help].join("\n");
      return { id: topic.id, language, href: `/user-guide#${topic.id}`, ...topic[language], text };
    });
  return {
    find: (id: string) => articles.find(article => article.id === id),
    search(query: string) {
      const words = query.trim().toLocaleLowerCase(language).split(/\s+/);
      return articles.filter(article => {
        const text = article.text.toLocaleLowerCase(language);
        return words.every(word => text.includes(word));
      });
    },
  };
}
