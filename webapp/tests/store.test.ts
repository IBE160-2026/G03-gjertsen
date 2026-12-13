import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  hentAsOfDate,
  hentTimeføringer,
  slettTimeføring,
  synkroniserEksterneTimeføringer,
} from "../src/lib/store";
import { tilISODato } from "../src/lib/calendar";
import type { TimeEntry } from "../src/lib/types";

// Datalaget pekes mot en midlertidig katalog, slik at testene aldri rører
// data/seed eller data/runtime.
let katalog: string;

function seed(timesheets: TimeEntry[]) {
  writeFileSync(join(katalog, "seed", "timesheets.json"), JSON.stringify(timesheets));
  writeFileSync(join(katalog, "seed", "meta.json"), JSON.stringify({ asOfDate: "2026-10-29" }));
}

beforeEach(() => {
  katalog = mkdtempSync(join(tmpdir(), "fakt-test-"));
  vi.stubEnv("DATA_SEED_DIR", join(katalog, "seed"));
  vi.stubEnv("DATA_RUNTIME_DIR", join(katalog, "runtime"));
  vi.stubEnv("AS_OF_DATE", "");
  mkdirSync(join(katalog, "seed"));
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(katalog, { recursive: true, force: true });
});

const MANUELL: TimeEntry = {
  id: "e1",
  konsulentId: "k1",
  dato: "2026-10-01",
  prosjektId: "p1",
  timer: 7.5,
  type: "fakturerbar",
};

describe("hentAsOfDate", () => {
  it("bruker seed-dataens dato som standard", () => {
    seed([]);
    expect(hentAsOfDate()).toBe("2026-10-29");
  });

  it("AS_OF_DATE=idag gir dagens lokale dato", () => {
    seed([]);
    vi.stubEnv("AS_OF_DATE", "idag");
    expect(hentAsOfDate()).toBe(tilISODato(new Date()));
  });

  it("AS_OF_DATE kan være en fast dato, men ugyldige verdier ignoreres", () => {
    seed([]);
    vi.stubEnv("AS_OF_DATE", "2026-12-01");
    expect(hentAsOfDate()).toBe("2026-12-01");
    vi.stubEnv("AS_OF_DATE", "2026-13-01");
    expect(hentAsOfDate()).toBe("2026-10-29");
  });
});

describe("synkroniserEksterneTimeføringer", () => {
  const ekstern = (eksternId: string, dato: string, timer: number) => ({
    eksternId,
    dato,
    timer,
    type: "fakturerbar" as const,
    prosjektId: "p1",
  });

  it("legger til nye føringer og lar manuelle føringer være i fred", () => {
    seed([MANUELL]);
    const r = synkroniserEksterneTimeføringer("k1", "clockify", "2026-01-01", "2026-10-29", [
      ekstern("c1", "2026-10-02", 2),
    ]);
    expect(r).toEqual({ nye: 1, oppdaterte: 0, slettede: 0 });
    const alle = hentTimeføringer("k1");
    expect(alle).toHaveLength(2);
    expect(alle.find((e) => e.eksternId === "c1")).toMatchObject({ id: "e2", kilde: "clockify", konsulentId: "k1" });
  });

  it("gir ingen duplikater ved gjentatt synk, men fanger opp endringer og slettinger", () => {
    seed([MANUELL]);
    const periode = ["k1", "clockify", "2026-01-01", "2026-10-29"] as const;
    synkroniserEksterneTimeføringer(...periode, [ekstern("c1", "2026-10-02", 2), ekstern("c2", "2026-10-03", 1)]);

    const r = synkroniserEksterneTimeføringer(...periode, [ekstern("c1", "2026-10-02", 3)]);
    expect(r).toEqual({ nye: 0, oppdaterte: 1, slettede: 1 });
    const fraClockify = hentTimeføringer("k1").filter((e) => e.kilde === "clockify");
    expect(fraClockify).toHaveLength(1);
    expect(fraClockify[0]).toMatchObject({ eksternId: "c1", timer: 3 });
    expect(hentTimeføringer("k1")).toContainEqual(MANUELL);
  });

  it("påvirker ikke andre konsulenter eller føringer utenfor perioden", () => {
    seed([]);
    synkroniserEksterneTimeføringer("k2", "clockify", "2026-01-01", "2026-12-31", [ekstern("c1", "2026-11-15", 2)]);
    const r = synkroniserEksterneTimeføringer("k1", "clockify", "2026-01-01", "2026-10-29", []);
    expect(r.slettede).toBe(0);
    vi.stubEnv("AS_OF_DATE", "2026-12-31");
    expect(hentTimeføringer("k2")).toHaveLength(1);
  });
});

describe("hentTimeføringer", () => {
  it("skjuler føringer etter «i dag» til datoen er nådd", () => {
    seed([MANUELL, { ...MANUELL, id: "e2", dato: "2026-11-15" }]);
    expect(hentTimeføringer("k1").map((e) => e.id)).toEqual([MANUELL.id]);
    vi.stubEnv("AS_OF_DATE", "2026-11-15");
    expect(hentTimeføringer("k1")).toHaveLength(2);
  });
});

describe("slettTimeføring", () => {
  it("sletter bare konsulentens egen føring", () => {
    seed([MANUELL]);
    expect(slettTimeføring("k2", "e1")).toBe(false);
    expect(slettTimeføring("k1", "e1")).toBe(true);
    expect(hentTimeføringer("k1")).toEqual([]);
  });
});
