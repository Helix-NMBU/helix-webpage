import { Component, useEffect, useRef, type ReactNode } from "react";
import { Button } from "@libs/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@libs/components/ui/empty";
import { recoverMemberModule } from "./member-recovery";
import { reportMemberRender } from "./performance";

type Props = {
  children: ReactNode;
  path: string;
  translate?: (text: string) => string;
};
type State = { failed: false } | { failed: true; error: unknown };

function Recovery({ error, path, translate }: Omit<Props, "children"> & { error: unknown }) {
  const t = translate ?? ((text: string) => text);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!document.querySelector('[role="dialog"], [role="alertdialog"]')) title.current?.focus();
    const cancelReport = reportMemberRender(path, "failed");
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    // Skip discarded renders, including Strict Mode's first effect.
    queueMicrotask(() => {
      if (!controller.signal.aborted) void recoverMemberModule(error, controller.signal);
    });
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
      cancelReport();
    };
  }, [error, path]);

  return (
    <Empty className={translate ? "min-h-64" : "min-h-svh bg-background text-foreground"}>
      <EmptyHeader>
        <EmptyTitle><h1 ref={title} tabIndex={-1}>{t("Could not load this page")}</h1></EmptyTitle>
        <EmptyDescription>{t("Save any open work before reloading the page.")}</EmptyDescription>
      </EmptyHeader>
      <Button variant={translate ? "default" : "secondary"} onClick={() => window.location.reload()}>{t("Reload page")}</Button>
    </Empty>
  );
}

export class MemberPageBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(error: unknown): State {
    return { failed: true, error };
  }

  // Reset only after a failure. Keying the whole outlet would discard
  // working editors on ordinary navigation.
  componentDidUpdate(previous: Props, previousState: State) {
    if (previousState.failed && previous.path !== this.props.path) this.setState({ failed: false });
  }

  render() {
    return this.state.failed
      ? <Recovery error={this.state.error} path={this.props.path} translate={this.props.translate} />
      : this.props.children;
  }
}
