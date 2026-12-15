"use client";

import { splitBusinessContacts } from "@/lib/business-contacts";

export function BusinessContactLinks({ value, type }: { value: string; type: "tel" | "mailto" }) {
  return (
    <span className="flex min-w-0 flex-col gap-1">
      {splitBusinessContacts(value).map((contact, index) => {
        const target = type === "tel"
          ? contact.replace(/[\s().-]/g, "")
          : encodeURIComponent(contact).replace("%40", "@");
        const valid = type === "tel" ? /^\+?\d+$/.test(target) : /^[^@\s]+@[^@\s]+$/.test(contact);
        if (!valid) return <span key={index} className="break-all">{contact}</span>;
        return (
          <a
            key={index}
            href={`${type}:${target}`}
            className="w-fit max-w-full break-all hover:text-foreground hover:underline"
            onClick={(event) => event.stopPropagation()}
          >
            {contact}
          </a>
        );
      })}
    </span>
  );
}
