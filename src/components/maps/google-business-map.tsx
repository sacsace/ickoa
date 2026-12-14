"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import {
  APIProvider, APILoadingStatus, Map, AdvancedMarker, useApiLoadingStatus, useMap,
} from "@vis.gl/react-google-maps";

export type BusinessMapProps = {
  businesses: { id: string; name: string; lat: number; lng: number }[];
  onSelect: (id: string) => void;
  selectedId?: string;
};

const API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
const StreetMap = dynamic(() => import("./street-business-map"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm">지도를 불러오는 중입니다.</div>,
});

function FitBusinesses({ businesses }: Pick<BusinessMapProps, "businesses">) {
  const map = useMap();
  useEffect(() => {
    if (!map || !businesses.length) return;
    if (businesses.length === 1) {
      map.setCenter(businesses[0]);
      map.setZoom(15);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    businesses.forEach((business) => bounds.extend(business));
    map.fitBounds(bounds, 48);
  }, [map, businesses]);
  return null;
}

function GoogleMap(props: BusinessMapProps) {
  const status = useApiLoadingStatus();
  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return <StreetMap {...props} />;
  }
  return (
    <Map defaultCenter={{ lat: 13.0827, lng: 80.2707 }} defaultZoom={10}
      mapId="ickoa-business-map" style={{ height: "100%" }}>
      <FitBusinesses businesses={props.businesses} />
      {props.businesses.map((biz) => (
        <AdvancedMarker key={biz.id} title={biz.name} position={{ lat: biz.lat, lng: biz.lng }}
          onClick={() => props.onSelect(biz.id)} />
      ))}
    </Map>
  );
}

export function GoogleBusinessMap(props: BusinessMapProps) {
  return (
    <div className="relative isolate h-[clamp(360px,60vh,576px)] w-full">
      {API_KEY ? (
        <APIProvider apiKey={API_KEY}><GoogleMap {...props} /></APIProvider>
      ) : <StreetMap {...props} />}
    </div>
  );
}
