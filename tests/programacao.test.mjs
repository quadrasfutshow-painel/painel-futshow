import { test } from "node:test";
import assert from "node:assert/strict";
import { lerHorario, mostrarHorario } from "../lib/programacao.ts";

test("horário da programação: hora ou texto livre", () => {
  const ler = (v) => {
    const r = lerHorario(v);
    return [r.hora, r.hora_texto];
  };
  for (const [v, h] of [["9", "09:00"], ["9:00", "09:00"], ["0930", "09:30"], ["930", "09:30"], ["14h", "14:00"], ["14h30", "14:30"], ["16:30", "16:30"]])
    assert.deepEqual(ler(v), [h, null], v);
  for (const v of ["BOLSÃO", "?", "E", "25:00", "10:75"]) assert.deepEqual(ler(v), [null, v], v);
  assert.deepEqual(ler("bolsão "), [null, "BOLSÃO"]);
  assert.deepEqual(ler("  "), [null, null]);
  assert.equal(mostrarHorario("09:00:00", null), "09:00");
  assert.equal(mostrarHorario(null, "BOLSÃO"), "BOLSÃO");
});
