import type { ReactNode } from "react";

// The one copy renderer every page shares for approved prose (content/*.json
// section bodies, FAQ answers, plan bodies, the footer note). [label](href)
// becomes a link — external links open in a new tab — and **bold** becomes
// strong; everything else passes through as plain text.
export function renderCopy(
  text: string | null | undefined,
  keyBase = "copy",
): ReactNode {
  if (!text) return null;
  const parts = text.split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    const key = `${keyBase}-${i}`;
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      const href = link[2];
      const external = /^https?:\/\//.test(href);
      return (
        <a
          key={key}
          href={href}
          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        >
          {link[1]}
        </a>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={key}>{part.slice(2, -2)}</strong>;
    }
    return <span key={key}>{part}</span>;
  });
}
