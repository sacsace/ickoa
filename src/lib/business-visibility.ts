import type { Business } from "@prisma/client";

type DirectoryFields = Pick<Business, "ownerId" | "address" | "website" | "phone" | "contactPhone"
  | "hideAddress" | "hideWebsite" | "hideContactPhone">;

export function visibleDirectoryFields<T extends DirectoryFields>(business: T, userId?: string | null) {
  if (userId && business.ownerId === userId) return business;
  return {
    ...business,
    ownerId: null,
    address: business.hideAddress ? "" : business.address,
    website: business.hideWebsite ? null : business.website,
    phone: business.hideContactPhone ? null : business.phone,
    contactPhone: business.hideContactPhone ? null : business.contactPhone,
  };
}

export function businessForViewer(business: Business, userId?: string | null) {
  if (userId && business.ownerId === userId) return business;

  return {
    ...visibleDirectoryFields(business, userId),
    parentCompany: business.hideParentCompany ? null : business.parentCompany,
    ceoName: business.hideCeo ? null : business.ceoName,
    ceoTitle: business.hideCeo ? null : business.ceoTitle,
    contactName: business.hideContactPerson ? null : business.contactName,
    contactTitle: business.hideContactPerson ? null : business.contactTitle,
    contactEmail: business.hideContactEmail ? null : business.contactEmail,
    mapsUrl: business.hideMapsUrl ? null : business.mapsUrl,
    lat: business.hideMapsUrl ? null : business.lat,
    lng: business.hideMapsUrl ? null : business.lng,
  };
}
