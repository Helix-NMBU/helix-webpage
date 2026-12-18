import { useLayoutEffect, useRef, useState } from "react";
import { IconArrowDown, IconCopy } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { useMemberLanguage } from "./MemberLanguage";
import { useNotify } from "./MemberNotifications";
import { chatReply, type Chat } from "./member-chat";

export function ChatThread({ chat }: { chat: Chat }) {
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const scroll = useRef<HTMLDivElement>(null);
  const [showLatest, setShowLatest] = useState(false);

  function jumpToLatest() {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
    setShowLatest(false);
  }

  useLayoutEffect(jumpToLatest, [chat.id, chat.turns.length]);

  useLayoutEffect(() => {
    const viewport = scroll.current;
    if (!viewport || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (!showLatest) viewport.scrollTop = viewport.scrollHeight;
      else if (viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop < 60) setShowLatest(false);
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [showLatest]);

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      notify("Message copied", "", { href: null });
    } catch {
      notify("Could not copy message", "Select the text and copy it manually.", { variant: "error", href: null });
    }
  }

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scroll}
        className="h-full overflow-y-auto overscroll-contain"
        onScroll={({ currentTarget: el }) => setShowLatest(el.scrollHeight - el.clientHeight - el.scrollTop > 60)}
      >
        <div
          role="log"
          aria-label={t("Messages")}
          aria-live="polite"
          className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-2 py-4 text-base leading-7"
        >
          {chat.turns.flatMap(({ question, reply }, index) => {
            const answer = t(reply ?? chatReply(question));
            return [
              <p
                key={`question-${index}`}
                aria-label={t("You")}
                className="max-w-[78%] self-end rounded-[1.35rem] bg-muted px-4 py-2 leading-6 whitespace-pre-wrap wrap-anywhere"
              >
                {question}
              </p>,
              <div key={`answer-${index}`} className="group/reply space-y-1.5">
                <p className="whitespace-pre-wrap wrap-anywhere">{answer}</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className={`-ml-1 size-7 rounded-lg text-muted-foreground hover:text-foreground ${index < chat.turns.length - 1 ? "opacity-0 group-hover/reply:opacity-100 focus-visible:opacity-100" : ""}`}
                  aria-label={t("Copy message")}
                  title={t("Copy message")}
                  onClick={() => void copy(answer)}
                >
                  <IconCopy className="size-4" stroke={1.5} aria-hidden="true" />
                </Button>
              </div>,
            ];
          })}
        </div>
      </div>
      {showLatest && (
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          className="absolute bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-card shadow-sm dark:bg-card"
          aria-label={t("Jump to latest message")}
          title={t("Jump to latest message")}
          onClick={jumpToLatest}
        >
          <IconArrowDown aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
