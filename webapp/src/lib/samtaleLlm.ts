// Språkmodellen i «Snakk om uka di» (PRD FR-27). Den svarer på spørsmål og
// foreslår planlinjer, men lagrer aldri noe: forslaget kontrolleres av
// kontrollerPlan(), og konsulenten må godkjenne det. Uten nøkkel, eller når
// kallet feiler, brukes regelsvar().

import Anthropic from "@anthropic-ai/sdk";
import { timer as t, tall } from "./format";
import { hentAiKlient } from "./aiKlient";
import { tallITekst } from "./llm";
import { type ForrigePlan, type PlanLinje, type SamtaleGrunnlag, type Samtalesvar } from "./samtale";

// Minste og billigste modell — samme som omformuleringen av hintet (llm.ts).
const MODELL = "claude-haiku-5-5";
export const MAKS_MELDINGER = 12;
export const MAKS_TEGN = 600;

export interface Samtalemelding {
  rolle: "bruker" | "assistent";
  tekst: string;
  /** Planforslaget som hørte til et tidligere svar, så det kan justeres. */
  plan?: ForrigePlan;
}

const INSTRUKS = `Du er en hjelpsom planleggingsassistent i et norsk dashbord for konsulenter. Du snakker med konsulenten om hintet de har fått, og hjelper dem å strukturere uka.

Slik svarer du:
- Skriv kort, vennlig og konkret norsk, høyst fire setninger, uten markdown og uten lister. Planen vises for seg selv i appen, så ikke gjenta den dag for dag, og ikke oppgi hvor mange dager eller timer den er på til sammen.
- Bruk bare tall som står i dataene. Finn ikke på timer, prosenter, prosjekter eller frister.
- Kan ikke årsmålet nås i år, sier du det høyst én gang i samtalen. Bruk heller plassen på hva som er mulig: den realistiske prognosen, det høyeste som er mulig, og månedene etter nyttår.
- Har konsulenten mye ledig tid, eller spør hva som er mulig framover, tips om et ledig prosjekt som passer, og si kort hvorfor. Sett "visLedigeProsjekter" til true når du nevner ledige prosjekter; da viser appen dem med en knapp for å bli med. Finnes det ingen, foreslår du å si fra til lederen om ledig tid.
- Målet gjelder ett kalenderår og starter på nytt 1. januar. Etterslep tas ikke med til neste år, så foreslå aldri å ta det igjen da.
- Bruk prosjektnavn i teksten. Id-er som p1 hører bare hjemme i "plan".
- Still gjerne ett oppfølgingsspørsmål når du trenger å vite hva konsulenten foretrekker.
- Hvis konsulenten spør om noe annet enn arbeid, timer og planlegging, si vennlig at du bare kan hjelpe med det.

Slik foreslår du en plan:
- Fyll "plan" når konsulenten vil ha hjelp til å strukturere eller endre uka. Ellers skal den være tom.
- Bruk bare dager og prosjekt-id-er fra dataene, og hele halvtimer.
- Skal du bare fylle ledig tid, setter du "erstatterUke" til 0. Da kan summen per dag ikke være større enn ledige timer den dagen.
- Skal du endre arbeid som alt er planlagt, setter du "erstatterUke" til ukenummeret. Da er "plan" hele den nye planen for uka, så ta også med det som skal bli stående. Summen per dag kan ikke være større enn arbeidstiden den dagen. En tom plan tømmer uka.
- Vær realistisk: foreslå omtrent så mange fakturerbare timer per dag som konsulenten pleier å ha, ikke fulle dager, med mindre konsulenten ber om det. Resten av dagen står ledig.
- Hold julaften og nyttårsaften fri med mindre konsulenten selv ber om å jobbe da. Nevn røde dager, julaften og nyttårsaften når de ligger i uka.
- Planlegg én uke om gangen, og begynn med den første uka som har ledig tid, hvis konsulenten ikke ber om noe annet.
- Du kan bare planlegge dagene som står i dataene. Ber konsulenten om senere datoer, vis til planleggeren.
- Prioriter fakturerbare prosjekter, og samle gjerne ett prosjekt per dag.
- Når konsulenten ber om en endring, send hele den nye planen, ikke bare endringen.
- Ingenting lagres før konsulenten godkjenner. Skriv «jeg foreslår», aldri «jeg har lagt inn» eller «lagret».

"oppfolging" er to eller tre korte forslag til hva konsulenten kan skrive videre, i jeg-form.`;

const SKJEMA = {
  type: "object",
  additionalProperties: false,
  required: ["svar", "erstatterUke", "plan", "visLedigeProsjekter", "oppfolging"],
  properties: {
    svar: { type: "string" },
    erstatterUke: { type: "integer" },
    visLedigeProsjekter: { type: "boolean" },
    plan: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["dato", "prosjektId", "timer"],
        properties: { dato: { type: "string" }, prosjektId: { type: "string" }, timer: { type: "number" } },
      },
    },
    oppfolging: { type: "array", items: { type: "string" } },
  },
};

/** Dataene modellen får. Ingen navn på konsulenten eller kolleger. */
export function grunnlagSomTekst(s: SamtaleGrunnlag): string {
  const dager = s.dager.map((d) => {
    const plan = d.planlagt.length ? d.planlagt.map((p) => `${p.navn} ${t(p.timer)} t`).join(", ") : "ingenting";
    return `- ${d.dato} (${d.ukedag}, uke ${d.ukenr}${d.merkedag ? `, ${d.merkedag.toUpperCase()}, de fleste har fri` : ""}): arbeidstid ${t(d.tilgjengelig)} t, ledig ${t(d.ledig)} t, planlagt: ${plan}`;
  });
  const mål =
    s.manglerIÅr <= 0
      ? "Årsmålet nås med dagens plan."
      : `Med dagens plan mangler ${t(s.manglerIÅr)} fakturerbare timer på årsmålet. Det er plass til ${t(s.romIÅr)} flere fakturerbare timer før nyttår. Årsmålet ${s.kanNåMålet ? "kan fortsatt nås" : "kan IKKE nås"} i år.`;
  return [
    `I dag: ${s.idag}`,
    `Faktureringsgrad hittil i år: ${tall(s.faktureringsgrad * 100)} %. Mål: ${tall(s.mål * 100, 0)} %. Prognose ved årets slutt med dagens plan: ${tall(s.årsprognose * 100)} %.`,
    mål,
    `Konsulenten pleier å fakturere rundt ${t(s.vanligPerDag)} timer per arbeidsdag. I det tempoet ender året på ${tall(s.realistiskPrognose * 100)} %. Det høyeste som er mulig i år, er ${tall(s.maksprognose * 100)} %.`,
    `Hintet konsulenten ser: ${s.hint}`,
    "Dager framover:",
    ...dager,
    "Røde dager på hverdager i disse ukene (ingen arbeidstid):",
    ...(s.merkedager.some((m) => m.rød) ? s.merkedager.filter((m) => m.rød).map((m) => `- ${m.dato} (${m.ukedag}, uke ${m.ukenr}): ${m.navn}`) : ["- ingen"]),
    "Månedene framover (fra og med i dag):",
    ...s.måneder.map((m) => `- ${m.navn}: ${m.arbeidsdager} arbeidsdager, ${t(m.timer)} t. Målet svarer til ${t(m.målTimer)} fakturerbare timer, og ${t(m.planlagtFakturerbart)} er planlagt.`),
    "Prosjekter konsulenten kan planlegge på:",
    ...s.prosjekter.map((p) => `- id ${p.id}: ${p.navn} (${p.fakturerbar ? "fakturerbart" : "internt"}, ${t(p.timerSiste90)} t siste 90 dager)`),
    "Ledige prosjekter som konsulenten først må be om å bli med på (kan ikke brukes i planen):",
    ...(s.ledigeProsjekter.length ? s.ledigeProsjekter.map((p) => `- ${p.navn}, ${t(p.timerPerUke)} t per uke${p.notat ? `. ${p.notat}` : ""}`) : ["- ingen"]),
  ].join("\n");
}

function planSomTekst(p: ForrigePlan): string {
  const linjer = p.linjer.map((l) => `${l.dato} ${l.prosjektId} ${t(l.timer)} t`).join("; ");
  return `[Planen jeg foreslo: ${linjer}. ${p.lagret ? "Konsulenten godkjente den, så den ligger i dataene." : "Den er ikke godkjent, så den ligger ikke i dataene."}]`;
}

/**
 * true når svaret har et tall som verken står i dataene, samtalen eller planen
 * (heltall til og med 10 regnes som vanlig språk). Svaret merkes da i appen.
 */
export function harUkjenteTall(svar: string, plan: PlanLinje[], kilder: string[]): boolean {
  const kjente = new Set(kilder.flatMap(tallITekst).map(Number));
  const summer = new Map<string, number>();
  for (const l of plan) {
    kjente.add(l.timer);
    for (const nøkkel of ["alt", l.dato, l.prosjektId]) summer.set(nøkkel, (summer.get(nøkkel) ?? 0) + l.timer);
  }
  for (const sum of summer.values()) kjente.add(sum);
  // «94 %» er greit når dataene sier 94,3 %.
  for (const n of [...kjente]) kjente.add(Math.round(n));
  return tallITekst(svar)
    .map(Number)
    .some((n) => !(Number.isInteger(n) && n <= 10) && !kjente.has(n));
}

/** Bytter interne prosjekt-id-er i teksten med navn, i tilfelle modellen skriver dem. */
function utenIder(tekst: string, s: SamtaleGrunnlag): string {
  return [...s.prosjekter, ...s.ledigeProsjekter].reduce(
    (x, p) => x.replaceAll(` (${p.id})`, "").replace(new RegExp(`\\b${p.id}\\b`, "g"), () => p.navn),
    tekst,
  );
}

const TALLORD = ["null", "én", "to", "tre", "fire", "fem"];
/** Retter «foreslår fire dager» når planen har tre, og skriver datoer som 24.12. */
function rettDagerOgDatoer(tekst: string, plan: PlanLinje[]): string {
  const antall = new Set(plan.map((l) => l?.dato)).size;
  return tekst
    .replace(/\b\d{4}-(\d{2})-(\d{2})\b\.?/g, (_, m, d) => `${Number(d)}.${Number(m)}.`)
    .replace(/(foreslår )(?:to|tre|fire|fem|[2-5])((?: \p{L}+)? (?:arbeids)?dager)/giu, (hele, før, etter) =>
      antall >= 2 && antall <= 5 ? `${før}${TALLORD[antall]}${etter}` : hele,
    );
}

/** Et forslag gjelder én uke: uka til den første linja. Resten tas bort. */
function bareFørsteUke(plan: PlanLinje[], s: SamtaleGrunnlag): PlanLinje[] {
  const uke = new Map(s.dager.map((d) => [d.dato, d.ukenr]));
  const første = uke.get(plan[0]?.dato);
  return første === undefined ? plan : plan.filter((l) => (uke.get(l?.dato) ?? første) === første);
}

/** Spør språkmodellen. undefined = bruk det regelbaserte svaret. */
export async function spørSpråkmodell(
  meldinger: Samtalemelding[],
  s: SamtaleGrunnlag,
  klient: Pick<Anthropic, "messages"> | undefined = hentAiKlient({ timeout: 25_000, maxRetries: 1 }),
): Promise<(Samtalesvar & { ukjenteTall: boolean }) | undefined> {
  if (!klient) return undefined;
  const data = grunnlagSomTekst(s);
  try {
    const res = await klient.messages.create({
      model: MODELL,
      max_tokens: 4000,
      output_config: { effort: "low", format: { type: "json_schema", schema: SKJEMA } },
      system: `${INSTRUKS}\n\n<data>\n${data}\n</data>`,
      messages: meldinger.map((m) => ({
        role: m.rolle === "bruker" ? ("user" as const) : ("assistant" as const),
        content: m.plan?.linjer.length ? `${m.tekst}\n${planSomTekst(m.plan)}` : m.tekst,
      })),
    });
    if (res.stop_reason !== "end_turn") return undefined;
    const tekst = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const r = JSON.parse(tekst) as { svar?: unknown; erstatterUke?: unknown; plan?: unknown; visLedigeProsjekter?: unknown; oppfolging?: unknown };
    if (typeof r.svar !== "string" || !r.svar.trim()) return undefined;
    const plan = Array.isArray(r.plan) ? bareFørsteUke(r.plan as PlanLinje[], s) : [];
    const svar = rettDagerOgDatoer(utenIder(r.svar.trim(), s), plan);
    const oppfølging = Array.isArray(r.oppfolging) ? r.oppfolging : [];
    return {
      svar,
      plan,
      erstatterUke: typeof r.erstatterUke === "number" && r.erstatterUke > 0 ? r.erstatterUke : undefined,
      visProsjekter: r.visLedigeProsjekter === true,
      oppfølging: oppfølging.filter((o): o is string => typeof o === "string" && o.length > 0 && o.length <= 90).slice(0, 3),
      ukjenteTall: harUkjenteTall(svar, plan, [data, ...meldinger.map((m) => m.tekst)]),
    };
  } catch (e) {
    // Aldri innhold eller nøkkel i loggen, bare hva slags feil det var.
    const type = e instanceof Anthropic.APIError ? `${e.status ?? ""} ${e.name}` : e instanceof Error ? e.name : "ukjent feil";
    console.error(`[samtale] Språkmodellen svarte ikke: ${type}`);
    return undefined;
  }
}
