// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import {
  activeSortCodec,
  projectCollapseCodec,
  projectScopeCodec,
  shelfExpansionCodec,
} from "./inbox-preference-codecs";
import { decodeStoredValue } from "./storage-codec";
import { STORAGE_KEYS } from "./storage-keys";

afterEach(() => localStorage.clear());

it("validates saved project selections and removes duplicate IDs", () => {
  expect(projectScopeCodec.decode('["b","a","b"]')).toEqual(["b", "a"]);
  expect(projectScopeCodec.decode("[]")).toEqual([]);
  for (const raw of [null, "invalid", "null", "{}", '["a",1]', '[""]', '[" "]']) {
    expect(decodeStoredValue(raw, projectScopeCodec)).toBeNull();
  }
});

it("retains permissive set filtering and the existing array formats", () => {
  const decoded = decodeStoredValue('["a", 1, "b", "a"]', projectCollapseCodec)!;
  expect([...decoded]).toEqual(["a", "b"]);
  expect(projectCollapseCodec.encode(decoded)).toBe('["a","b"]');
  for (const input of [null, "", "null", "{}", "invalid"]) {
    expect(decodeStoredValue(input, projectCollapseCodec)).toBeNull();
  }
});

it("fills older shelf shapes and drops unknown keys without stricter primitive rejection", () => {
  expect(shelfExpansionCodec.decode('{"settled":true,"unknown":true}')).toEqual({
    active: true,
    pinned: true,
    working: false,
    inactive: false,
    parked: false,
    snoozed: false,
    settled: true,
  });
  for (const value of [true, 1, [], "old"]) {
    expect(shelfExpansionCodec.decode(JSON.stringify(value))).toEqual(shelfExpansionCodec.fallback());
  }
  expect(shelfExpansionCodec.decode('{"active":0,"working":false,"inactive":"true"}')).toEqual({
    ...shelfExpansionCodec.fallback(),
    working: false,
  });
  expect(decodeStoredValue("null", shelfExpansionCodec)).toBeNull();
});

it("uses legacy grouping only for missing or invalid sort modes without rewriting it", () => {
  localStorage.setItem(STORAGE_KEYS.activeGrouping.key, "true");
  expect(activeSortCodec.decode(null)).toBe("project");
  expect(activeSortCodec.decode("invalid")).toBe("project");
  for (const mode of ["manual", "project", "created", "activity"] as const) {
    expect(activeSortCodec.decode(mode)).toBe(mode);
    expect(activeSortCodec.encode(mode)).toBe(mode);
  }
  expect(localStorage.getItem(STORAGE_KEYS.activeGrouping.key)).toBe("true");
  localStorage.setItem(STORAGE_KEYS.activeGrouping.key, "false");
  expect(activeSortCodec.decode(null)).toBe("attention");
});

it("starts Working folded and preserves explicit expansion choices", () => {
  expect(shelfExpansionCodec.fallback().working).toBe(false);
  expect(shelfExpansionCodec.decode('{"working":true}')?.working).toBe(true);
  expect(shelfExpansionCodec.decode('{"working":false}')?.working).toBe(false);
  expect(activeSortCodec.fallback()).toBe("attention");
  expect(activeSortCodec.decode("manual")).toBe("manual");
});
