import type { ReactNode } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { IconCaretDownFilled, IconChevronDown } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";

export function useListGroups() {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const collapsed = (params.get("collapsed") ?? "").split(",").filter(Boolean);
  return {
    isOpen: (id: string) => !collapsed.includes(id),
    toggle(id: string) {
      const next = new URLSearchParams(params);
      const ids = collapsed.includes(id) ? collapsed.filter((value) => value !== id) : [...collapsed, id];
      if (ids.length) next.set("collapsed", ids.join(","));
      else next.delete("collapsed");
      navigate({ pathname: location.pathname, search: next.toString(), hash: location.hash }, { replace: true, state: location.state });
    },
  };
}

export function ListGroup({
  id,
  groups,
  count,
  variant = "default",
  children,
}: {
  id: string;
  groups: ReturnType<typeof useListGroups>;
  count: number | string;
  variant?: "default" | "bar";
  children: ReactNode;
}) {
  const open = groups.isOpen(id);
  const Indicator = variant === "bar" ? IconCaretDownFilled : IconChevronDown;
  return (
    <Button
      type="button"
      variant="ghost"
      aria-expanded={open}
      onClick={() => groups.toggle(id)}
      className={variant === "bar"
        ? "h-9 min-w-0 flex-1 justify-start gap-2.5 rounded-lg px-3 text-[13px] hover:bg-transparent aria-expanded:bg-transparent focus-visible:ring-inset dark:hover:bg-transparent"
        : "h-9 w-full justify-start gap-2 rounded-md bg-muted/50 px-3 text-[13px] focus-visible:ring-inset"}
    >
      <Indicator
        aria-hidden="true"
        className={`transition-transform ${variant === "bar" ? "size-3 text-muted-foreground/65" : "size-3.5 text-muted-foreground"} ${open ? "" : "-rotate-90"}`}
      />
      {children}
      <span className="text-xs font-normal tabular-nums text-muted-foreground">{count}</span>
    </Button>
  );
}
