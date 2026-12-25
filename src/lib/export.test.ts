import { describe, expect, it } from "vitest";
import { exportBundle, exportFilename } from "./export";
import type { RecordItem } from "@/lib/fhir/normalize";
import type { SourceSummary } from "@/lib/sources";
import type { TimelineFilters } from "@/lib/timeline";

const now = new Date("2026-09-27T23:30:00.000Z");

function source(id: string, fhirBaseUrl: string): SourceSummary {
  return { id, fhirBaseUrl } as SourceSummary;
}

function item(resource: Record<string, unknown>, sourceId?: string): RecordItem {
  return { resource, sourceId } as unknown as RecordItem;
}

const noFilters: TimelineFilters = { sourceIds: [], categories: [], from: null, to: null };

describe("exportBundle", () => {
  it("makes a FHIR collection Bundle stamped with the passed date", () => {
    const bundle = exportBundle([], [], now);
    expect(bundle.resourceType).toBe("Bundle");
    expect(bundle.type).toBe("collection");
    expect(bundle.timestamp).toBe("2026-09-27T23:30:00.000Z");
  });

  it("gives an empty entry list for no records", () => {
    expect(exportBundle([], [source("s1", "https://fhir.example.org/R4")], now).entry).toEqual([]);
  });

  it("builds fullUrl from the source's base URL, resource type and id", () => {
    const resource = { resourceType: "Observation", id: "obs-1" };
    const { entry } = exportBundle([item(resource, "s1")], [source("s1", "https://fhir.example.org/R4")], now);
    expect(entry[0].fullUrl).toBe("https://fhir.example.org/R4/Observation/obs-1");
  });

  it("strips trailing slashes from the base URL", () => {
    const resource = { resourceType: "Patient", id: "p1" };
    const { entry } = exportBundle([item(resource, "s1")], [source("s1", "https://fhir.example.org/R4///")], now);
    expect(entry[0].fullUrl).toBe("https://fhir.example.org/R4/Patient/p1");
  });

  it("leaves out fullUrl when the source is unknown", () => {
    const resource = { resourceType: "Observation", id: "obs-1" };
    const { entry } = exportBundle([item(resource, "other")], [source("s1", "https://fhir.example.org/R4")], now);
    expect(entry[0]).toEqual({ resource });
    expect("fullUrl" in entry[0]).toBe(false);
  });

  it("leaves out fullUrl when sourceId is missing", () => {
    const resource = { resourceType: "Observation", id: "obs-1" };
    const { entry } = exportBundle([item(resource)], [source("s1", "https://fhir.example.org/R4")], now);
    expect("fullUrl" in entry[0]).toBe(false);
  });

  it("leaves out fullUrl when the resource has no id", () => {
    const resource = { resourceType: "Observation" };
    const { entry } = exportBundle([item(resource, "s1")], [source("s1", "https://fhir.example.org/R4")], now);
    expect("fullUrl" in entry[0]).toBe(false);
  });

  it("passes resources through unchanged and in order", () => {
    const a = { resourceType: "Observation", id: "a", valueString: "x" };
    const b = { resourceType: "Condition", id: "b" };
    const c = { resourceType: "Patient" };
    const { entry } = exportBundle(
      [item(a, "s1"), item(b, "s2"), item(c, "s1")],
      [source("s1", "https://one.example.org/"), source("s2", "https://two.example.org")],
      now,
    );
    expect(entry.map((e) => e.resource)).toEqual([a, b, c]);
    expect(entry[0].resource).toBe(a);
    expect(entry[1].fullUrl).toBe("https://two.example.org/Condition/b");
  });
});

describe("exportFilename", () => {
  it("names an unfiltered export with the UTC date", () => {
    expect(exportFilename(noFilters, now)).toBe("wild-hearts-records-2026-09-27.json");
  });

  it("adds -filtered- when filters narrowed the selection", () => {
    expect(exportFilename({ ...noFilters, sourceIds: ["s1"] }, now)).toBe("wild-hearts-records-filtered-2026-09-27.json");
    expect(exportFilename({ ...noFilters, from: "2026-01-01" }, now)).toBe("wild-hearts-records-filtered-2026-09-27.json");
  });

  it("uses the UTC date, not the local one", () => {
    expect(exportFilename(noFilters, new Date("2026-12-31T23:59:59.000Z"))).toBe("wild-hearts-records-2026-12-31.json");
  });
});
