import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@libs/components/ui/empty";
import { PortalContainerContext } from "@libs/components/ui/portal-container";
import { browserLanguage, platformText } from "./MemberLanguage";
import { MemberViewportContext } from "./MemberViewport";
import { opensOnPhone } from "./phone-routes";
import { usePhoneKeyboard } from "./usePhoneKeyboard";

export const MIN_MEMBER_VIEWPORT_WIDTH = 768;

export function isPhoneDevice(
  device: Pick<Navigator, "userAgent"> & { userAgentData?: { mobile?: boolean } } = navigator,
): boolean {
  return (
    device.userAgentData?.mobile === true ||
    /iPhone|iPod|Android.*Mobile|Windows Phone|IEMobile|Opera Mini/i.test(device.userAgent)
  );
}

/** Whether this device can open the address now. Nothing should load for it otherwise. */
export function canOpenMemberRoute(pathname: string) {
  return opensOnPhone(pathname) || (window.innerWidth >= MIN_MEMBER_VIEWPORT_WIDTH && !isPhoneDevice());
}

export function MemberViewportGate({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [phone] = useState(isPhoneDevice);
  const [narrow, setNarrow] = useState(() => window.innerWidth < MIN_MEMBER_VIEWPORT_WIDTH);
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const small = phone || narrow;
  const supported = opensOnPhone(pathname);
  const blocked = small && !supported;
  const compact = small && supported;
  // A page opened in a wide window stays mounted while the window is narrow, so unsaved input survives.
  const [widePath, setWidePath] = useState<string | null>(null);
  const keptPath = !small || widePath === pathname ? pathname : null;
  if (keptPath !== widePath) setWidePath(keptPath);
  const showPage = !blocked || keptPath !== null;
  // The signed-in workspace mounts with the first page that can open, and then stays.
  const [opened, setOpened] = useState(showPage);
  if (showPage && !opened) setOpened(true);
  const viewport = useMemo(() => ({ compact, showPage }), [compact, showPage]);
  usePhoneKeyboard(container, compact);
  useEffect(() => {
    const resize = () => setNarrow(window.innerWidth < MIN_MEMBER_VIEWPORT_WIDTH);
    window.addEventListener("resize", resize);
    resize();
    return () => window.removeEventListener("resize", resize);
  }, []);

  return (
    <div className="member-platform portal-root min-h-svh">
      <div
        ref={setContainer}
        data-member-viewport-content
        data-member-layout={compact ? "phone" : undefined}
        hidden={blocked}
        inert={blocked}
        className="contents"
        style={blocked ? { display: "none" } : undefined}
      >
        {container && opened && (
          <PortalContainerContext.Provider value={container}>
            <MemberViewportContext.Provider value={viewport}>
              {children}
            </MemberViewportContext.Provider>
          </PortalContainerContext.Provider>
        )}
      </div>
      {blocked && <DesktopMessage phone={phone} kept={showPage} />}
    </div>
  );
}

function DesktopMessage({ phone, kept }: { phone: boolean; kept: boolean }) {
  // The account, and with it the member's language choice, is unknown until a page opens.
  const [language] = useState(browserLanguage);
  const t = (text: string) => platformText(language, text);
  return (
    <main
      lang={language}
      className="grid min-h-svh place-items-center p-6"
      aria-labelledby="member-screen-title"
      style={{ pointerEvents: "auto" }}
    >
      <Empty className="max-w-lg border border-solid bg-card p-8">
        <EmptyHeader>
          <EmptyTitle>
            <h1 id="member-screen-title">
              {t(phone ? "Use a desktop computer" : "Increase your window size")}
            </h1>
          </EmptyTitle>
          <EmptyDescription>
            {t(phone
              ? "Open the member platform on a desktop or laptop to continue."
              : "Make this window wider to continue, or open the member platform on a desktop or laptop.")}
          </EmptyDescription>
        </EmptyHeader>
        <Button asChild variant="outline" className="h-11 px-4">
          {/* A full page load lets the browser warn about unsaved work in the page behind this message. */}
          {kept ? <a href="/tasks">{t("My tasks")}</a> : <Link to="/tasks">{t("My tasks")}</Link>}
        </Button>
      </Empty>
    </main>
  );
}
