// Uso: node scripts/restaurar-backup.mjs "C:/caminho/backup.json"
// Cria um .sql ao lado do backup. Ele só mexe no banco quando for rodado no SQL Editor do Supabase.
import fs from "node:fs";
import { backupParaSQL } from "../lib/backup.ts";

const arquivo = process.argv[2];
if (!arquivo) throw new Error("Informe o arquivo do backup.");
const saida = arquivo.replace(/\.json$/i, "") + "-restaurar.sql";
fs.writeFileSync(saida, backupParaSQL(JSON.parse(fs.readFileSync(arquivo, "utf8"))));
console.log("Criado:", saida);
