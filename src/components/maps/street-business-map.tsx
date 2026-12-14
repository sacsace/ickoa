"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { BusinessMapProps } from "./google-business-map";

const tiles = process.env.NEXT_PUBLIC_MAP_TILE_URL ?? "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

function pin(selected: boolean) {
  return L.divIcon({
    className: "business-pin",
    iconSize: [30, 38],
    iconAnchor: [15, 37],
    tooltipAnchor: [0, -33],
    html: `<svg viewBox="0 0 30 38" aria-hidden="true" style="filter:drop-shadow(0 2px 2px #0005)">
      <path d="M15 36S2 22 2 15a13 13 0 1 1 26 0c0 7-13 21-13 21Z" fill="${selected ? "#bb4026" : "#214972"}" stroke="white" stroke-width="2"/>
      <circle cx="15" cy="15" r="5" fill="white"/>
    </svg>`,
  });
}

export default function StreetBusinessMap({ businesses, selectedId, onSelect }: BusinessMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const markers = useRef(new Map<string, L.Marker>());

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const map = L.map(element, { scrollWheelZoom: false });
    L.tileLayer(tiles, {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    const pins = markers.current;
    const bounds = L.latLngBounds([]);
    for (const biz of businesses) {
      const point = L.latLng(biz.lat, biz.lng);
      bounds.extend(point);
      const label = document.createElement("span");
      label.textContent = biz.name;
      const marker = L.marker(point, { icon: pin(false), title: biz.name })
        .addTo(map)
        .bindTooltip(label, { direction: "top" })
        .on("click", () => onSelect(biz.id));
      marker.getElement()?.setAttribute("aria-label", biz.name);
      pins.set(biz.id, marker);
    }
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [42, 48], maxZoom: 15 });
    else map.setView([13.0827, 80.2707], 10);
    const resize = new ResizeObserver(() => map.invalidateSize());
    resize.observe(element);
    return () => {
      resize.disconnect();
      pins.clear();
      map.remove();
    };
  }, [businesses, onSelect]);

  useEffect(() => {
    for (const [id, marker] of markers.current) {
      const selected = id === selectedId;
      marker.setIcon(pin(selected)).setZIndexOffset(selected ? 1000 : 0);
      if (selected) marker.openTooltip();
      else marker.closeTooltip();
    }
  }, [selectedId, businesses]);

  return <div ref={container} className="h-full w-full" role="region" aria-label="한인 기업 지도" />;
}
