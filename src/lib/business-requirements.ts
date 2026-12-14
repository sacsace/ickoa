type ExistingFields = {
  mapsUrl: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  phone?: string | null;
};

// Keep requiring a map and a contact once supplied, including on new registrations.
export function businessRequirements(existing?: ExistingFields) {
  return {
    map: !existing || !!existing.mapsUrl?.trim(),
    contact: !existing || !!(existing.contactPhone?.trim() || existing.phone?.trim() || existing.contactEmail?.trim()),
  };
}
