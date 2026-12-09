// Handlingsrettede forslag på konsulentens oversikt (PRD FR-2, FR-26).
// Hvert forslag har en konkret handling — planlegge, si fra til nærmeste
// leder, se et ledig prosjekt — og bygger på det som har fungert før.
// Rent regelbasert: alle tall kommer fra kapasitets- og innsiktsreglene.

import type { Periode } from "./innsikt";
import type { Ukestatus } from "./kapasitet";
import type { Project, UtilizationSnapshot } from "./types";

export type Handling =
  | { type: "lenke"; etikett: string; href: string }
  | { type: "melding"; etikett: string; tilId: string; tilNavn: string; utkast: string };

export interface Forslag {
  id: "ledig" | "ledig-prosjekt" | "fungerte" | "etterslep";
  tittel: string;
  tekst: string;
  handlinger: Handling[];
}

export interface ForslagGrunnlag {
  konsulentId: string;
  snapshot: UtilizationSnapshot;
  /** Ukestatus fra og med denne uka (minst fire uker). */
  framover: Ukestatus[];
  /** Sterkeste periode i år og prosjektet med flest timer da. */
  sterkest?: { periode: Periode; prosjekt?: { id: string; navn: string; timer: number } };
  /** Ledige prosjekter konsulenten ikke allerede er med på. */
  ledigeProsjekter: Project[];
  nærmesteLeder?: { id: string; navn: string };
  /** Hele uker igjen av året, fra og med neste uke. */
  ukerIgjenAvÅret: number;
}

const MÅNEDER = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"];

export function lagForslag(g: ForslagGrunnlag): Forslag[] {
  const ut: Forslag[] = [];
  const base = `/konsulent/${g.konsulentId}`;
  const ledigeUker = g.framover.slice(0, 4).filter((u) => u.uplanlagt > 0);
  const ledigTimer = ledigeUker.reduce((s, u) => s + u.uplanlagt, 0);

  // 1. Ledig tid de neste fire ukene: planlegg, eller si fra til nærmeste leder.
  if (ledigTimer > 0) {
    const uker = ukeListe(ledigeUker.map((u) => u.ukenr));
    const handlinger: Handling[] = [{ type: "lenke", etikett: "Planlegg", href: `${base}/planlegg` }];
    if (g.nærmesteLeder) {
      handlinger.push({
        type: "melding",
        etikett: `Si fra til ${g.nærmesteLeder.navn.split(" ")[0]}`,
        tilId: g.nærmesteLeder.id,
        tilNavn: g.nærmesteLeder.navn,
        utkast: `Hei! Jeg har ${t(ledigTimer)} timer uten planlagt arbeid i ${uker}, og tar gjerne på meg mer. Har du noe jeg kan bidra på?`,
      });
    }
    ut.push({
      id: "ledig",
      tittel: `${t(ledigTimer)} t uten plan de neste ukene`,
      tekst: `Du har ledig tid i ${uker}. Fyll den med prosjektarbeid, eller si fra til ${g.nærmesteLeder?.navn ?? "lederen din"} at du har kapasitet.`,
      handlinger,
    });
  }

  // 2. Et ledig prosjekt som trenger folk — bare relevant når du har ledig tid.
  const ledigProsjekt = g.ledigeProsjekter[0];
  if (ledigTimer > 0 && ledigProsjekt?.åpen) {
    ut.push({
      id: "ledig-prosjekt",
      tittel: `${ledigProsjekt.navn} trenger folk`,
      tekst: `Prosjektet trenger ${t(ledigProsjekt.åpen.timerPerUke)} t per uke${ledigProsjekt.åpen.notat ? ` — «${ledigProsjekt.åpen.notat.replace(/[.!]+$/, "")}»` : ""}.`,
      handlinger: [{ type: "lenke", etikett: "Se prosjektet", href: `${base}/prosjekter` }],
    });
  }

  // 3. Det som fungerte før: prosjektet fra din sterkeste periode.
  if (g.sterkest?.prosjekt && g.sterkest.periode.grad > g.snapshot.faktureringsgradYTD + 0.02) {
    const p = g.sterkest;
    ut.push({
      id: "fungerte",
      tittel: "Bygg videre på det som fungerte",
      tekst: `Fra ${MÅNEDER[mnd(p.periode.fra)]} til ${MÅNEDER[mnd(p.periode.til)]} var faktureringsgraden din ${prosent(p.periode.grad)} — mot ${prosent(g.snapshot.faktureringsgradYTD)} for året. Da jobbet du mest med ${p.prosjekt!.navn} (${t(p.prosjekt!.timer)} t). Er det rom for mer der?`,
      handlinger: [{ type: "lenke", etikett: `Planlegg ${p.prosjekt!.navn}`, href: `${base}/planlegg` }],
    });
  }

  // 4. Etterslep mot årsmålet, regnet om til noe gjørbart per uke.
  if (g.snapshot.varselUtløst && g.snapshot.etterslepTimer > 0) {
    const perUke = g.ukerIgjenAvÅret > 0 ? g.snapshot.etterslepTimer / g.ukerIgjenAvÅret : Infinity;
    const gjørbart = perUke <= 37.5;
    ut.push({
      id: "etterslep",
      tittel: gjørbart ? `${t(perUke)} fakturerbare timer ekstra per uke` : "Årsmålet er utenfor rekkevidde i år",
      tekst: gjørbart
        ? `Du ligger ${t(g.snapshot.etterslepTimer)} t bak årsmålet. Fordelt på ${g.ukerIgjenAvÅret} uker igjen av året er det ${t(perUke)} t ekstra fakturerbart per uke.`
        : `Du ligger ${t(g.snapshot.etterslepTimer)} t bak — mer enn det er tid til før nyttår. Hver fakturerbar time teller likevel: sikt på å ligge over ${prosent(g.snapshot.mål)} hver uke framover, så starter neste år sterkere.`,
      handlinger: [{ type: "lenke", etikett: "Planlegg fakturerbart arbeid", href: `${base}/planlegg` }],
    });
  }

  return ut.slice(0, 3);
}

function t(x: number): string {
  return x.toLocaleString("nb-NO", { maximumFractionDigits: 1 });
}
function prosent(x: number): string {
  return `${(x * 100).toLocaleString("nb-NO", { maximumFractionDigits: 1 })} %`;
}
function mnd(måned: string): number {
  return Number(måned.slice(5, 7)) - 1;
}
/** «uke 48», «uke 48 og 49», «uke 47, 48 og 50». */
function ukeListe(nr: number[]): string {
  if (nr.length <= 1) return `uke ${nr[0]}`;
  return `uke ${nr.slice(0, -1).join(", ")} og ${nr[nr.length - 1]}`;
}
