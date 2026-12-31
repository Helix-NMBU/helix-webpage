import { createContext, useContext, useLayoutEffect } from "react";

/** A record that a page opened inside itself, for the breadcrumb at the top. The texts are ready to show. */
export interface PageRecord { name: string; parent: string; /** Where the parent leads. */ href: string }

export const MemberPageRecordContext = createContext<(record: PageRecord | null) => void>(() => {});

/** Shows the record in the breadcrumb while the caller is mounted. */
export function usePageRecord({ name, parent, href }: PageRecord) {
  const show = useContext(MemberPageRecordContext);
  useLayoutEffect(() => {
    show({ name, parent, href });
    return () => show(null);
  }, [show, name, parent, href]);
}
