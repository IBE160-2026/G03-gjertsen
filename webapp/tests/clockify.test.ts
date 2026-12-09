import { describe, expect, it, vi } from "vitest";
import {
  ClockifyFeil,
  clockifyTilTimeføringer,
  hentClockifyFøringer,
  UTEN_PROSJEKT_ID,
  type ClockifyFøring,
} from "../src/lib/integrasjoner/clockify";
import type { Project } from "../src/lib/types";

const LOKALE: Project[] = [
  { id: "p1", navn: "Kjernebank-modernisering", kunde: "Nordvest Bank", fakturerbar: true, portefoljeId: null },
];

// Lokal tid (uten Z), slik at testen er uavhengig av maskinens tidssone.
function føring(id: string, start: string, slutt: string | null, ekstra: Partial<ClockifyFøring> = {}): ClockifyFøring {
  return {
    id,
    billable: true,
    projectId: null,
    project: null,
    timeInterval: {
      start: new Date(start).toISOString(),
      end: slutt ? new Date(slutt).toISOString() : null,
    },
    ...ekstra,
  };
}

describe("clockifyTilTimeføringer", () => {
  it("regner om varighet til timer og bruker lokal startdato", () => {
    const { føringer } = clockifyTilTimeføringer(
      [føring("a", "2026-10-28T08:00:00", "2026-10-28T11:30:00")],
      LOKALE,
    );
    expect(føringer).toEqual([
      { eksternId: "a", dato: "2026-10-28", timer: 3.5, type: "fakturerbar", prosjektId: UTEN_PROSJEKT_ID },
    ]);
  });

  it("matcher Clockify-prosjekt mot lokalt prosjekt på navn (uavhengig av store/små bokstaver)", () => {
    const { føringer, nyeProsjekter } = clockifyTilTimeføringer(
      [
        føring("a", "2026-10-28T08:00:00", "2026-10-28T09:00:00", {
          project: { id: "cp1", name: "kjernebank-modernisering" },
        }),
      ],
      LOKALE,
    );
    expect(føringer[0].prosjektId).toBe("p1");
    expect(nyeProsjekter).toEqual([]);
  });

  it("oppretter ukjente prosjekter (én gang, selv med flere føringer)", () => {
    const prosjekt = { id: "cp9", name: "Project Alpha", clientName: "Client A" };
    const { føringer, nyeProsjekter } = clockifyTilTimeføringer(
      [
        føring("a", "2026-10-27T08:00:00", "2026-10-27T09:00:00", { project: prosjekt }),
        føring("b", "2026-10-28T08:00:00", "2026-10-28T09:00:00", { project: prosjekt }),
      ],
      LOKALE,
    );
    expect(føringer.map((f) => f.prosjektId)).toEqual(["clockify-cp9", "clockify-cp9"]);
    expect(nyeProsjekter).toEqual([
      { id: "clockify-cp9", navn: "Project Alpha", kunde: "Client A", fakturerbar: true, portefoljeId: null },
    ]);
  });

  it("gjør ikke-fakturerbare føringer om til 'internt' uten prosjekt", () => {
    const { føringer } = clockifyTilTimeføringer(
      [føring("a", "2026-10-28T08:00:00", "2026-10-28T10:00:00", { billable: false })],
      LOKALE,
    );
    expect(føringer[0]).toMatchObject({ type: "internt", prosjektId: null, timer: 2 });
  });

  it("hopper over føringer der timeren fortsatt går", () => {
    const { føringer } = clockifyTilTimeføringer([føring("a", "2026-10-28T08:00:00", null)], LOKALE);
    expect(føringer).toEqual([]);
  });
});

describe("hentClockifyFøringer", () => {
  function svar(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }

  it("henter brukeren, så alle sider med føringer i brukerens aktive arbeidsområde", async () => {
    const side1 = Array.from({ length: 200 }, (_, i) =>
      føring(`s1-${i}`, "2026-10-01T08:00:00", "2026-10-01T09:00:00"),
    );
    const side2 = [føring("s2-0", "2026-10-02T08:00:00", "2026-10-02T09:00:00")];
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(svar({ id: "u1", activeWorkspace: "ws1" }))
      .mockResolvedValueOnce(svar(side1))
      .mockResolvedValueOnce(svar(side2));

    const føringer = await hentClockifyFøringer({
      fra: "2026-01-01",
      til: "2026-10-29",
      apiKey: "test-nøkkel",
      fetchFn,
    });

    expect(føringer).toHaveLength(201);
    expect(fetchFn).toHaveBeenCalledTimes(3);
    const [url, init] = fetchFn.mock.calls[1];
    expect(url).toContain("/workspaces/ws1/user/u1/time-entries?");
    expect(url).toContain("page=1");
    expect(fetchFn.mock.calls[2][0]).toContain("page=2");
    expect(init.headers).toEqual({ "X-Api-Key": "test-nøkkel" });
  });

  it("gir en lesbar feil (uten nøkkelen) når Clockify avviser nøkkelen", async () => {
    const fetchFn = vi.fn().mockResolvedValue(svar({ message: "Unauthorized" }, 401));
    const kall = hentClockifyFøringer({ fra: "2026-01-01", til: "2026-10-29", apiKey: "hemmelig", fetchFn });
    await expect(kall).rejects.toBeInstanceOf(ClockifyFeil);
    await expect(kall).rejects.not.toThrow(/hemmelig/);
  });

  it("krever en API-nøkkel", async () => {
    await expect(
      hentClockifyFøringer({ fra: "2026-01-01", til: "2026-10-29", apiKey: "", fetchFn: vi.fn() }),
    ).rejects.toThrow(/CLOCKIFY_API_KEY/);
  });
});
