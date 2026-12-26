import { createContext, useContext, useEffect, type ReactNode } from "react";
import { toast } from "sonner";
import { Toaster } from "@libs/components/ui/sonner";
import { useMemberTheme } from "./MemberTheme";

type Notify = (
  title: string,
  description: string,
  options?: {
    id?: string;
    variant?: "success" | "info" | "warning" | "error";
    action?: { label: string; onClick: () => void };
    href?: string | null;
  },
) => void;

// Public forms and partner sign-in also use this helper for submission receipts.
const showToast: Notify = (title, description, { variant = "success", id, action } = {}) => {
  toast[variant](title, { id, description, action, duration: variant === "error" ? 8000 : 5000 });
};
const showError: Notify = (title, description, options) => {
  if (options?.variant === "error" || options?.variant === "warning") {
    showToast(title, description, { ...options, variant: "error" });
  }
};
const Feedback = createContext(showToast);
export function useNotify() {
  return useContext(Feedback);
}

export function MemberErrors({ children }: { children: ReactNode }) {
  useEffect(
    () => () => {
      toast.dismiss();
    },
    [],
  );
  return <Feedback.Provider value={showError}>{children}</Feedback.Provider>;
}

export function FeedbackToaster() {
  const { theme } = useMemberTheme();
  return <Toaster theme={theme} position="top-right" closeButton />;
}
