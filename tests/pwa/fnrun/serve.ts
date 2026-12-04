// Lance une fonction Supabase sur le port donné (PORT), pour les tests locaux
const orig = Deno.serve.bind(Deno);
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: any) => orig({ port: Number(Deno.env.get("PORT")), onListen() {} }, h);
await import(Deno.env.get("FN_FILE")!);
