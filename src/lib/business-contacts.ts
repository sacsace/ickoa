export function splitBusinessContacts(value?: string | null) {
  return (value ?? "").split(/[,，]/).map((part) => part.trim()).filter(Boolean);
}

export function normalizeBusinessContacts(value?: string | null) {
  return splitBusinessContacts(value).join(", ") || null;
}
