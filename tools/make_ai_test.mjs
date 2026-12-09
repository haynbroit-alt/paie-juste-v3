// Génère deploy/ai-test.js : exécute UN modèle Workers AI sur les 7 photos synthétiques (via le connecteur Cloudflare, API REST /ai/run).
// Usage : MODEL=@cf/... [REASON=off] node tools/make_ai_test.mjs   — aucune donnée réelle, aucun secret.
import fs from "fs";
import { OUTIL, CONSIGNE } from "../worker/lecture.js";
const model = process.env.MODEL;
const dir = new URL("../tests/fiches/", import.meta.url).pathname;
const v = JSON.parse(fs.readFileSync(dir + "verite.json"));
const imgs = Object.fromEntries(v.map((o) => [o.id, fs.readFileSync(dir + o.id + "-photo.jpg").toString("base64")]));
const schemaIA = { ...OUTIL.input_schema, required: Object.keys(OUTIL.input_schema.properties), additionalProperties: false };
const extra = process.env.EXTRA ? JSON.parse(process.env.EXTRA) : {};
const code = `async () => {
  const a = process.env.CF_ACCOUNT_ID || "", model = ${JSON.stringify(model)};
  const imgs = ${JSON.stringify(imgs)};
  const schema = ${JSON.stringify(process.env.STRICT ? schemaIA : OUTIL.input_schema)};
  const consigne = ${JSON.stringify(CONSIGNE)};
  const extra = ${JSON.stringify(extra)};
  const run = async (id) => {
    const t0 = Date.now();
    try {
      const body = { messages: [{ role: "system", content: consigne }, { role: "user", content: [{ type: "image_url", image_url: { url: "data:image/jpeg;base64," + imgs[id] } }, { type: "text", text: "Lis cette fiche de paie et réponds uniquement avec le JSON demandé." }] }],
        max_tokens: 1800, temperature: 0, response_format: { type: "json_schema", json_schema: { name: "fiche_de_paie", schema } }, ...extra };
      const r = await cloudflare.request({ method: "POST", path: "/accounts/" + a + "/ai/run/" + model, body });
      return { id, ms: Date.now() - t0, success: r.success, result: r.result, errors: r.errors };
    } catch (e) { return { id, ms: Date.now() - t0, erreur: String(e && e.message || e).slice(0, 600) }; }
  };
  return await Promise.all(Object.keys(imgs).map(run));
}`;
fs.writeFileSync(new URL("../deploy/ai-test.js", import.meta.url), code);
console.log(model, code.length, "octets");
