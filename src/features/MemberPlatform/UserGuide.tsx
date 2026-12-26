import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { Input } from "@libs/components/ui/input";
import { useMemberFeatureAccess } from "./MemberFeatureAccess";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { localBudgetRole } from "../Finance/project-budget-local";
import { isLocalMemberMode, localMemberSignedIn } from "./local-mode";
import { useFinanceAccess } from "./FinanceAccess";
import { useRecruitmentAccess } from "./RecruitmentAccess";
import { guideAccess } from "./guide-access";
import { useMemberLanguage } from "./MemberLanguage";
import { guideCatalog } from "./user-guide";

export default function UserGuide() {
  const { t, language } = useMemberLanguage();
  const { member } = useMemberFeatureAccess();
  const { hash } = useLocation();
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const grants = guideAccess({
    member,
    budgetRole: import.meta.env.DEV && isLocalMemberMode() && localMemberSignedIn() ? localBudgetRole() : undefined,
    workspace: useWorkspace()?.data,
    finance: useFinanceAccess(),
    recruiter: useRecruitmentAccess().access === "allowed",
  });
  const catalog = guideCatalog(language, grants);
  const article = catalog.find(hash.slice(1));
  const matches = hash ? [] : catalog.search(query);
  const groups = [...new Set(matches.map(topic => topic.group))];

  useEffect(() => {
    // The guide can finish loading after the member has focused or dismissed the tour.
    if (document.activeElement?.closest("#get-started, [data-tour-entry]")) return;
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
                <ol className="list-decimal space-y-2 pl-5 marker:text-foreground/70 dark:marker:text-muted-foreground">
                  {article.steps.map(step => <li key={step} className="pl-1">{step}</li>)}
                </ol>
                <p>{article.result}</p>
                {article.links.length > 0 && (
                  <nav aria-label={t("Go to")} className="flex flex-wrap gap-2">
                    {article.links.map(link => (
                      <Button key={link.to} asChild variant="outline" size="sm">
                        <Link to={link.to}>{t(link.label)}</Link>
                      </Button>
                    ))}
                  </nav>
                )}
                <section className="space-y-1 border-t pt-4">
                  <h2 className="font-medium">{t("If you need help")}</h2>
                  <p className="text-foreground/70 dark:text-muted-foreground">{article.help}</p>
                </section>
              </>
            )}
          </article>
        </>
      ) : (
        <>
          <h1 ref={heading} tabIndex={-1} className="sr-only">{t("User Guide")}</h1>
          <div className="flex gap-2">
            <Input
              data-tour-target="guide"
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
          <nav className="space-y-8" aria-label={t("All topics")}>
            {matches.length === 0 && <p role="status" className="text-sm text-foreground/70 dark:text-muted-foreground">{t("No matching topics.")}</p>}
            {groups.map(group => (
              <section key={group} className="space-y-1">
                <h2 className="border-b pb-2 text-sm font-medium text-foreground/70 dark:text-muted-foreground">{t(group)}</h2>
                <ul className="-mx-2 grid gap-x-4 lg:grid-cols-2">
                  {matches.filter(topic => topic.group === group).map(topic => (
                    <li key={topic.id}>
                      <Link to={topic.href} className="block h-full space-y-1 rounded-md px-2 py-3 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring">
                        <span className="block font-medium">{topic.title}</span>
                        <span className="block leading-5 text-foreground/70 dark:text-muted-foreground">{topic.introduction}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </nav>
        </>
      )}
    </section>
  );
}
