import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { Input } from "@libs/components/ui/input";
import { useMemberFeatureAccess } from "./MemberFeatureAccess";
import { useMemberLanguage } from "./MemberLanguage";
import { guideCatalog } from "./user-guide";

export default function UserGuide() {
  const { t, language } = useMemberLanguage();
  const { member } = useMemberFeatureAccess();
  const { hash } = useLocation();
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const catalog = guideCatalog(language, member?.features ?? []);
  const article = catalog.find(hash.slice(1));
  const matches = catalog.search(query);

  useEffect(() => {
    // Hash navigation changes the page contents inside the same scrolling shell.
    heading.current?.focus();
  }, [hash]);

  return (
    <section className="mx-auto w-full max-w-3xl space-y-6 px-2 py-6 sm:px-6">
      {hash ? (
        <>
          <Button asChild variant="outline" size="sm">
            <Link to="/user-guide" onClick={() => setQuery("")}>{t("All topics")}</Link>
          </Button>
          <article className="max-w-prose space-y-5 text-sm leading-6">
            <h1 ref={heading} tabIndex={-1} className="text-2xl font-medium tracking-tight outline-none">
              {article?.title ?? t("This topic is unavailable.")}
            </h1>
            {article && (
              <>
                <p>{article.introduction}</p>
                <ol className="list-decimal space-y-2 pl-5 marker:text-muted-foreground">
                  {article.steps.map(step => <li key={step} className="pl-1">{step}</li>)}
                </ol>
                <p>{article.result}</p>
                <section className="space-y-1 border-t pt-4">
                  <h2 className="font-medium">{t("If you need help")}</h2>
                  <p className="text-muted-foreground">{article.help}</p>
                </section>
              </>
            )}
          </article>
        </>
      ) : (
        <>
          <h1 ref={heading} tabIndex={-1} className="text-2xl font-medium tracking-tight outline-none">{t("User Guide")}</h1>
          <div className="flex gap-2">
            <Input
              ref={search}
              type="search"
              aria-label={t("Search the guide")}
              placeholder={t("Search the guide")}
              value={query}
              onChange={event => setQuery(event.target.value)}
            />
            {query && (
              <Button variant="outline" onClick={() => { setQuery(""); search.current?.focus(); }}>
                {t("Clear search")}
              </Button>
            )}
          </div>
          <nav aria-label={t("All topics")}>
            {matches.length === 0 && <p role="status" className="text-sm text-muted-foreground">{t("No matching topics.")}</p>}
            <ul className="divide-y">
              {matches.map(topic => (
                <li key={topic.id}>
                  <Link to={topic.href} className="block space-y-1 rounded-md px-3 py-4 text-sm hover:bg-accent focus-visible:outline-ring">
                    <span className="block font-medium">{topic.title}</span>
                    <span className="block leading-5 text-muted-foreground">{topic.introduction}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </>
      )}
    </section>
  );
}
