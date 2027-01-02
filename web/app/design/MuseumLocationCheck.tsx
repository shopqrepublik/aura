"use client";

import { useState } from "react";
import museumPlaces from "@/lib/data/museum-places.json";
import { locateMuseum, type MuseumPlace, type Position } from "@/lib/museum-location";

// Tries the museum detection on any position, without travelling there and
// without the API. Nothing is stored or sent.
const PLACES: Record<string, MuseumPlace & { name: string }> = museumPlaces.places;
const MUSEUMS = Object.entries(PLACES).map(([id, { name }]) => ({ id, name, lat: null, lng: null, geofence_radius_m: 150 }));
const POINTS: { name: string; lat: number; lng: number }[] = [
  { name: "Between Orsay and the Légion d'honneur museum", lat: 48.86035, lng: 2.32515 },
  { name: "Louvre, near the Arts décoratifs wing", lat: 48.8627, lng: 2.334 },
  { name: "Petit Trianon, Versailles", lat: 48.81555, lng: 2.1096 },
  { name: "Place de la Concorde (no museum)", lat: 48.86563, lng: 2.32124 },
  ...Object.values(PLACES).map(({ name, lat, lng }) => ({ name, lat, lng })),
];

export default function MuseumLocationCheck() {
  const [position, setPosition] = useState<Omit<Position, "accuracy">>(POINTS[0]);
  const [accuracy, setAccuracy] = useState(15);
  const [note, setNote] = useState("");
  const { museum, nearby } = locateMuseum({ ...position, accuracy }, MUSEUMS, PLACES);
  const field = "mt-1 block w-full rounded-lg border border-black/15 bg-white px-3 py-2 text-[15px] text-[#181714]";
  return (
    <div className="mx-auto max-w-[520px] rounded-2xl bg-[#F7F3EC] p-5 text-left text-[14px] text-[#4F4C46]" data-museum-check>
      <label className="block">Position
        <select className={field} onChange={(event) => { setNote(""); setPosition(POINTS[Number(event.target.value)]); }}>
          {POINTS.map((point, index) => <option key={index} value={index}>{point.name}</option>)}
        </select>
      </label>
      <label className="mt-3 block">GPS accuracy
        <select className={field} value={accuracy} onChange={(event) => setAccuracy(Number(event.target.value))}>
          {[...new Set([5, 15, 30, 65, 100, 200, 1000, accuracy])].sort((a, b) => a - b).map((value) => <option key={value} value={value}>±{value} m</option>)}
        </select>
      </label>
      <button
        type="button"
        className="mt-3 rounded-full bg-[#181714] px-4 py-2 font-medium text-white"
        onClick={() => navigator.geolocation?.getCurrentPosition(
          ({ coords }) => { setPosition({ lat: coords.latitude, lng: coords.longitude }); setAccuracy(Math.round(coords.accuracy)); setNote("Using your position; it stays in this browser."); },
          () => setNote("Your position is not available."),
          { enableHighAccuracy: true, timeout: 15_000 },
        )}
      >
        Use my position
      </button>
      {note && <p className="mt-2">{note}</p>}
      <p className="mt-4 text-[18px] font-medium text-[#181714]" role="status">
        {museum ? `Detected: ${museum.name}` : nearby.length ? `Asks: ${nearby.map(({ name }) => name).join(" / ")}` : "No museum: the whole list is offered"}
      </p>
      <p className="mt-3 text-[12px]">{museumPlaces.attribution}</p>
    </div>
  );
}
