import { NextResponse } from "next/server";
import { getBusinesses } from "@/lib/data";
import { businessForViewer } from "@/lib/business-visibility";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const businesses = await getBusinesses({
    category: searchParams.get("category") ?? undefined,
    region: searchParams.get("region") ?? undefined,
    q: searchParams.get("q") ?? undefined,
  });

  return NextResponse.json(businesses.map((business) => {
    const { id, name, nameEn, category, products, region, address, phone,
      website, parentCompany, ceoName, ceoTitle, contactName, contactTitle,
      contactPhone, contactEmail, mapsUrl, lat, lng, description } = businessForViewer(business);
    return { id, name, nameEn, category, products, region, address, phone,
      website, parentCompany, ceoName, ceoTitle, contactName, contactTitle,
      contactPhone, contactEmail, mapsUrl, lat, lng, description };
  }));
}

export async function POST() {
  return NextResponse.json(
    { error: "관리자 화면에서 등록해 주세요." },
    { status: 405 },
  );
}
