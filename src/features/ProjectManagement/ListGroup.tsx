import type { ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { IconChevronDown } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";

export function useListGroups() {
  const [params, setParams] = useSearchParams();
  const collapsed = (params.get("collapsed") ?? "").split(",").filter(Boolean);
  return {
    isOpen: (id: string) => !collapsed.includes(id),
    toggle(id: string) {
      const next = new URLSearchParams(params);
      const ids = collapsed.includes(id) ? collapsed.filter((value) => value !== id) : [...collapsed, id];
      if (ids.length) next.set("collapsed", ids.join(","));
      else next.delete("collapsed");
      setParams(next, { replace: true });
    },
  };
}

export function ListGroup({
  id,
  groups,
  count,
  children,
}: {
  id: string;
  groups: ReturnType<typeof useListGroups>;
  count: number | string;
  children: ReactNode;
}) {
  const open = groups.isOpen(id);
  return (
    <Button
      type="button"
      variant="ghost"
      aria-expanded={open}
      onClick={() => groups.toggle(id)}
      className="h-9 w-full justify-start gap-2 rounded-md bg-muted/50 px-3 text-[13px] focus-visible:ring-inset"
    >
      <IconChevronDown
        aria-hidden="true"
        className={`size-3.5 text-muted-foreground transition-transform ${open ? "" : "-rotate-90"}`}
      />
      {children}
      <span className="text-xs font-normal tabular-nums text-muted-foreground">{count}</span>
    </Button>
  );
}
