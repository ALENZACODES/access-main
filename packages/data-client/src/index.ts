import Dexie, { type Table } from "dexie";
import type { FieldValue, PackManifest, PackPart, PackRecord, PackSource, PackSourceEntry, PlaceLookupHint, RegionIntegrityPart, RegionIntegritySnapshot, RegionStatus, SearchHit, Tranche, WithheldPart } from "./types.ts";
import { checkPackRecord, checkSearchHit } from "./failsafe.ts";
import { phaseFromCounts, type LoadFault, type LoadPhase, type LoadState } from "./loadState.ts";
export { checkPackRecord, checkSearchHit, ONTARIO_ENVELOPE, type DeviceCheck, type DeviceFaultCode } from "./failsafe.ts";
export { allowsEmptyCopy, phaseFromCounts, type LoadFault, type LoadPhase, type LoadState } from "./loadState.ts";
export type { FieldValue, IntegritySource, PackManifest, PackPart, PackRecord, PackSource, PackSourceEntry, PlaceLookupHint, RegionIntegrityPart, RegionIntegritySnapshot, RegionStatus, SearchHit, Tranche, WithheldPart } from "./types.ts";

/** `dropped` counts lines or entries that failed the device check and are never shown. */
interface CachedPart { sha256: string; records: PackRecord[]; search: SearchHit[]; bytes?: Uint8Array; dropped?: number; }
/** `parts` remembers which path each stored hash was downloaded for, so a verified older copy can stand in until a newer one verifies. */
interface RegionEntry { id: string; hashes: string[]; parts?: Array<{ path: string; sha256: string }>; }
interface MetaEntry { id: string; manifest: PackManifest; }
interface OpenedEntry { id: string; record: PackRecord; }
class PackDatabase extends Dexie {
  parts!: Table<CachedPart, string>;
  regions!: Table<RegionEntry, string>;
  metadata!: Table<MetaEntry, string>;
  opened!: Table<OpenedEntry, string>;
  constructor() {
    super("access-pack-v1");
    this.version(1).stores({ parts: "sha256", regions: "id", metadata: "id" });
    this.version(2).stores({ parts: "sha256", regions: "id", metadata: "id", opened: "id" });
  }
}

export class PackClientError extends Error {
  constructor(public readonly code: "network" | "bytes" | "sha256" | "content" | "quota" | "missing", public readonly part: string, public readonly required?: number, public readonly available?: number) {
    super(`${code}: ${part}${required === undefined ? "" : ` (${required} bytes needed, ${available} bytes available)`}`);
    this.name = "PackClientError";
  }
}
/** The server answered and refused this part. Distinct from a fetch that never got a response. */
class RefusedDownload extends PackClientError {
  constructor(part: string, readonly status = 0) {
    super("network", part);
    this.name = "RefusedDownload";
  }
}
export function fieldValue(record: PackRecord, name: string): FieldValue | undefined { return record.fields[name]; }
const radians = Math.PI / 180;
function distance(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = (b.lat - a.lat) * radians;
  const dLon = (b.lon - a.lon) * radians;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * Math.sin(dLon / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(x)));
}
function norm(value: string): string { return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim(); }
function rank(name: string, text: string): number { return name.startsWith(text) ? 0 : name.split(" ").some((word) => word.startsWith(text)) ? 1 : name.includes(text) ? 2 : 3; }
function overlap(a: number[], b: number[]): boolean {
  const [a0, a1, a2, a3] = a;
  const [b0, b1, b2, b3] = b;
  if (a0 === undefined || a1 === undefined || a2 === undefined || a3 === undefined || b0 === undefined || b1 === undefined || b2 === undefined || b3 === undefined) return false;
  return a0 <= b2 && a2 >= b0 && a1 <= b3 && a3 >= b1;
}
function bounds(area: { bbox: [number, number, number, number] } | { lat: number; lon: number; radiusM: number }): number[] {
  if ("bbox" in area) return area.bbox;
  const latitude = area.radiusM / 111320;
  const longitude = area.radiusM / Math.max(1, 111320 * Math.cos(area.lat * radians));
  return [area.lon - longitude, area.lat - latitude, area.lon + longitude, area.lat + latitude];
}
function partsIn(manifest: PackManifest, cells: string[]): PackPart[] {
  const result = new Map<string, PackPart>();
  for (const cell of cells) {
    const search = manifest.search[cell];
    if (search) result.set(search.sha256, search);
    for (const tranche of Object.values(manifest.tranches)) for (const part of tranche?.cells[cell]?.parts ?? []) {
      if (manifest.sources.some((source) => source.sourceId === part.sourceId && source.inWebPack)) result.set(part.sha256, part);
    }
  }
  return [...result.values()];
}
/** Keep earlier fallbacks for paths outside this cell when saving new ownership. */
function includeParts(id: string, previous: RegionEntry | undefined, parts: PackPart[]): RegionEntry {
  const fresh = new Set(parts.map((part) => part.path));
  return {
    id,
    hashes: [...new Set([...(previous?.hashes ?? []), ...parts.map((part) => part.sha256)])],
    parts: [
      ...(previous?.parts ?? []).filter((item) => !fresh.has(item.path)),
      ...parts.map((part) => ({ path: part.path, sha256: part.sha256 })),
    ],
  };
}

function validateRecord(value: unknown): value is PackRecord {
  return checkPackRecord(value).ok;
}
function validateHit(value: unknown): value is SearchHit {
  return checkSearchHit(value);
}
function inPackSources(manifest: PackManifest): Set<string> {
  return new Set(manifest.sources.filter((source) => source.inWebPack).map((source) => source.sourceId));
}
/**
 * Decompresses one part. A line that is not JSON, or a record or search entry
 * that fails the device check, is dropped and counted; the rest of the part is
 * kept. Only a part that does not decompress, or a search index that is not a
 * JSON array, fails as a whole.
 */
async function inflatedLength(bytes: Uint8Array): Promise<number | null> {
  try {
    const reader = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
    let length = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return length;
      length += value.byteLength;
    }
  } catch {
    return null;
  }
}
/**
 * Splits a file of concatenated gzip members. Browsers' DecompressionStream reads only the first member, but the
 * pack builder writes some parts as several members. A boundary is a gzip signature where the bytes before it
 * decompress to exactly the size the member's trailer records.
 */
export async function gzipMembers(bytes: Uint8Array): Promise<Uint8Array[]> {
  const members: Uint8Array[] = [];
  let start = 0;
  for (let at = start + 18; at + 3 <= bytes.length; at++) {
    if (bytes[at] !== 0x1f || bytes[at + 1] !== 0x8b || bytes[at + 2] !== 0x08) continue;
    const trailer = new DataView(bytes.buffer, bytes.byteOffset + at - 4, 4).getUint32(0, true);
    const length = await inflatedLength(bytes.subarray(start, at));
    if (length === null || length % 2 ** 32 !== trailer) continue;
    members.push(bytes.subarray(start, at));
    start = at;
    at = start + 17;
  }
  members.push(bytes.subarray(start));
  return members;
}
async function* gunzipText(bytes: Uint8Array): AsyncIterable<string> {
  for (const member of await gzipMembers(bytes)) {
    const reader = new Blob([new Uint8Array(member)]).stream().pipeThrough(new DecompressionStream("gzip")).pipeThrough(new TextDecoderStream()).getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      yield value;
    }
  }
}
async function parseGzip(bytes: Uint8Array, isSearch: boolean, part: string, sources?: ReadonlySet<string>): Promise<CachedPart> {
  if (typeof DecompressionStream === "undefined") throw new PackClientError("content", part);
  const chunks = gunzipText(bytes)[Symbol.asyncIterator]();
  const reader = { read: async () => { const next = await chunks.next(); return next.done ? { done: true as const, value: undefined } : { done: false as const, value: next.value }; } };
  const records: PackRecord[] = [];
  const search: SearchHit[] = [];
  let dropped = 0;
  let pending = "";
  const consume = (line: string) => {
    if (!line.trim()) return;
    let item: unknown;
    try { item = JSON.parse(line); } catch { dropped++; return; }
    if (checkPackRecord(item, sources).ok) records.push(item as PackRecord);
    else dropped++;
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      pending += value;
      if (!isSearch) {
        let newline = pending.indexOf("\n");
        while (newline >= 0) { consume(pending.slice(0, newline)); pending = pending.slice(newline + 1); newline = pending.indexOf("\n"); }
      }
    }
    if (isSearch) {
      const parsed: unknown = JSON.parse(pending);
      if (!Array.isArray(parsed)) throw new PackClientError("content", part);
      for (const hit of parsed) { if (validateHit(hit)) search.push(hit); else dropped++; }
    } else consume(pending);
  } catch (error) { if (error instanceof PackClientError) throw error; throw new PackClientError("content", part); }
  return { sha256: "", records, search, dropped };
}
/** Items in a part, kept or dropped, to compare with the manifest count. */
function itemCount(parsed: CachedPart, isSearch: boolean): number {
  return (isSearch ? parsed.search.length : parsed.records.length) + (parsed.dropped ?? 0);
}
async function digest(bytes: Uint8Array): Promise<string> {
  const buffer = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
/** The region searched when nothing is stored on the device and no region is named. */
export const DEFAULT_REGION = "toronto";

/**
 * `fetchOnDemand`: when a part is not stored on the device, fetch and check it for this session only (search,
 * get and nearby), so a person can use the pack online without downloading a region. Off by default: the
 * client then reads only what is stored.
 */
export function createPackSource(opts: { baseUrl: string; fetch?: typeof fetch; db?: "indexeddb" | "memory"; fetchOnDemand?: boolean }): PackSource {
  const fetcher = opts.fetch ?? fetch;
  const url = opts.baseUrl.endsWith("/") ? opts.baseUrl : `${opts.baseUrl}/`;
  const db = opts.db === "memory" ? null : new PackDatabase();
  const memoryParts = new Map<string, CachedPart>();
  const memoryRegions = new Map<string, RegionEntry>();
  const memoryOpened = new Map<string, PackRecord>();
  const fetchFaults = new Map<string, LoadFault>();
  let manifestPromise: Promise<PackManifest> | undefined;
  let lastManifest: PackManifest | undefined;
  const readPart = async (hash: string) => db ? db.parts.get(hash) : memoryParts.get(hash);
  const readRegion = async (id: string) => db ? db.regions.get(id) : memoryRegions.get(id);
  // Parts fetched on demand for this session only: checked like a download, never written to the device.
  const sessionParts = new Map<string, CachedPart>();
  const inFlight = new Map<string, Promise<CachedPart | undefined>>();
  const refusedDownloads = new Set<string>();
  // Records of a part that passed the device check, by id: checked once per part, not once per lookup.
  const checkedById = new Map<string, Map<string, PackRecord>>();
  async function manifest(): Promise<PackManifest> {
    if (!manifestPromise) {
      const pending = (async () => {
        const saved = await db?.metadata.get("manifest");
        try {
          const response = await fetcher(`${url}pack/v1/manifest.json`);
          if (!response.ok) throw new Error("manifest response");
          const result = await response.json() as PackManifest;
          if (result.version !== 1 || !Array.isArray(result.regions) || !result.tranches || !result.search || !Array.isArray(result.sources)) throw new Error("manifest schema");
          lastManifest = result;
          await db?.metadata.put({ id: "manifest", manifest: result });
          return result;
        } catch {
          if (saved) { lastManifest = saved.manifest; return saved.manifest; }
          throw new PackClientError("network", "pack/v1/manifest.json");
        }
      })();
      manifestPromise = pending;
      // A rejected load must not stick. The next call tries again.
      pending.catch(() => {
        if (manifestPromise === pending) manifestPromise = undefined;
      });
    }
    return manifestPromise;
  }
  async function cellsFor(area: { bbox: [number, number, number, number] } | { lat: number; lon: number; radiusM: number }) {
    const pack = await manifest();
    const cellBounds = new Map<string, number[]>();
    for (const tranche of Object.values(pack.tranches)) for (const [cell, entry] of Object.entries(tranche?.cells ?? {})) cellBounds.set(cell, entry.bbox);
    for (const region of pack.regions) for (const cell of region.cells) if (!cellBounds.has(cell)) {
      const match = /^([ns])(\d+(?:\.\d+)?)_([ew])(\d+(?:\.\d+)?)$/.exec(cell);
      if (match) { const lat = Number(match[2]) * (match[1] === "s" ? -1 : 1); const lon = Number(match[4]) * (match[3] === "w" ? -1 : 1); cellBounds.set(cell, [lon, lat, lon + .5, lat + .5]); }
    }
    return [...cellBounds].filter(([, bbox]) => overlap(bbox, bounds(area))).map(([cell]) => cell).sort();
  }
  function faultOf(error: unknown, signal?: AbortSignal): LoadFault {
    if (signal?.aborted) {
      const reason = signal.reason;
      if (reason instanceof DOMException && reason.name === "TimeoutError") return "timeout";
      return "aborted";
    }
    if (error instanceof DOMException && (error.name === "AbortError" || error.name === "TimeoutError")) {
      return error.name === "TimeoutError" ? "timeout" : "aborted";
    }
    if (error instanceof RefusedDownload) return error.status === 404 ? "missing" : "http";
    if (error instanceof PackClientError && (error.code === "bytes" || error.code === "sha256" || error.code === "content")) return "corrupt";
    return "network";
  }
  async function fetchPartOnce(part: PackPart, isSearch: boolean, sources: ReadonlySet<string>, onBytes?: (size: number) => void, retry = false, signal?: AbortSignal): Promise<CachedPart> {
    if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : new DOMException("aborted", "AbortError");
    let response: Response;
    const init: RequestInit = {};
    if (retry) init.cache = "no-store";
    if (signal) init.signal = signal;
    try { response = await fetcher(`${url}${part.path}`, Object.keys(init).length ? init : undefined); }
    catch (error) {
      if (signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) throw error;
      throw new PackClientError("network", part.path);
    }
    // A server that answers and refuses the part is a failed download. No answer at all is offline.
    if (!response.ok) throw new RefusedDownload(part.path, response.status);
    const reader = response.body?.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    try {
      if (reader) for (;;) {
        const next = await reader.read();
        if (next.done) break;
        chunks.push(next.value); received += next.value.byteLength; onBytes?.(next.value.byteLength);
      }
      else { const chunk = new Uint8Array(await response.arrayBuffer()); chunks.push(chunk); received = chunk.byteLength; onBytes?.(chunk.byteLength); }
    } catch { throw new PackClientError("network", part.path); }
    if (received !== part.bytes) throw new PackClientError("bytes", part.path, part.bytes, received);
    const bytes = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    if ((await digest(bytes)) !== part.sha256.toLowerCase()) throw new PackClientError("sha256", part.path);
    const parsed = await parseGzip(bytes, isSearch, part.path, sources);
    if (itemCount(parsed, isSearch) !== part.count) throw new PackClientError("content", part.path);
    parsed.sha256 = part.sha256;
    parsed.bytes = bytes;
    return parsed;
  }
  /**
   * Fetches and checks one part. A part whose size or digest does not match
   * is fetched once more without the HTTP cache; if it still does not match,
   * the error is thrown and nothing is stored.
   */
  async function fetchPart(part: PackPart, isSearch: boolean, onBytes?: (size: number) => void, signal?: AbortSignal): Promise<CachedPart> {
    const existing = await readPart(part.sha256);
    if (existing) return existing;
    const sources = inPackSources(await manifest());
    try {
      return await fetchPartOnce(part, isSearch, sources, onBytes, false, signal);
    } catch (error) {
      if (signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) throw error;
      if (!(error instanceof PackClientError) || (error.code !== "bytes" && error.code !== "sha256")) throw error;
      return fetchPartOnce(part, isSearch, sources, undefined, true, signal);
    }
  }
  async function storedCells(pack: PackManifest): Promise<string[]> {
    const entries = db ? await db.regions.toArray() : [...memoryRegions.values()];
    return [...new Set(entries.flatMap((entry) => pack.regions.find((region) => region.id === entry.id)?.cells ?? []))];
  }
  async function regions(): Promise<RegionStatus[]> {
    const pack = await manifest();
    return Promise.all(pack.regions.map(async (region) => {
      const parts = partsIn(pack, region.cells);
      const stored = await readRegion(region.id);
      const missingHashes: string[] = [];
      for (const part of parts) if (!(await readPart(part.sha256))) missingHashes.push(part.sha256);
      const missingCells = region.cells.filter((cell) => partsIn(pack, [cell]).some((part) => missingHashes.includes(part.sha256)));
      const staleCells: string[] = [];
      let droppedRecords = 0;
      for (const cell of region.cells) {
        for (const part of partsIn(pack, [cell])) {
          const cached = await readPart(part.sha256);
          if (cached) droppedRecords += cached.dropped ?? 0;
          else if (part.sourceId && await lastKnownGood(part.path)) { if (!staleCells.includes(cell)) staleCells.push(cell); }
        }
      }
      const cellSet = new Set(region.cells);
      const unavailable: WithheldPart[] = [];
      for (const item of pack.withheld ?? []) {
        if (item.cell === null || !cellSet.has(item.cell)) continue;
        if (item.sourceId && await lastKnownGood(item.path)) { if (!staleCells.includes(item.cell)) staleCells.push(item.cell); }
        else unavailable.push({ ...item });
      }
      return {
        id: region.id, label: region.label, cells: region.cells, bytes: parts.reduce((n, p) => n + p.bytes, 0),
        downloaded: !!stored && missingHashes.length === 0, verified: !!stored && missingHashes.length === 0,
        missingCells,
        builtAt: pack.builtAt, count: parts.filter((part) => part.sourceId).reduce((n, p) => n + p.count, 0),
        staleCells, droppedRecords, unavailable,
      };
    }));
  }
  async function downloadRegion(id: string, onProgress?: (done: number, total: number) => void): Promise<RegionStatus> {
    const pack = await manifest();
    const region = pack.regions.find((item) => item.id === id);
    if (!region) throw new PackClientError("missing", id);
    const parts = partsIn(pack, region.cells);
    const total = parts.reduce((sum, part) => sum + part.bytes, 0);
    const pending = new Map<string, CachedPart>();
    let outstanding = 0;
    for (const part of parts) if (!(await readPart(part.sha256))) outstanding += part.bytes;
    const estimate = await globalThis.navigator?.storage?.estimate?.();
    if (estimate?.quota !== undefined && estimate.usage !== undefined && outstanding > estimate.quota - estimate.usage) {
      throw new PackClientError("quota", id, outstanding, Math.max(0, estimate.quota - estimate.usage));
    }
    let done = total - outstanding;
    onProgress?.(done, total);
    for (const part of parts) {
      if (await readPart(part.sha256)) continue;
      const parsed = await fetchPart(part, !part.sourceId, (size) => { done += size; onProgress?.(Math.min(done, total), total); });
      pending.set(part.sha256, parsed);
    }
    // All parts must pass byte, digest, parse, and count validation before any write.
    const entry: RegionEntry = { id, hashes: parts.map((part) => part.sha256), parts: parts.map((part) => ({ path: part.path, sha256: part.sha256 })) };
    if (db) await db.transaction("rw", db.parts, db.regions, async () => {
      await db.parts.bulkPut([...pending.values()]);
      await db.regions.put(entry);
    });
    else { for (const [key, value] of pending) memoryParts.set(key, value); memoryRegions.set(id, entry); }
    return (await regions()).find((value) => value.id === id)!;
  }
  /**
   * Download one cell of a region. Every part is checked for size, digest and
   * record count before anything is written; the parts and the region entry are
   * then written together, so a failed cell leaves earlier cells untouched.
   * Resolves with the cell's byte count.
   */
  async function downloadCell(regionId: string, cellId: string, onBytes?: (size: number) => void): Promise<number> {
    const pack = await manifest();
    const region = pack.regions.find((item) => item.id === regionId);
    if (!region || !region.cells.includes(cellId)) throw new PackClientError("missing", `${regionId}/${cellId}`);
    const parts = partsIn(pack, [cellId]);
    const pending = new Map<string, CachedPart>();
    let received = 0;
    for (const part of parts) {
      if (await readPart(part.sha256)) { received += part.bytes; onBytes?.(part.bytes); continue; }
      pending.set(part.sha256, await fetchPart(part, !part.sourceId, onBytes));
      received += part.bytes;
    }
    if (db) await db.transaction("rw", db.parts, db.regions, async () => {
      const previous = await db.regions.get(regionId);
      await db.parts.bulkPut([...pending.values()]);
      await db.regions.put(includeParts(regionId, previous, parts));
    });
    else {
      for (const [key, value] of pending) memoryParts.set(key, value);
      memoryRegions.set(regionId, includeParts(regionId, memoryRegions.get(regionId), parts));
    }
    return received;
  }

  /** Shared physical bytes need a separate ownership entry for each region.
   * Check keys and attach the region in the same transaction as the existence check. */
  async function retainCachedRegion(id: string): Promise<boolean> {
    const pack = await manifest();
    const region = pack.regions.find((item) => item.id === id);
    if (!region) throw new PackClientError("missing", id);
    const parts = partsIn(pack, region.cells);
    if (db) return db.transaction("rw", db.parts, db.regions, async () => {
      const hashes = parts.map((part) => part.sha256);
      if (hashes.length && await db.parts.where(":id").anyOf(hashes).count() !== hashes.length) return false;
      const previous = await db.regions.get(id);
      await db.regions.put(includeParts(id, previous, parts));
      return true;
    });
    if (!parts.every((part) => memoryParts.has(part.sha256))) return false;
    memoryRegions.set(id, includeParts(id, memoryRegions.get(id), parts));
    return true;
  }

  async function forgetOpened(regionId: string): Promise<void> {
    for (const [id, record] of memoryOpened) if (record.region === regionId) memoryOpened.delete(id);
    if (!db) return;
    const rows = await db.opened.toArray().catch(() => []);
    const gone = rows.filter((row) => row.record.region === regionId).map((row) => row.id);
    if (gone.length) await db.opened.bulkDelete(gone).catch(() => undefined);
  }
  async function deleteRegion(id: string): Promise<void> {
    const pack = await manifest();
    const region = pack.regions.find((item) => item.id === id);
    if (!region) throw new PackClientError("missing", id);
    await forgetOpened(id);
    // Older copies from a previous build are listed in the region entry; delete them too.
    if (db) await db.transaction("rw", db.parts, db.regions, async () => {
      const owned = new Set([...partsIn(pack, region.cells).map((part) => part.sha256), ...((await db.regions.get(id))?.hashes ?? [])]);
      await db.regions.delete(id);
      const remaining = new Set((await db.regions.toArray()).flatMap((entry) => entry.hashes));
      for (const hash of owned) if (!remaining.has(hash)) await db.parts.delete(hash);
    });
    else {
      const owned = new Set([...partsIn(pack, region.cells).map((part) => part.sha256), ...(memoryRegions.get(id)?.hashes ?? [])]);
      memoryRegions.delete(id);
      const remaining = new Set([...memoryRegions.values()].flatMap((entry) => entry.hashes));
      for (const hash of owned) if (!remaining.has(hash)) memoryParts.delete(hash);
    }
  }
  /** The newest verified copy on the device for a part path, when the manifest's own copy is not stored. */
  async function lastKnownGood(path: string): Promise<CachedPart | undefined> {
    const entries = db ? await db.regions.toArray() : [...memoryRegions.values()];
    for (const entry of entries) {
      for (const item of [...(entry.parts ?? [])].reverse()) {
        if (item.path !== path) continue;
        const cached = await readPart(item.sha256);
        if (cached) return cached;
      }
    }
    return undefined;
  }
  async function* records(tranche: Tranche, cell: string, signal?: AbortSignal): AsyncIterable<PackRecord> {
    const pack = await manifest();
    const sources = inPackSources(pack);
    for (const part of pack.tranches[tranche]?.cells[cell]?.parts ?? []) {
      if (signal?.aborted) return;
      if (!part.sourceId || !sources.has(part.sourceId)) continue;
      // Online with fetchOnDemand, a part that is not stored is fetched and checked for this session only.
      const cached = (await readPart(part.sha256)) ?? (await lastKnownGood(part.path)) ?? (opts.fetchOnDemand ? await readOrFetch(part, false) : undefined);
      if (!cached) continue;
      // Checked again here so a copy stored by an older version of this client
      // is held to the same rule; a record that fails is never yielded.
      for (const record of checkedRecords(cached, sources).values()) {
        if (signal?.aborted) return;
        yield record;
      }
    }
    // A part the builder withheld from this pack: show the last verified copy on the device, if there is one.
    for (const item of pack.withheld ?? []) {
      if (signal?.aborted) return;
      if (item.tranche !== tranche || item.cell !== cell || !item.sourceId || !sources.has(item.sourceId)) continue;
      const cached = await lastKnownGood(item.path);
      if (!cached) continue;
      for (const record of cached.records) {
        if (signal?.aborted) return;
        if (checkPackRecord(record, sources).ok) yield record;
      }
    }
  }
  /**
   * A stored part, else one fetched and checked for this session.
   * Undefined when it cannot be read. The failure is recorded in `fetchFaults`
   * so a search does not treat it as an empty index.
   * A search index that checks out is written to the device so a later offline
   * search can read it. Detail files stay out of that write.
   */
  async function readOrFetch(part: PackPart, isSearch: boolean, read: { signal?: AbortSignal; allowFetch?: boolean } = {}): Promise<CachedPart | undefined> {
    const stored = (await readPart(part.sha256)) ?? sessionParts.get(part.sha256);
    const allowFetch = read.allowFetch ?? Boolean(opts.fetchOnDemand);
    if (stored || !allowFetch) return stored;
    if (read.signal?.aborted) throw read.signal.reason instanceof Error ? read.signal.reason : new DOMException("aborted", "AbortError");
    const pending = inFlight.get(part.sha256);
    if (pending) return pending;
    const next = fetchPart(part, isSearch, undefined, read.signal).then(
      async (fetched) => {
        sessionParts.set(part.sha256, fetched);
        fetchFaults.delete(part.path);
        if (isSearch && db) await db.parts.put(fetched).catch(() => undefined);
        if (isSearch && !db) memoryParts.set(part.sha256, fetched);
        return fetched;
      },
      (error: unknown) => {
        if (read.signal?.aborted || (error instanceof DOMException && (error.name === "AbortError" || error.name === "TimeoutError"))) throw error;
        if (error instanceof RefusedDownload) refusedDownloads.add(part.path);
        fetchFaults.set(part.path, faultOf(error, read.signal));
        return undefined;
      },
    ).finally(() => inFlight.delete(part.sha256));
    inFlight.set(part.sha256, next);
    return next;
  }
  async function rememberOpened(record: PackRecord): Promise<void> {
    memoryOpened.set(record.id, record);
    if (db) await db.opened.put({ id: record.id, record }).catch(() => undefined);
  }
  async function readOpened(id: string): Promise<PackRecord | null> {
    const memory = memoryOpened.get(id);
    if (memory) return memory;
    if (!db) return null;
    const row = await db.opened.get(id).catch(() => undefined);
    return row?.record ?? null;
  }
  function regionCells(pack: PackManifest, id: string): string[] {
    return pack.regions.find((region) => region.id === id)?.cells ?? [];
  }
  type SearchOpts = { near?: { lat: number; lon: number }; tranches?: Tranche[]; limit?: number; region?: string; signal?: AbortSignal };
  async function collectIndex(cells: string[], signal: AbortSignal | undefined, take: (hit: SearchHit) => boolean): Promise<{ hits: SearchHit[]; attempted: number; failed: number; fault: LoadFault | null }> {
    const hits: SearchHit[] = [];
    let attempted = 0;
    let failed = 0;
    let fault: LoadFault | null = null;
    for (const cell of cells) {
      if (signal?.aborted) {
        const reason = signal.reason;
        throw reason instanceof Error ? reason : new DOMException("aborted", "AbortError");
      }
      const part = (await manifest()).search[cell];
      if (!part) continue;
      attempted += 1;
      let cached: CachedPart | undefined;
      try {
        cached = await readOrFetch(part, true, { signal });
      } catch (error) {
        if (signal?.aborted || (error instanceof DOMException && (error.name === "AbortError" || error.name === "TimeoutError"))) throw error;
        cached = undefined;
      }
      if (!cached) {
        const noted = fetchFaults.get(part.path);
        // A missing file is an empty cell. A refusal, a bad copy, or no answer is a failure.
        if (noted && noted !== "missing") { failed += 1; fault = noted; }
        continue;
      }
      for (const hit of cached.search) if (take(hit)) hits.push(hit);
    }
    return { hits, attempted, failed, fault };
  }
  function finishIndex<T extends SearchHit>(report: { hits: T[]; attempted: number; failed: number; fault: LoadFault | null }, sort: (hits: T[]) => T[]): LoadState<T> {
    const items = sort([...new Map(report.hits.map((hit) => [hit.id, hit])).values()]);
    const phase: LoadPhase = phaseFromCounts({ attempted: report.attempted, failed: report.failed, hits: items.length });
    if (phase === "failed") {
      const error = new PackClientError("network", "search");
      (error as PackClientError & { fault?: LoadFault }).fault = report.fault ?? "network";
      throw error;
    }
    return { phase, items, fault: phase === "partial" ? report.fault : null };
  }
  async function searchReport(text: string, options: SearchOpts = {}): Promise<LoadState<SearchHit>> {
    const pack = await manifest();
    const query = norm(text);
    if (!query) return { phase: "empty", items: [], fault: null };
    const selected = options.near ? await cellsFor({ ...options.near, radiusM: 25000 }) : options.region ? regionCells(pack, options.region) : await storedCells(pack);
    const cells = selected.length ? selected : regionCells(pack, DEFAULT_REGION);
    const report = await collectIndex(cells, options.signal, (hit) => Boolean(hit.name) && rank(norm(hit.nameNorm), query) < 3 && (!options.tranches || options.tranches.includes(hit.tranche)));
    return finishIndex(report, (hits) => hits.sort((a, b) => rank(norm(a.nameNorm), query) - rank(norm(b.nameNorm), query) || (options.near ? distance(a, options.near) - distance(b, options.near) : 0) || a.id.localeCompare(b.id)).slice(0, Math.max(0, options.limit ?? 50)));
  }
  async function search(text: string, options: SearchOpts = {}): Promise<SearchHit[]> {
    return (await searchReport(text, options)).items;
  }
  /** Every indexed place in a region, with no name filter. A failed index download throws. */
  async function listIndexed(region?: string, signal?: AbortSignal): Promise<SearchHit[]> {
    const pack = await manifest();
    const selected = region ? regionCells(pack, region) : await storedCells(pack);
    const cells = selected.length ? selected : regionCells(pack, DEFAULT_REGION);
    const report = await collectIndex(cells, signal, (hit) => Boolean(hit.name));
    return finishIndex(report, (hits) => hits.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "") || a.id.localeCompare(b.id))).items;
  }
  /** Records of one part that pass the device check, by id. */
  function checkedRecords(cached: CachedPart, sources: ReadonlySet<string>): Map<string, PackRecord> {
    const key = `${cached.sha256}:${[...sources].sort().join(",")}`;
    let byId = checkedById.get(key);
    if (!byId) {
      byId = new Map(cached.records.filter((record) => checkPackRecord(record, sources).ok).map((record) => [record.id, record]));
      checkedById.set(key, byId);
    }
    return byId;
  }
  /** Looks for one record in a cell, reading parts of the record's own source first, then the rest. */
  async function findInCell(pack: PackManifest, id: string, cell: string, tranches: Tranche[], allowFetch = Boolean(opts.fetchOnDemand)): Promise<PackRecord | null> {
    const sources = inPackSources(pack);
    const prefix = id.split(":")[0] ?? "";
    for (const tranche of tranches) {
      const parts = (pack.tranches[tranche]?.cells[cell]?.parts ?? []).filter((part) => part.sourceId && sources.has(part.sourceId));
      const own = (part: PackPart) => part.sourceId === prefix || (part.sourceId ?? "").startsWith(`${prefix}-`);
      for (const part of [...parts.filter(own), ...parts.filter((part) => !own(part))]) {
        const cached = await readOrFetch(part, false, { allowFetch });
        if (!cached) continue;
        const match = checkedRecords(cached, sources).get(id);
        if (match) return match;
      }
    }
    return null;
  }
  async function get(id: string, hint: PlaceLookupHint = {}): Promise<PackRecord | null> {
    const saved = await readOpened(id);
    if (hint.storedOnly) {
      if (saved) return saved;
      const pack = await manifest();
      const active = await storedCells(pack);
      for (const cell of hint.cells ?? active) {
        const tranche = hint.tranche;
        const found = await findInCell(pack, id, cell, tranche ? [tranche] : Object.keys(pack.tranches) as Tranche[], false);
        if (found) return found;
      }
      return null;
    }
    const pack = await manifest();
    const active = await storedCells(pack);
    for (const cell of active) for (const tranche of Object.keys(pack.tranches) as Tranche[]) {
      for await (const record of records(tranche, cell)) if (record.id === id) { await rememberOpened(record); return record; }
    }
    // Not on the device: look in the cells and tranche the hint gives, then find the cell in the search index.
    // Only the record's own tranche is read, so a lookup never walks the large path tranche by accident.
    const looked = new Set(active);
    if (hint.tranche) {
      for (const cell of hint.cells ?? []) {
        if (looked.has(cell)) continue;
        looked.add(cell);
        const found = await findInCell(pack, id, cell, [hint.tranche]);
        if (found) { await rememberOpened(found); return found; }
      }
    }
    const searchOrder = [...(hint.cells ?? []), ...regionCells(pack, DEFAULT_REGION), ...Object.keys(pack.search)];
    const seen = new Set<string>();
    let indexFailed = false;
    for (const cell of searchOrder) {
      if (seen.has(cell)) continue;
      seen.add(cell);
      const part = pack.search[cell];
      if (!part) continue;
      const index = await readOrFetch(part, true);
      if (!index) { if (fetchFaults.has(part.path)) indexFailed = true; continue; }
      const hit = index.search.find((entry) => entry.id === id);
      if (!hit) continue;
      if (looked.has(cell) && hit.tranche === hint.tranche) return saved;
      const found = await findInCell(pack, id, cell, [hit.tranche]);
      if (found) { await rememberOpened(found); return found; }
    }
    if (saved) return saved;
    if (indexFailed) throw new PackClientError("network", id);
    return null;
  }
  async function nearby(point: { lat: number; lon: number }, opts: { tranches: Tranche[]; radiusM: number; limit: number }): Promise<Array<{ record: PackRecord; distanceM: number }>> {
    const pack = await manifest();
    const sources = inPackSources(pack);
    const found: Array<{ record: PackRecord; distanceM: number }> = [];
    let nearbyFailed = 0;
    for (const cell of await cellsFor({ ...point, radiusM: opts.radiusM })) {
      for (const tranche of opts.tranches) {
        for (const part of pack.tranches[tranche]?.cells[cell]?.parts ?? []) {
          if (!part.sourceId || !sources.has(part.sourceId)) continue;
          const cached = await readOrFetch(part, false);
          if (!cached) { if (fetchFaults.get(part.path) && fetchFaults.get(part.path) !== "missing") nearbyFailed += 1; continue; }
          for (const record of checkedRecords(cached, sources).values()) {
            const lat = Number(record.fields.lat?.value);
            const lon = Number(record.fields.lon?.value);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
            const distanceM = distance(point, { lat, lon });
            if (distanceM <= opts.radiusM) found.push({ record, distanceM });
          }
        }
      }
    }
    const unique = new Map(found.map((item) => [item.record.id, item]));
    const nearest = [...unique.values()].sort((a, b) => a.distanceM - b.distanceM || a.record.id.localeCompare(b.record.id)).slice(0, Math.max(0, opts.limit));
    if (nearbyFailed > 0 && nearest.length === 0) throw new PackClientError("network", "nearby");
    return nearest;
  }
  function sourcesFor(record: PackRecord): PackSourceEntry[] {
    const ids = new Set(Object.values(record.fields).map((field) => field.source_id));
    return (lastManifest?.sources ?? []).filter((source) => ids.has(source.sourceId) && source.inWebPack);
  }
  function asBytes(value: unknown): Uint8Array | null {
    if (value instanceof Uint8Array) return new Uint8Array(value);
    if (value instanceof ArrayBuffer) return new Uint8Array(value);
    if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    return null;
  }
  function integritySource(pack: PackManifest, part: PackPart) {
    const match = part.sourceId
      ? pack.sources.find((source) => source.sourceId === part.sourceId && source.inWebPack)
      : pack.sources.find((source) => source.inWebPack);
    const date = (match?.retrieved ?? pack.builtAt).slice(0, 10);
    return {
      name: match?.name?.trim() ?? "",
      licence: match?.licence ?? "",
      date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "",
    };
  }
  async function inspectPart(pack: PackManifest, part: PackPart): Promise<RegionIntegrityPart> {
    const isSearch = !part.sourceId;
    const stored = await readPart(part.sha256);
    const source = integritySource(pack, part);
    if (!stored) {
      return { path: part.path, data: null, expectedBytes: part.bytes, expectedSha256: part.sha256, expectedCount: part.count, actualCount: null, structurallyValid: false, source };
    }
    const data = asBytes(stored.bytes);
    const actualCount = itemCount(stored, isSearch);
    let structurallyValid = stored.records.every(validateRecord) && stored.search.every(validateHit);
    if (data) {
      try {
        const parsed = await parseGzip(data, isSearch, part.path, inPackSources(pack));
        const expectedItems = isSearch ? parsed.search : parsed.records;
        const storedItems = isSearch ? stored.search : stored.records;
        if (JSON.stringify(expectedItems) !== JSON.stringify(storedItems)) structurallyValid = false;
      } catch {
        structurallyValid = false;
      }
    }
    return { path: part.path, data, expectedBytes: part.bytes, expectedSha256: part.sha256, expectedCount: part.count, actualCount, structurallyValid, source };
  }
  async function storedRegionIntegrity(id: string): Promise<RegionIntegritySnapshot | null> {
    const pack = await manifest();
    const region = pack.regions.find((item) => item.id === id);
    if (!region) throw new PackClientError("missing", id);
    if (!(await readRegion(id))) return null;
    const parts = [];
    for (const part of partsIn(pack, region.cells)) parts.push(await inspectPart(pack, part));
    return { regionId: id, cellCount: region.cells.length, parts };
  }
  async function fetchRegionPartBytes(path: string): Promise<Uint8Array> {
    let response: Response;
    try {
      response = await fetcher(`${url}${path}`);
      if (!response.ok) throw new Error("response");
    } catch { throw new PackClientError("network", path); }
    try { return new Uint8Array(await response.arrayBuffer()); }
    catch { throw new PackClientError("network", path); }
  }
  async function commitCheckedRegion(id: string, incoming: ReadonlyArray<{ sha256: string; data: Uint8Array }>): Promise<RegionStatus> {
    const pack = await manifest();
    const region = pack.regions.find((item) => item.id === id);
    if (!region) throw new PackClientError("missing", id);
    const expected = partsIn(pack, region.cells);
    if (incoming.length !== expected.length) throw new PackClientError("content", id);
    const byHash = new Map(incoming.map((part) => [part.sha256.toLowerCase(), part]));
    const pending: CachedPart[] = [];
    for (const part of expected) {
      const found = byHash.get(part.sha256.toLowerCase());
      if (!found) throw new PackClientError("missing", part.path);
      const copy = Uint8Array.from(found.data);
      if (copy.byteLength !== part.bytes) throw new PackClientError("bytes", part.path, part.bytes, copy.byteLength);
      if ((await digest(copy)) !== part.sha256.toLowerCase()) throw new PackClientError("sha256", part.path);
      const isSearch = !part.sourceId;
      const parsed = await parseGzip(copy, isSearch, part.path, inPackSources(pack));
      if (itemCount(parsed, isSearch) !== part.count) throw new PackClientError("content", part.path);
      parsed.sha256 = part.sha256;
      parsed.bytes = copy;
      pending.push(parsed);
    }
    const entry: RegionEntry = { id, hashes: expected.map((part) => part.sha256), parts: expected.map((part) => ({ path: part.path, sha256: part.sha256 })) };
    const nextHashes = new Set(entry.hashes);
    if (db) await db.transaction("rw", db.parts, db.regions, async () => {
      const previous = await db.regions.get(id);
      await db.parts.bulkPut(pending);
      await db.regions.put(entry);
      const remaining = new Set((await db.regions.toArray()).flatMap((item) => item.hashes));
      for (const hash of previous?.hashes ?? []) if (!nextHashes.has(hash) && !remaining.has(hash)) await db.parts.delete(hash);
    });
    else {
      const previous = memoryRegions.get(id);
      for (const value of pending) memoryParts.set(value.sha256, value);
      memoryRegions.set(id, entry);
      const remaining = new Set([...memoryRegions.values()].flatMap((item) => item.hashes));
      for (const hash of previous?.hashes ?? []) if (!nextHashes.has(hash) && !remaining.has(hash)) memoryParts.delete(hash);
    }
    return (await regions()).find((value) => value.id === id)!;
  }
  return { manifest, cellsFor, records, search, searchReport, listIndexed, get, nearby, sourcesFor, regions, downloadRegion, downloadCell, retainCachedRegion, deleteRegion, storedRegionIntegrity, fetchRegionPartBytes, commitCheckedRegion };
}

/** In-memory source for deterministic consumer tests, never used as production data. */
export function createFixtureSource(records: PackRecord[], sources: PackSourceEntry[]): PackSource {
  const cells = ["fixture"];
  const manifest: PackManifest = { version: 1, builtAt: "1970-01-01T00:00:00Z", sourceCommit: "fixture", sources, regions: [{ id: "fixture", label: { en: "Fixture", fr: "Exemple" }, bbox: [-180, -90, 180, 90], cells }], tranches: {}, search: {}, tiles: {}, counts: { records: records.length, byTranche: {}, bySource: {} } };
  let downloaded = true;
  return {
    manifest: async () => manifest,
    cellsFor: async () => cells,
    async *records(tranche, cell) { if (downloaded && cell === "fixture") yield* records.filter((record) => record.tranche === tranche && Object.values(record.fields).some((field) => sources.some((source) => source.inWebPack && source.sourceId === field.source_id))); },
    async search(text, opts) { if (!downloaded) return []; const q = norm(text); return records.filter((record) => !opts.tranches || opts.tranches.includes(record.tranche)).map((record) => ({ record, name: record.fields.name?.value })).filter(({ record, name }) => typeof name === "string" && name !== "UNKNOWN" && sources.some((source) => source.inWebPack && Object.values(record.fields).some((field) => field.source_id === source.sourceId))).map(({ record, name }) => ({ id: record.id, tranche: record.tranche, name: String(name), nameNorm: norm(String(name)), lat: Number(record.fields.lat?.value ?? 0), lon: Number(record.fields.lon?.value ?? 0) })).filter((hit) => rank(hit.nameNorm, q) < 3).sort((a, b) => rank(a.nameNorm, q) - rank(b.nameNorm, q) || (opts.near ? distance(a, opts.near) - distance(b, opts.near) : 0)).slice(0, opts.limit ?? 50); },
    async get(id) { return downloaded ? records.find((record) => record.id === id) ?? null : null; },
    sourcesFor(record) { return sources.filter((source) => source.inWebPack && Object.values(record.fields).some((field) => field.source_id === source.sourceId)); },
    async regions() { return [{ id: "fixture", label: { en: "Fixture", fr: "Exemple" }, cells, bytes: 0, downloaded, verified: downloaded, missingCells: downloaded ? [] : cells, builtAt: manifest.builtAt, count: records.length }]; },
    async downloadRegion() {
      downloaded = true;
      const status = (await this.regions())[0];
      if (!status) throw new Error("fixture region missing");
      return status;
    },
    async deleteRegion() { downloaded = false; },
    async storedRegionIntegrity(id) {
      if (id !== "fixture" || !downloaded) return null;
      return { regionId: "fixture", cellCount: cells.length, parts: [] };
    },
    async fetchRegionPartBytes(path) { throw new PackClientError("missing", path); },
    async commitCheckedRegion(id) {
      if (id !== "fixture") throw new PackClientError("missing", id);
      downloaded = true;
      const status = (await this.regions())[0];
      if (!status) throw new Error("fixture region missing");
      return status;
    },
  };
}
