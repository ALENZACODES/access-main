import { describe, expect, it } from "vitest";
import { outsideLinks } from "./outsideLinks.ts";

describe("links from a place to other services", () => {
  const links = outsideLinks({ lat: 43.645652, lon: -79.37921 });
  const byId = Object.fromEntries(links.map((link) => [link.id, link.href]));

  it("makes the five links, each over https", () => {
    expect(links.map((link) => link.id)).toEqual(["street", "photos", "transit", "walk", "osm"]);
    for (const link of links) expect(new URL(link.href).protocol).toBe("https:");
  });

  it("carries the place's position to five decimal places, and nothing else", () => {
    expect(byId.street).toBe("https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=43.64565%2C-79.37921");
    expect(byId.photos).toBe("https://commons.wikimedia.org/w/index.php?title=Special:MediaSearch&type=image&search=nearcoord%3A200m%2C43.64565%2C-79.37921");
    expect(byId.transit).toBe("https://www.google.com/maps/dir/?api=1&destination=43.64565%2C-79.37921&travelmode=transit");
    expect(byId.walk).toBe("https://www.google.com/maps/dir/?api=1&destination=43.64565%2C-79.37921&travelmode=walking");
    expect(byId.osm).toBe("https://www.openstreetmap.org/?mlat=43.64565&mlon=-79.37921#map=19/43.64565/-79.37921");
  });

  it("never names a starting point, so the person's position is not in a link", () => {
    for (const link of links) {
      const url = new URL(link.href);
      expect([...url.searchParams.keys()].filter((key) => ["origin", "saddr", "from", "start"].includes(key))).toEqual([]);
    }
  });

  it("makes no link for a point that is not a real position", () => {
    expect(outsideLinks({ lat: Number.NaN, lon: -79 })).toEqual([]);
    expect(outsideLinks({ lat: 120, lon: -79 })).toEqual([]);
  });
});
