import { createContext, useContext, useState, type ReactNode } from "react";

export type MemberViewport = {
  /** Show the phone layout. Phones keep it when they are turned sideways. */
  compact: boolean;
  /** Without it the address is blocked here, and its page must not mount or load data. */
  showPage: boolean;
};
export const MemberViewportContext = createContext<MemberViewport>({ compact: false, showPage: true });
export function useMemberViewport() { return useContext(MemberViewportContext); }

/** Never mounts in the phone layout. A window made narrow hides it instead, so unsaved input survives. */
export function WideOnly({ children, className }: { children: ReactNode; className?: string }) {
  const { compact } = useMemberViewport();
  const [opened, setOpened] = useState(!compact);
  if (!compact && !opened) setOpened(true);
  if (!opened) return null;
  return <div className={className} hidden={compact} style={compact ? { display: "none" } : undefined}>{children}</div>;
}
