import { Fragment, type ReactNode } from "react";

function link(href: string, children: ReactNode, key?: number) {
  return (
    <a key={key} href={href} target="_blank" rel="noreferrer" className="underline underline-offset-4">
      {children}
    </a>
  );
}
export function linkify(text: string): ReactNode[] {
  return text
    .split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]])/)
    .map((part, index) => (index % 2 ? link(part, part, index) : part));
}
function render(node: Node, linked = false): ReactNode {
  if (node.nodeType === 3) return linked ? node.textContent : linkify(node.textContent ?? "");
  if (node.nodeType !== 1) return null;
  const element = node as Element;
  const href = element.getAttribute("href") ?? "";
  const anchor = element.tagName === "A" && /^(https?:|mailto:)/i.test(href);
  const children = [...element.childNodes].map((child, index) => (
    <Fragment key={index}>{render(child, linked || anchor)}</Fragment>
  ));
  switch (element.tagName) {
    case "SCRIPT":
    case "STYLE":
      return null;
    case "BR":
      return <br />;
    case "A":
      return anchor ? link(href, children) : children;
    case "B":
    case "STRONG":
      return <strong className="font-medium">{children}</strong>;
    case "I":
    case "EM":
      return <em>{children}</em>;
    case "UL":
      return <ul className="list-disc pl-5">{children}</ul>;
    case "OL":
      return <ol className="list-decimal pl-5">{children}</ol>;
    case "LI":
      return <li>{children}</li>;
    case "P":
    case "DIV":
      return <div>{children}</div>;
    default:
      return children;
  }
}

/** Google stores descriptions as HTML. Only the elements above are rebuilt; markup is never injected. */
export function CalendarDescription({ value }: { value: string }) {
  const body = new DOMParser().parseFromString(value, "text/html").body;
  return (
    <div className="space-y-2 leading-relaxed whitespace-pre-line wrap-anywhere">
      {[...body.childNodes].map((node, index) => (
        <Fragment key={index}>{render(node)}</Fragment>
      ))}
    </div>
  );
}
