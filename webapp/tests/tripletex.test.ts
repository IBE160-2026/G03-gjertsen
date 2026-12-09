// Tripletex-klienten testet mot innspilte svar i Tripletex sitt format
// (konvoluttene og feltene fra OpenAPI-spesifikasjonen, PRD addendum A) —
// uten nettverk og uten tokens (PRD FR-22).
import { describe, expect, it, vi } from "vitest";
import { TripletexFeil, TripletexKlient, tripletexTilTimeføringer, type TxFøring } from "../src/lib/integrasjoner/tripletex";
import type { Project } from "../src/lib/types";

const KONFIG = { baseUrl: "https://tx.test/v2", consumerToken: "forbruker-hemmelig", employeeToken: "ansatt-hemmelig" };
const svar = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function klientMed(...svarene: Response[]) {
  const fetchFn = vi.fn();
  fetchFn.mockResolvedValueOnce(svar({ value: { token: "sesjon-123" } }));
  for (const s of svarene) fetchFn.mockResolvedValueOnce(s);
  return { klient: new TripletexKlient(KONFIG, fetchFn), fetchFn };
}

const føring = (id: number, over: Partial<TxFøring> = {}): TxFøring => ({
  id,
  version: 1,
  date: "2026-10-28",
  hours: 7.5,
  chargeable: true,
  project: { id: 501, name: "Kjernebank-modernisering", customer: { name: "Nordvest Bank" } },
  activity: { id: 9, name: "Utvikling", isChargeable: true },
  ...over,
});

describe("TripletexKlient", () => {
  it("lager sesjonstoken, autentiserer med Basic 0:<token> og bruker eksklusiv dateTo", async () => {
    const { klient, fetchFn } = klientMed(svar({ value: { employeeId: 77 } }), svar({ from: 0, count: 1, values: [føring(1)] }));
    const føringer = await klient.hentFøringer("2026-01-01", "2026-10-29");
    expect(føringer).toHaveLength(1);

    const [sesjonUrl, sesjonInit] = fetchFn.mock.calls[0];
    expect(sesjonUrl).toContain("/token/session/:create?");
    expect(sesjonInit.method).toBe("PUT");

    const [url, init] = fetchFn.mock.calls[2];
    expect(url).toContain("/timesheet/entry?");
    expect(url).toContain("dateFrom=2026-01-01");
    expect(url).toContain("dateTo=2026-10-30"); // til + 1 dag, fordi Tripletex er eksklusiv
    expect(url).toContain("employeeId=77");
    expect(init.headers.authorization).toBe(`Basic ${Buffer.from("0:sesjon-123").toString("base64")}`);
  });

  it("gjenbruker sesjonstokenet mellom kall", async () => {
    const { klient, fetchFn } = klientMed(svar({ value: { employeeId: 77 } }), svar({ values: [] }), svar({ values: [] }));
    await klient.hentFøringer("2026-01-01", "2026-01-31");
    await klient.hentFøringer("2026-02-01", "2026-02-28");
    const sesjonskall = fetchFn.mock.calls.filter(([u]) => String(u).includes("/token/session/:create"));
    expect(sesjonskall).toHaveLength(1);
  });

  it("oppretter en føring med ansatt, prosjekt, aktivitet, dato og timer", async () => {
    const { klient, fetchFn } = klientMed(svar({ value: { employeeId: 77 } }), svar({ value: føring(900) }, 201));
    const tx = await klient.opprettFøring({ date: "2026-10-28", hours: 5, activityId: 9, projectId: 501 });
    expect(tx.id).toBe(900);
    const body = JSON.parse(fetchFn.mock.calls[2][1].body);
    expect(body).toMatchObject({ employee: { id: 77 }, project: { id: 501 }, activity: { id: 9 }, date: "2026-10-28", hours: 5 });
  });

  it("gjør Tripletex sin feilkonvolutt om til en lesbar feil uten tokens", async () => {
    const { klient } = klientMed(
      svar({ value: { employeeId: 77 } }),
      svar({ status: 422, code: 18000, message: "Validering feilet.", validationMessages: [{ field: "hours", message: "Timelisten er låst." }] }, 422),
    );
    const kall = klient.opprettFøring({ date: "2026-10-28", hours: 5, activityId: 9 });
    await expect(kall).rejects.toBeInstanceOf(TripletexFeil);
    await expect(kall).rejects.toThrow("Validering feilet. Timelisten er låst.");
    await expect(kall).rejects.not.toThrow(/hemmelig/);
  });

  it("gir egen melding ved avviste tokens", async () => {
    const fetchFn = vi.fn().mockResolvedValue(svar({ status: 401, message: "Unauthorized" }, 401));
    await expect(new TripletexKlient(KONFIG, fetchFn).hentAnsattId()).rejects.toThrow(/TRIPLETEX_CONSUMER_TOKEN/);
  });
});

describe("tripletexTilTimeføringer", () => {
  const lokale: Project[] = [{ id: "p1", navn: "Kjernebank-modernisering", kunde: "Nordvest Bank", fakturerbar: true, portefoljeId: "pf-1" }];

  it("fakturerbare timer matches mot lokalt prosjekt på navn", () => {
    const { føringer, nyeProsjekter } = tripletexTilTimeføringer([føring(1)], lokale);
    expect(føringer[0]).toEqual({ eksternId: "1", eksternVersjon: 1, dato: "2026-10-28", timer: 7.5, type: "fakturerbar", prosjektId: "p1" });
    expect(nyeProsjekter).toEqual([]);
  });

  it("ukjente prosjekter opprettes; ikke-fakturerbare timer blir interne", () => {
    const { føringer, nyeProsjekter } = tripletexTilTimeføringer(
      [føring(2, { project: { id: 602, name: "Nytt prosjekt", customer: { name: "Ny kunde" } } }), føring(3, { chargeable: false, activity: { id: 4, isChargeable: false }, project: null })],
      lokale,
    );
    expect(føringer.map((f) => [f.type, f.prosjektId])).toEqual([
      ["fakturerbar", "tripletex-602"],
      ["internt", null],
    ]);
    expect(nyeProsjekter[0]).toMatchObject({ id: "tripletex-602", navn: "Nytt prosjekt", kunde: "Ny kunde" });
  });
});
