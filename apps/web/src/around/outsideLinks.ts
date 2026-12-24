/**
 * Links from a place to other services: street-level photos, photos taken nearby, directions and a map.
 * The App makes the link and nothing else. No request is made until the person follows one, and each link
 * carries the place's recorded position, to five decimal places, and never the person's own position.
 */
import { isPoint, type Point } from "./geo.ts";
import type { WordKey } from "./words.ts";

export interface OutsideLink {
  id: "street" | "photos" | "transit" | "walk" | "osm";
  label: WordKey;
  href: string;
}

const GOOGLE_MAPS = "https://www.google.com/maps";
const COMMONS = "https://commons.wikimedia.org/w/index.php?title=Special:MediaSearch&type=image";
/** How far from the place a photo may have been taken to be listed. */
const PHOTO_RADIUS_M = 200;
const OSM = "https://www.openstreetmap.org/";

export function outsideLinks(point: Point): OutsideLink[] {
  if (!isPoint(point.lat, point.lon)) return [];
  // Five decimal places is about one metre: enough for a link, and no finer than the record.
  const latText = point.lat.toFixed(5);
  const lonText = point.lon.toFixed(5);
  const pair = `${latText},${lonText}`;
  const spot = encodeURIComponent(pair);
  return [
    { id: "street", label: "linkStreet", href: `${GOOGLE_MAPS}/@?api=1&map_action=pano&viewpoint=${spot}` },
    { id: "photos", label: "linkPhotos", href: `${COMMONS}&search=${encodeURIComponent(`nearcoord:${PHOTO_RADIUS_M}m,${pair}`)}` },
    { id: "transit", label: "linkTransit", href: `${GOOGLE_MAPS}/dir/?api=1&destination=${spot}&travelmode=transit` },
    { id: "walk", label: "linkWalk", href: `${GOOGLE_MAPS}/dir/?api=1&destination=${spot}&travelmode=walking` },
    { id: "osm", label: "linkOsm", href: `${OSM}?mlat=${latText}&mlon=${lonText}#map=19/${latText}/${lonText}` },
  ];
}
