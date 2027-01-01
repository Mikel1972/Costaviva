import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { parsearCron, ultimaProgramada, cronsDeYaml, evaluarWorkflow, evaluarCiMain, evaluarDespliegue, evaluarMarketing } from "../scripts/vigia/robots-logica.mjs";

const T = (s) => Date.parse(s);
const run = (created_at, conclusion = "success", event = "schedule") => ({ created_at, conclusion, event, status: "completed" });

test("cron: última hora programada (diario, semanal, cada 2 h, pasos y listas)", () => {
  assert.equal(new Date(ultimaProgramada(["41 3 * * *"], T("2027-01-01T12:00:00Z"))).toISOString(), "2027-01-01T03:41:00.000Z");
  assert.equal(new Date(ultimaProgramada(["37 3 * * 1"], T("2027-01-01T12:00:00Z"))).toISOString(), "2026-12-28T03:37:00.000Z");
  assert.equal(new Date(ultimaProgramada(["41 */2 * * *"], T("2027-01-01T12:00:00Z"))).toISOString(), "2027-01-01T10:41:00.000Z");
  assert.equal(new Date(ultimaProgramada(["13 6 * * *", "13 7 * * *"], T("2027-01-01T07:00:00Z"))).toISOString(), "2027-01-01T06:13:00.000Z");
  assert.equal(new Date(ultimaProgramada(["0 9 1 * *"], T("2027-01-20T00:00:00Z"))).toISOString(), "2027-01-01T09:00:00.000Z");
  assert.equal(new Date(ultimaProgramada(["*/30 * * * *"], T("2027-01-01T12:10:00Z"))).toISOString(), "2027-01-01T12:00:00.000Z");
  assert.ok(parsearCron("0 0 * * 7").dow.has(0));
  assert.throws(() => parsearCron("cada día"));
});

test("cronsDeYaml lee las líneas de schedule del formato del repo", () => {
  assert.deepEqual(cronsDeYaml('on:\n  schedule:\n    - cron: "13 6 * * *" # verano\n    - cron: \'13 7 * * *\'\n'), ["13 6 * * *", "13 7 * * *"]);
  // Todos los workflows programados del repo tienen un cron que se entiende.
  const dir = new URL("../.github/workflows/", import.meta.url);
  for (const f of readdirSync(dir)) for (const c of cronsDeYaml(readFileSync(new URL(f, dir), "utf8"))) assert.doesNotThrow(() => parsearCron(c), `${f}: ${c}`);
});

test("un robot diario que no corre desde hace 2 días salta; con retraso de GitHub, no", () => {
  const base = { fichero: "x.yml", nombre: "X", estado: "active", crons: ["41 3 * * *"] };
  const ahora = T("2027-01-03T18:00:00Z");
  assert.deepEqual(evaluarWorkflow({ ...base, runs: [run("2027-01-03T11:00:00Z")] }, ahora).problemas, []);
  // Tocaba el 03 a las 03:41; con 12 h de holgura aún vale el del 02.
  assert.deepEqual(evaluarWorkflow({ ...base, runs: [run("2027-01-02T10:00:00Z")] }, T("2027-01-03T14:00:00Z")).problemas, []);
  const p = evaluarWorkflow({ ...base, runs: [run("2027-01-01T10:00:00Z")] }, ahora).problemas;
  assert.equal(p.length, 1);
  assert.match(p[0], /no corre desde hace 56 h/);
  // Recién añadido: su primera hora programada es anterior a su creación.
  assert.deepEqual(evaluarWorkflow({ ...base, runs: [], creado: "2027-01-03T12:00:00Z" }, ahora).problemas, []);
  assert.equal(evaluarWorkflow({ ...base, runs: [], creado: "2026-12-01T12:00:00Z" }, ahora).problemas.length, 1);
  // Los runs de PR y push no cuentan como "corre solo".
  assert.equal(evaluarWorkflow({ ...base, runs: [run("2027-01-03T11:00:00Z", "success", "pull_request")] }, ahora).problemas.length, 1);
});

test("3 ejecuciones seguidas en rojo saltan; cancelados y saltados no cuentan", () => {
  const base = { fichero: "x.yml", nombre: "X", estado: "active", crons: [] };
  const rojos = [run("2027-01-03T10:00:00Z", "failure", "workflow_dispatch"), { ...run("2027-01-03T09:00:00Z"), conclusion: "cancelled" }, run("2027-01-03T08:00:00Z", "failure"), run("2027-01-03T07:00:00Z", "timed_out")];
  assert.match(evaluarWorkflow({ ...base, runs: rojos }).problemas[0], /3 ejecuciones seguidas en rojo/);
  assert.deepEqual(evaluarWorkflow({ ...base, runs: [run("2027-01-03T10:00:00Z", "failure"), run("2027-01-03T09:00:00Z")] }).problemas, []);
});

test("desactivado por inactividad es rojo; a mano es una nota", () => {
  assert.match(evaluarWorkflow({ fichero: "x", nombre: "X", estado: "disabled_inactivity", crons: [], runs: [] }).problemas[0], /inactividad/);
  const m = evaluarWorkflow({ fichero: "x", nombre: "X", estado: "disabled_manually", crons: ["0 1 * * *"], runs: [] });
  assert.deepEqual(m.problemas, []);
  assert.match(m.nota, /a mano/);
});

test("CI de main y despliegue de Cloudflare Pages", () => {
  assert.deepEqual(evaluarCiMain({ "tests.yml": [{ status: "completed", conclusion: "success", head_sha: "a" }] }), []);
  assert.match(evaluarCiMain({ "tests.yml": [{ status: "completed", conclusion: "cancelled" }, { status: "completed", conclusion: "failure", head_sha: "abcdef123" }] })[0], /tests\.yml.*failure.*abcdef1/);
  const ch = (status, conclusion) => [{ name: "Cloudflare Pages", status, conclusion }];
  assert.equal(evaluarDespliegue([{ sha: "b".repeat(40), fecha: "2027-01-01T10:00:00Z", checks: [] }, { sha: "a".repeat(40), fecha: "2027-01-01T09:00:00Z", checks: ch("completed", "success") }]).ok, true);
  assert.match(evaluarDespliegue([{ sha: "a".repeat(40), fecha: "2027-01-01T09:00:00Z", checks: ch("completed", "failure") }]).problema, /salió failure/);
  assert.match(evaluarDespliegue([{ sha: "a".repeat(40), fecha: "2027-01-01T09:00:00Z", checks: ch("in_progress", null) }], T("2027-01-01T12:00:00Z")).problema, /más de 2 h/);
  assert.match(evaluarDespliegue([]).nota, /no comprobable/);
});

test("marketing: cada publicación con su Issue de PIEZA, con «marketing» y sin «veto», y una sola vez", () => {
  const ahora = T("2027-01-02T00:00:00Z");
  const p = (o) => ({ red: "instagram", fecha: "2027-01-01T09:00:00Z", campana: "c1", issueNumber: "10", ...o });
  const issues = { 10: { etiquetas: ["marketing"] }, 11: { etiquetas: ["marketing", "veto"] }, 12: { etiquetas: [] } };
  assert.deepEqual(evaluarMarketing([p(), p({ red: "facebook" })], issues, ahora), []);
  const malos = evaluarMarketing([p({ issueNumber: "" }), p({ issueNumber: "11", campana: "c2" }), p({ issueNumber: "12", campana: "c3" }), p({ issueNumber: "99", campana: "c4" }), p(), p()], issues, ahora).join("\n");
  assert.match(malos, /sin Issue de PIEZA/);
  assert.match(malos, /«veto» y aun así/);
  assert.match(malos, /no tiene la etiqueta «marketing»/);
  assert.match(malos, /#99 no existe/);
  assert.match(malos, /dos veces/);
  // Lo viejo (más de 14 días) no se mira.
  assert.deepEqual(evaluarMarketing([p({ fecha: "2026-11-01T00:00:00Z", issueNumber: "" })], issues, ahora), []);
});
