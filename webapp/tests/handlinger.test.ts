import { describe, expect, it } from "vitest";
import { lagForslag, type ForslagGrunnlag } from "../src/lib/handlinger";
import type { Ukestatus } from "../src/lib/kapasitet";
import type { UtilizationSnapshot } from "../src/lib/types";

const uke = (ukenr: number, uplanlagt: number): Ukestatus => ({
  mandag: `2026-11-${String(ukenr).padStart(2, "0")}`,
  ukenr,
  tid: "framtid",
  tilgjengelige: 37.5,
  ukemål: 30,
  fakturerbareFørt: 0,
  tilgjengeligeFramover: 37.5,
  planlagtFramover: 37.5 - uplanlagt,
  planlagtFakturerbartFramover: 30,
  ufakturert: 0,
  uplanlagt,
});

const snapshot = (over: Partial<UtilizationSnapshot> = {}): UtilizationSnapshot => ({
  konsulentId: "k1",
  beregnetPer: "2026-10-29",
  tilgjengeligeTimerYTD: 1500,
  fakturerbareTimerYTD: 1100,
  faktureringsgradYTD: 0.733,
  mål: 0.8,
  forventetFakturerbareTimerYTD: 1200,
  kommendePeriode: { fra: "2026-11-01", til: "2026-11-30", navn: "november" },
  planlagtFakturerbareTimerKommendePeriode: 100,
  varselUtløst: false,
  etterslepTimer: 0,
  hint: "",
  severity: "good",
  ...over,
});

function grunnlag(over: Partial<ForslagGrunnlag> = {}): ForslagGrunnlag {
  return {
    konsulentId: "k1",
    snapshot: snapshot(),
    framover: [uke(45, 0), uke(46, 0), uke(47, 0), uke(48, 0)],
    ledigeProsjekter: [],
    nærmesteLeder: { id: "leder-2", navn: "Ola Berg" },
    ukerIgjenAvÅret: 9,
    ...over,
  };
}

describe("lagForslag (PRD FR-26)", () => {
  it("ingen forslag når alt er planlagt og du ligger på mål", () => {
    expect(lagForslag(grunnlag())).toEqual([]);
  });

  it("ledig tid gir både «Planlegg» og en ferdig melding til nærmeste leder", () => {
    const [f] = lagForslag(grunnlag({ framover: [uke(45, 0), uke(46, 0), uke(47, 37.5), uke(48, 7.5)] }));
    expect(f.id).toBe("ledig");
    expect(f.tittel).toBe("45 t uten plan de neste ukene");
    expect(f.tekst).toContain("uke 47 og 48");
    expect(f.handlinger[0]).toMatchObject({ type: "lenke", href: "/konsulent/k1/planlegg" });
    expect(f.handlinger[1]).toMatchObject({ type: "melding", tilId: "leder-2", etikett: "Si fra til Ola" });
  });

  it("et ledig prosjekt foreslås bare når du har ledig tid", () => {
    const ledigeProsjekter = [{ id: "p3", navn: "Lager", kunde: "K", fakturerbar: true, portefoljeId: "pf-1", åpen: { timerPerUke: 15, åpnet: "2026-10-26" } }];
    expect(lagForslag(grunnlag({ ledigeProsjekter })).map((f) => f.id)).toEqual([]);
    expect(lagForslag(grunnlag({ ledigeProsjekter, framover: [uke(45, 10)] })).map((f) => f.id)).toEqual(["ledig", "ledig-prosjekt"]);
  });

  it("peker på prosjektet fra din sterkeste periode når den var klart bedre enn året", () => {
    const sterkest = { periode: { fra: "2026-06", til: "2026-07", grad: 0.96, fakturerbare: 274 }, prosjekt: { id: "p7", navn: "HR-system", timer: 274 } };
    const [f] = lagForslag(grunnlag({ sterkest }));
    expect(f.id).toBe("fungerte");
    expect(f.tekst).toContain("Fra juni til juli var faktureringsgraden din 96 %");
    expect(f.tekst).toContain("HR-system (274 t)");
  });

  it("etterslep regnes om til timer per uke — og sier ærlig fra når målet ikke kan nås", () => {
    const gjørbart = lagForslag(grunnlag({ snapshot: snapshot({ varselUtløst: true, etterslepTimer: 90 }) }));
    expect(gjørbart[0].tittel).toBe("10 fakturerbare timer ekstra per uke");
    const forMye = lagForslag(grunnlag({ snapshot: snapshot({ varselUtløst: true, etterslepTimer: 495.5 }), ukerIgjenAvÅret: 3 }));
    expect(forMye[0].tittel).toBe("Årsmålet er utenfor rekkevidde i år");
  });

  it("viser maks tre forslag", () => {
    const alt = lagForslag(
      grunnlag({
        framover: [uke(45, 10)],
        ledigeProsjekter: [{ id: "p3", navn: "Lager", kunde: "K", fakturerbar: true, portefoljeId: null, åpen: { timerPerUke: 15, åpnet: "2026-10-26" } }],
        sterkest: { periode: { fra: "2026-06", til: "2026-07", grad: 0.96, fakturerbare: 274 }, prosjekt: { id: "p7", navn: "HR-system", timer: 274 } },
        snapshot: snapshot({ varselUtløst: true, etterslepTimer: 90 }),
      }),
    );
    expect(alt).toHaveLength(3);
  });
});
