import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { TABELAS_BACKUP } from "../lib/backup.ts";

test("toda tabela criada no banco entra no backup", () => {
  const pasta = new URL("../supabase/migrations/", import.meta.url);
  const sql = fs.readdirSync(pasta).map((f) => fs.readFileSync(new URL(f, pasta), "utf8")).join("\n");
  const criadas = [...sql.matchAll(/create table (?:if not exists )?public\.(\w+)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(criadas)].sort(), TABELAS_BACKUP.map(([t]) => t).sort());
});
