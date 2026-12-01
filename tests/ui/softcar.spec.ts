import { test, expect } from "@playwright/test";
import { dayKey } from "../../src/lib/time";
import { isoWeek } from "../../public/calendar-utils.js";

test("La facturation d’une tâche actualise la jauge d’équipe", async ({ page }, testInfo) => {
  await page.goto("/#timer");
  await page.getByRole("button", { name: /Alex Martin/ }).click();
  await expect(page.getByRole("button", { name: "Mon temps", exact: true })).toBeVisible();
  const { csrf, serverNow } = await (await page.request.get("/api/state")).json();
  const post = async (path: string, data: unknown) => {
    const response = await page.request.post(path, {
      data,
      headers: { "X-CSRF-Token": csrf, "Idempotency-Key": crypto.randomUUID() },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    return response.json();
  };
  const { client } = await post("/api/clients", { name: "Client de recette" });
  const { project } = await post("/api/projects", { name: "Projet de recette", client_id: client.id });
  const { task } = await post("/api/tasks", { name: "Étude de facturation", project_id: project.id, assignees: ["demo-alex"] });
  const month = dayKey(serverNow).slice(0, 7);
  const day = `${month}-02`;
  await post("/api/entries", {
    task_id: task.id, project_id: project.id, description: "Temps de recette", start: `${day}T08:00:00Z`, end: `${day}T20:30:00Z`,
    confirmOverlap: true,
  });

  const gauge = page.getByRole("region", { name: /Objectif de facturation/ });
  const progress = gauge.getByRole("progressbar");
  await expect(progress).toHaveAttribute("aria-valuetext", "0 h facturées sur 430 h");
  await page.getByRole("button", { name: "Tâches", exact: true }).click();
  const billing = page.getByRole("combobox", { name: "Facturation · Étude de facturation" });
  await expect(billing).toHaveValue("0");
  await billing.selectOption("1");
  await expect(billing).toHaveValue("1");
  await page.getByRole("button", { name: "Mon temps", exact: true }).click();
  await expect(progress).toHaveAttribute("aria-valuetext", "12 h 30 facturées sur 430 h");
  const week = gauge.getByRole("button", { name: new RegExp(`^S${isoWeek(day).number} 12 h 30`) });
  await week.click();
  await expect(week).toHaveAttribute("aria-pressed", "true");
  await expect(gauge.locator("#billing-progress-detail")).toContainText("12 h 30");
  const gaugeBox = (await gauge.boundingBox())!;
  const summaryBox = (await page.getByLabel("Résumé de mon temps").boundingBox())!;
  expect(gaugeBox.height).toBeLessThan(125);
  await page.screenshot({ path: testInfo.outputPath("jauge-facturation.png"), clip: {
    x: gaugeBox.x, y: summaryBox.y, width: gaugeBox.width, height: gaugeBox.y + gaugeBox.height - summaryBox.y,
  } });
  await gauge.getByRole("button", { name: "Mois de facturation précédent" }).click();
  await expect(progress).toHaveAttribute("aria-valuetext", "0 h facturées sur 430 h");
  await gauge.getByRole("button", { name: "Mois de facturation suivant" }).click();
  await expect(progress).toHaveAttribute("aria-valuetext", "12 h 30 facturées sur 430 h");

  await page.setViewportSize({ width: 360, height: 800 });
  await expect(gauge).toBeVisible();
  expect(await gauge.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
});

test("Un événement coexiste avec une fermeture dans le calendrier d’équipe", async ({ page }) => {
  await page.goto("/#leaves");
  await page.getByRole("button", { name: /Alex Martin/ }).click();
  await expect(page.getByRole("heading", { name: "Calendrier", exact: true })).toBeVisible();
  const { csrf, serverNow } = await (await page.request.get("/api/state")).json();
  const date = dayKey(serverNow).slice(0, 7) + "-20";
  const closure = await page.request.post("/api/holidays", {
    data: { date, kind: "closure", name: "Fermeture de recette" },
    headers: { "X-CSRF-Token": csrf, "Idempotency-Key": crypto.randomUUID() },
  });
  expect(closure.ok(), await closure.text()).toBeTruthy();
  await expect(page.getByText("Repos hebdomadaire", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Ajouter un événement", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Ajouter un événement" });
  await form.getByLabel("Titre").fill("Événement de recette");
  await form.getByLabel("Date de début").fill(date);
  await form.getByLabel("Heure de début (facultatif)").fill("09:30");
  await form.getByRole("button", { name: "Enregistrer l’événement" }).click();
  const day = page.getByRole("button", { name: /Fermeture de recette.*événement/ });
  await expect(day).toContainText("09:30 · Événement de recette");
  await day.click();
  const details = page.getByRole("dialog");
  await expect(details.getByText("Fermeture d’entreprise")).toBeVisible();
  await details.getByRole("button", { name: "Modifier l’événement · Événement de recette" }).click();
  await page.getByRole("button", { name: "Retirer", exact: true }).click();
  await page.getByRole("button", { name: "Retirer l’événement" }).click();
  await expect(page.getByRole("button", { name: /Fermeture de recette/ })).toBeVisible();
  await expect(day).toHaveCount(0);
});
