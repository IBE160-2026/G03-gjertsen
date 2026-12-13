// Ende-til-ende: flytene fra brukerreisene i PRD-en (UJ-1, UJ-2, UJ-5),
// inkludert dra-og-slipp, og at tilgangsreglene holder i nettleseren.
import { expect, test, type Locator, type Page } from "@playwright/test";

async function loggInn(page: Page, brukerId: string) {
  await page.goto(`/api/login?bruker=${brukerId}`);
}

/** Dra-og-slipp med mus i små steg, slik dnd-kit sin MouseSensor forventer. */
async function dra(page: Page, fra: Locator, til: Locator) {
  await til.scrollIntoViewIfNeeded();
  const a = (await fra.boundingBox())!;
  const b = (await til.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 + 10, { steps: 5 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 15 });
  await page.mouse.up();
  // dnd-kit sperrer klikk i 50 ms etter slipp, så slippet ikke tolkes som et
  // klikk. Et menneske klikker aldri så fort — det gjør testen.
  await page.waitForTimeout(100);
}

test("startsiden logger inn som testbruker og viser konsulentens oversikt", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Vilde Andersen" }).click();
  await expect(page).toHaveURL(/\/konsulent\/k1$/);
  await expect(page.getByRole("heading", { name: "Faktureringsgrad år-til-dato" })).toBeVisible();
  await expect(page.getByRole("img", { name: /Fakturerbare timer per uke/ })).toBeVisible();
});

/** Velger første uke med ledig tid i ukestripa og returnerer ukenummeret. */
async function velgLedigUke(page: Page): Promise<string> {
  const knapp = page.getByRole("group", { name: "Velg uke" }).getByRole("button", { name: /timer ledig/ }).last();
  const nr = (await knapp.textContent())!.match(/Uke (\d+)/)![1];
  await knapp.click();
  return nr;
}

test("UJ-1: dra et prosjekt inn i «Hele uka» i kalenderen, og planen er lagret", async ({ page }) => {
  await loggInn(page, "k1");
  await page.goto("/konsulent/k1/planlegg");
  const nr = await velgLedigUke(page);
  const heleUka = page.getByLabel(`Hele uke ${nr}`, { exact: true });

  const lagret = page.waitForResponse((r) => r.url().includes("/planblokker") && r.request().method() === "POST");
  await dra(page, page.getByRole("button", { name: /^Dra HR-system/ }), heleUka);
  await expect(heleUka.getByRole("button", { name: /^Fjern HR-system/ })).toHaveCount(1);
  expect((await lagret).status()).toBe(201);

  await page.reload();
  await page.getByRole("group", { name: "Velg uke" }).getByRole("button", { name: new RegExp(`^Uke ${nr} `) }).click();
  await expect(page.getByLabel(`Hele uke ${nr}`, { exact: true }).getByRole("button", { name: /^Fjern HR-system/ })).toHaveCount(1);
});

test("UJ-1: dra et prosjekt inn på en dag i kalenderen", async ({ page }) => {
  await loggInn(page, "k1");
  await page.goto("/konsulent/k1/planlegg");
  await velgLedigUke(page);
  const torsdag = page.getByRole("group", { name: /^Torsdag/ });
  await dra(page, page.getByRole("button", { name: /^Dra HR-system/ }), torsdag);
  await expect(torsdag.getByLabel(/^Flytt HR-system/)).toHaveCount(1);
});

test("UJ-1 uten mus: «Legg til»-skjemaet lager en planblokk", async ({ page }) => {
  await loggInn(page, "k1");
  await page.goto("/konsulent/k1/planlegg");
  const nr = await velgLedigUke(page);
  const heleUka = page.getByLabel(`Hele uke ${nr}`, { exact: true });
  const før = await heleUka.getByRole("button", { name: /^Fjern / }).count();
  await page.getByRole("button", { name: "+ Legg til" }).click();
  await page.getByRole("textbox", { name: "Timer" }).fill("2");
  await page.getByRole("button", { name: "Legg til", exact: true }).click();
  await expect(heleUka.getByRole("button", { name: /^Fjern / })).toHaveCount(før + 1);
});

test("månedsvisningen viser alle ukene med ledig tid markert", async ({ page }) => {
  await loggInn(page, "k1");
  await page.goto("/konsulent/k1/planlegg");
  await page.getByRole("button", { name: "Måned", exact: true }).click();
  await expect(page.locator("article", { hasText: "t ledig" }).first()).toBeVisible();
});

test("FR-25: et nytt prosjekt kan opprettes i planleggeren og brukes med en gang", async ({ page }) => {
  await loggInn(page, "k1");
  await page.goto("/konsulent/k1/planlegg");
  await page.getByRole("button", { name: "+ Nytt prosjekt" }).click();
  const skjema = page.getByRole("form", { name: "Nytt prosjekt" });
  await skjema.getByLabel("Navn").fill("E2E-prosjekt");
  await skjema.getByLabel(/Kunde/).fill("Testkunde AS");
  await skjema.getByRole("button", { name: "Opprett prosjekt" }).click();
  await expect(page.getByRole("button", { name: /^Dra E2E-prosjekt/ })).toBeVisible();
});

test("FR-26: forslag på oversikten lar konsulenten si fra til nærmeste leder", async ({ page }) => {
  await loggInn(page, "k4");
  await page.goto("/konsulent/k4");
  const siFra = page.getByRole("button", { name: /^Si fra til/ });
  await siFra.click();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Sendt til", { exact: false })).toBeVisible();
});

test("@mobil FR-27: konsulenten får hjelp til å strukturere uka, og godkjenner planen", async ({ page }, info) => {
  // Egen konsulent per prosjekt, siden testene deler data.
  const id = info.project.name === "mobil" ? "k16" : "k10";
  await loggInn(page, id);
  await page.getByRole("button", { name: "Hjelp meg å strukturere uka" }).click();
  const samtale = page.getByRole("log", { name: "Samtale om uka" });
  await expect(samtale.getByText(/^Forslag for uke/)).toBeVisible();
  await expect(samtale.getByText("Regelbasert svar.")).toBeVisible();
  await samtale.getByRole("button", { name: "Legg inn i planen" }).click();
  await expect(samtale.getByText("Lagt inn i planen.")).toBeVisible();
  const nr = (await samtale.getByText(/^Forslag for uke/).textContent())!.match(/uke (\d+)/)![1];
  const forBred = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(forBred).toBe(false);

  await samtale.getByRole("link", { name: "Se planleggeren" }).click();
  await expect(page).toHaveURL(/\/planlegg\?uke=/);
  // Planleggeren viser uka som ble planlagt, og samtalen er ikke mistet.
  await expect(page.getByRole("heading", { name: new RegExp(`^Uke ${nr} `) })).toBeVisible();
  const chat = page.getByRole("button", { name: "Spør AI" });
  if (await chat.isVisible()) await chat.click();
  await expect(samtale.getByText("Lagt inn i planen.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(samtale).toBeHidden();
  await expect(chat).toBeFocused();
});

test("FR-27: en plan som godkjennes i planleggeren, vises i kalenderen med en gang", async ({ page }) => {
  await loggInn(page, "k24");
  await page.goto("/konsulent/k24/planlegg");
  await page.getByRole("button", { name: "Spør AI" }).click();
  await page.getByRole("button", { name: "Hjelp meg å strukturere uka" }).click();
  await page.getByRole("button", { name: "Legg inn i planen" }).click();
  await page.getByRole("link", { name: "Se planleggeren" }).click();
  await expect(page.getByRole("group", { name: /^Mandag/ }).getByLabel(/^Flytt /)).toHaveCount(1);

  // En plan som er lagt inn, kan endres i samtalen.
  await page.getByRole("textbox", { name: "Skriv til assistenten" }).fill("Jeg kommer ikke til å bruke 7,5t på dette. Endre til 2t hver dag");
  await page.getByRole("button", { name: "Spør", exact: true }).click();
  await expect(page.getByText(/^Ny plan for uke/)).toBeVisible();
  await page.getByRole("button", { name: "Oppdater planen" }).click();
  await expect(page.getByText("Planen er oppdatert.")).toBeVisible();
  await expect(page.getByRole("group", { name: /^Mandag/ }).getByLabel(/^Flytt .* 2 timer/)).toHaveCount(1);
});

test("UJ-2: dra en blokk inn i dagsrammen og lagre dagen", async ({ page }) => {
  await loggInn(page, "k1");
  await page.goto("/konsulent/k1/dag?dato=2026-10-28");
  await dra(page, page.getByLabel("Dra Internt inn i dagen"), page.getByLabel("Dagsramme, 7,5 timer"));
  await expect(page.getByText("Ulagrede endringer")).toBeVisible();
  await page.getByRole("button", { name: "Lagre dagen" }).click();
  await expect(page.getByText("Lagret ✓")).toBeVisible();
});

test("UJ-5: konsulent ber om å bli med på et ledig prosjekt, og porteføljelederen godtar", async ({ page }) => {
  await loggInn(page, "k1");
  await page.goto("/konsulent/k1/prosjekter");
  const kort = page.locator("section", { hasText: "Lagerstyringssystem" });
  await kort.getByRole("button", { name: "Be om å bli med" }).click();
  await kort.getByRole("button", { name: "Send forespørsel" }).click();
  await expect(kort.getByText("venter på svar")).toBeVisible();

  await loggInn(page, "leder-2");
  await page.goto("/leder/leder-2/meldinger?med=k1");
  await page.getByRole("button", { name: "✓ Godta" }).click();
  await expect(page.getByText("Forespørsel: godtatt")).toBeVisible();
});

test("tilgang: en konsulent kommer ikke inn på ledersider eller andres sider", async ({ page }) => {
  await loggInn(page, "k1");
  await page.goto("/leder/leder-1");
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/konsulent/k2");
  await expect(page).toHaveURL(/\/$/);
});

test("@mobil logoen går til forsiden, for både leder og konsulent", async ({ page }) => {
  for (const [bruker, sti] of [["leder-1", "/leder/leder-1"], ["k1", "/konsulent/k1/planlegg"]]) {
    await loggInn(page, bruker);
    await page.goto(sti);
    await page.getByRole("link", { name: "Fakturering, til forsiden" }).click();
    await expect(page).toHaveURL(/:\d+\/$/);
    await expect(page.getByRole("heading", { name: "Velg en testbruker" })).toBeVisible();
  }
});

test("@mobil oversikt og planlegger fungerer på mobilbredde uten sidelengs scrolling", async ({ page }) => {
  await loggInn(page, "k1");
  for (const sti of ["/konsulent/k1", "/konsulent/k1/planlegg", "/konsulent/k1/dag"]) {
    await page.goto(sti);
    const forBred = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(forBred, `${sti} er bredere enn skjermen`).toBe(false);
    // Alle fanene i menyen skal synes uten å scrolle sidelengs.
    for (const fane of await page.getByRole("navigation", { name: "Hovedmeny" }).getByRole("link").all()) {
      const boks = (await fane.boundingBox())!;
      expect(boks.x + boks.width, `fanen «${await fane.textContent()}» er utenfor skjermen`).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
    }
  }
});
