// La liste de tous les hauts faits, dans le même ordre et avec les mêmes identifiants que la PWA.
// pwaCatalog est exactement celui de la PWA (comparé dans core/test/parity.test.ts) ; catalog, celui de l'app : ses textes
// (words.ts), sans les défis dangereux (safe.ts).
import {
  CATS, CITIES, COUNTRIES, EU, FLAGS, HONOR, LONG, METAS, PHONE, SEASON_AUTO, SEASON_HONOR, SEASON_PLUS,
  SEASON_PLUS_HONOR, SITES, TIER_PTS, VENUE_MILESTONES,
} from "./data";
import { seasonAdj, seasonFromKey, seasonInfo } from "./seasons";
import { knownSpot, spotAch } from "./spots";
import type { Achievement, Ctx } from "./types";
import { fmt } from "./util";
import { keepSafe } from "./safe";
import { reword } from "./words";

const EXTRA_SECRETS: [string, string, string, string, number][] = [
  ["minuit", "Minuit pile", "Valider ta position entre minuit et minuit cinq", "🕛", 2],
  ["vendredi13", "Superstitieux", "Sortir un vendredi 13", "🐈‍⬛", 2],
  ["nouvelan", "Premier jour", "Valider ta position un 1er janvier", "🎆", 2],
  ["valentin", "Ville de l'amour", "Être à Paris un 14 février", "💘", 3],
  ["anniv", "Pendant qu'ils jouent", "Sortir un 19 novembre, jour de la sortie de GTA 6", "🎮", 3],
  ["rafale", "En rafale", "Débloquer 5 hauts faits le même jour", "⚡", 3],
  ["mille", "Mille points", "Atteindre 1 000 points de haut fait", "🥇", 3],
  ["dixmille", "Dix mille points", "Atteindre 10 000 points de haut fait", "🏵️", 5],
];

export const catalog = (ctx: Ctx): Achievement[] => reword(keepSafe(pwaCatalog(ctx), ctx.state));

export function pwaCatalog(ctx: Ctx): Achievement[] {
  const S = ctx.state, L: Achievement[] = [];
  // Voyage
  CITIES.forEach((c) => {
    const tier = c[1] === "France" ? 1 : EU.includes(c[1]) ? 2 : 3;
    L.push({ id: "ville:" + c[0], cat: "voyage", sub: "Villes", title: c[0], desc: (c[5] ? "Capitale · " : "") + c[1], tier, pts: TIER_PTS[tier], icon: c[5] ? "🏛️" : "🏙️" });
  });
  SITES.forEach((x) => L.push({ id: "site:" + x[0], cat: x[2], sub: "Lieux mythiques · validés par GPS", title: x[1], desc: x[8], tier: x[6], pts: TIER_PTS[x[6]], icon: x[7], gps: true }));
  // Incontournables déjà découverts ou mis dans la liste (les autres se chargent ville par ville)
  Object.keys(S.spots || {}).forEach((q) => {
    const sp = knownSpot(S, q);
    if (sp) L.push(spotAch(sp));
  });
  COUNTRIES.forEach((n) => {
    const tier = n === "France" ? 1 : EU.includes(n) ? 3 : 4;
    L.push({ id: "pays:" + n, cat: "voyage", sub: "Pays", title: n, desc: "Poser le pied dans ce pays", tier, pts: TIER_PTS[tier], icon: FLAGS[n] || "🏳️" });
  });
  ([[1, "Premier pas", "Découvrir ta première ville"], [5, "Globe-trotteur en herbe", "Découvrir 5 villes"], [15, "Routard", "Découvrir 15 villes"], [30, "Cartographe", "Découvrir 30 villes"]] as const)
    .forEach(([n, t, d]) => {
      const tier = n >= 30 ? 4 : n >= 15 ? 3 : n >= 5 ? 2 : 1;
      L.push({ id: "villes:" + n, cat: "voyage", sub: "Jalons", title: t, desc: d, tier, pts: TIER_PTS[tier], icon: "🗺️", test: (x) => x.cities >= n, prog: (x) => [x.cities, n] });
    });
  ([[2, "Passeport tamponné", "Visiter 2 pays"], [5, "Citoyen du monde", "Visiter 5 pays"]] as const).forEach(([n, t, d]) => {
    const tier = n >= 5 ? 4 : 3;
    L.push({ id: "paysN:" + n, cat: "voyage", sub: "Jalons", title: t, desc: d, tier, pts: TIER_PTS[tier], icon: "🛂", test: (x) => x.countries >= n, prog: (x) => [x.countries, n] });
  });
  ([[100, "Évasion"], [500, "Grand départ"], [1000, "Loin, très loin"], [5000, "Autre continent"]] as const).forEach(([n, t]) => {
    const tier = n >= 5000 ? 5 : n >= 1000 ? 4 : n >= 500 ? 3 : 2;
    L.push({ id: "dist:" + n, cat: "voyage", sub: "Jalons", title: t, desc: "Valider une position à plus de " + fmt(n) + " km de ta première", tier, pts: TIER_PTS[tier], icon: "✈️", test: (x) => x.maxDist >= n, prog: (x) => [Math.round(x.maxDist), n] });
  });
  L.push({ id: "offmap", cat: "voyage", sub: "Jalons", title: "Hors des sentiers battus", desc: "Valider ta position loin de toute ville répertoriée", pts: 30, icon: "🌲" });
  // Lieux partenaires et jalons par catégorie
  ctx.venues.forEach((v) => L.push({ id: "lieu:" + v.code, cat: v.cat, sub: "Lieux partenaires", title: v.name, desc: v.city ? "Lieu taggé · " + v.city : "Lieu taggé", pts: 20, icon: CATS.find((c) => c.id === v.cat)?.icon || "📍" }));
  Object.entries(VENUE_MILESTONES).forEach(([cat, arr]) =>
    arr.forEach(([n, t]) => L.push({ id: "lieux:" + cat + ":" + n, cat, sub: "Jalons", title: t, desc: "Découvrir " + n + " lieu" + (n > 1 ? "x" : "") + " partenaire" + (n > 1 ? "s" : ""), pts: n * 10 + 15, icon: "🎖️", test: (x) => (x.venues[cat] || 0) >= n, prog: (x) => [x.venues[cat] || 0, n] }))
  );
  // Exploits sur l'honneur
  Object.entries(HONOR).forEach(([cat, arr]) =>
    arr.forEach(([k, t, d, ic, sb, tr]) => L.push({ id: "honneur:" + cat + ":" + k, cat, sub: sb || "Exploits sur l'honneur", title: t, desc: d, tier: tr || 2, pts: TIER_PTS[tr || 2], icon: ic, honor: true }))
  );
  // Défis de rythme
  L.push({ id: "weekend", cat: "defis", sub: "Rythme", title: "Week-end explorateur", desc: "Sortir le samedi et le dimanche du même week-end", pts: 40, icon: "📅", test: (x) => x.weekend });
  L.push({ id: "marathon", cat: "defis", sub: "Rythme", title: "Marathon urbain", desc: "Découvrir 3 villes différentes le même jour", pts: 60, icon: "🚆", test: (x) => x.citiesSameDay >= 3 });
  L.push({ id: "serie7", cat: "defis", sub: "Rythme", title: "7 jours dehors", desc: "Débloquer au moins un haut fait 7 jours d'affilée", pts: 70, icon: "🔥", test: (x) => x.streak >= 7, prog: (x) => [x.streak, 7] });
  if (ctx.authOn) L.push({ id: "coffre", cat: "defis", sub: "Ton compte", title: "Coffre-fort", desc: "Sécuriser ta progression avec Google ou ton e-mail", pts: 25, icon: "🔐", test: (x) => x.secured });
  // Secrets
  L.push({ id: "levetot", cat: "secrets", sub: "Secrets", title: "Lève-tôt", desc: "Valider ta position entre 5 h et 8 h", pts: 30, icon: "🐓", hidden: true });
  L.push({ id: "noctambule", cat: "secrets", sub: "Secrets", title: "Noctambule", desc: "Valider ta position entre 22 h et 2 h", pts: 30, icon: "🦉", hidden: true });
  L.push({ id: "collection25", cat: "secrets", sub: "Secrets", title: "Collectionneur", desc: "Débloquer 25 hauts faits", pts: 100, icon: "💎", hidden: true, test: (x) => x.count >= 25, prog: (x) => [x.count, 25] });
  L.push({ id: "cent", cat: "secrets", sub: "Secrets", title: "Complétionniste", desc: "Atteindre 100 % de hauts faits", pts: 500, icon: "👑", hidden: true, test: (x) => x.allOthers });
  // Défis au long cours
  LONG.forEach(([k, t, d, ic, tr, m, n]) =>
    L.push({ id: "long:" + k, cat: "defis", sub: "Au long cours", title: t, desc: d, tier: tr, pts: TIER_PTS[tr], icon: ic, test: (x) => (x as any)[m] >= n, prog: (x) => [Math.min((x as any)[m], n), n] })
  );
  // Secrets supplémentaires
  EXTRA_SECRETS.forEach(([k, t, d, ic, tr]) =>
    L.push({
      id: k, cat: "secrets", sub: "Secrets", title: t, desc: d, tier: tr, pts: TIER_PTS[tr], icon: ic, hidden: true,
      test: k === "rafale" ? (x) => x.maxPerDay >= 5 : k === "mille" ? (x) => x.points >= 1000 : k === "dixmille" ? (x) => x.points >= 10000 : null,
    })
  );
  // Saison en cours et archives des saisons passées
  const cur = seasonInfo(ctx.now);
  const keys = new Set([cur.key]);
  Object.keys(S.unlocked).forEach((id) => { if (id.startsWith("saison:")) keys.add(id.split(":")[1]); });
  keys.forEach((key) => {
    const si = key === cur.key ? cur : seasonFromKey(key), legacy = key !== cur.key, sub = legacy ? "Archives · " + si.label : "Saison · " + si.label;
    SEASON_AUTO.forEach(([k, t, d, ic, tr, m, n]) =>
      L.push({ id: "saison:" + key + ":" + k, cat: "saison", sub, title: t, desc: d, tier: tr, pts: TIER_PTS[tr], icon: ic, legacy, season: key,
        test: legacy ? null : (x) => (x.season[m] || 0) >= n, prog: legacy ? null : (x) => [Math.min(x.season[m] || 0, n), n] })
    );
    SEASON_HONOR[si.type].forEach(([k, t, d, ic, tr]) =>
      L.push({ id: "saison:" + key + ":" + k, cat: "saison", sub, title: t, desc: d, tier: tr, pts: TIER_PTS[tr], icon: ic, legacy, season: key, honor: !legacy })
    );
    if (ctx.plusOn) {
      const ps = legacy ? sub : "Parcours Dehors+";
      SEASON_PLUS.forEach(([k, t, d, ic, tr, m, n]) =>
        L.push({ id: "saison:" + key + ":" + k, cat: "saison", sub: ps, title: t, desc: d, tier: tr, pts: TIER_PTS[tr], icon: ic, legacy, season: key, plus: true,
          test: legacy ? null : (x) => (x.season[m] || 0) >= n, prog: legacy ? null : (x) => [Math.min(x.season[m] || 0, n), n] })
      );
      SEASON_PLUS_HONOR[si.type].forEach(([k, t, d, ic, tr]) =>
        L.push({ id: "saison:" + key + ":" + k, cat: "saison", sub: ps, title: t, desc: d, tier: tr, pts: TIER_PTS[tr], icon: ic, legacy, season: key, plus: true, honor: !legacy })
      );
      L.push({ id: "saison:" + key + ":couronne", cat: "saison", sub: ps, title: "Couronne " + seasonAdj(si.type), desc: "Réussir 5 défis du parcours Dehors+ " + (legacy ? "de la saison" : "cette saison"), tier: 4, pts: TIER_PTS[4], icon: "👑", legacy, season: key, plus: true,
        test: legacy ? null : (x) => x.seasonPlus >= 5, prog: legacy ? null : (x) => [Math.min(x.seasonPlus, 5), 5] });
    }
  });
  // Grands accomplissements : une liste de critères à compléter
  METAS.forEach(([k, t, cat, d, ic, tr, crit]) =>
    L.push({ id: "meta:" + k, cat, sub: "Grands accomplissements", title: t, desc: d, tier: tr, pts: TIER_PTS[tr], icon: ic, crit,
      test: () => crit.every((c) => S.unlocked[c]), prog: () => [crit.filter((c) => S.unlocked[c]).length, crit.length] })
  );
  // Défis détectés par le téléphone
  PHONE.forEach(([k, t, d, ic, tr]) =>
    L.push({ id: "tel:" + k, cat: "defis", sub: "Détectés par ton téléphone", title: t, desc: d, tier: tr, pts: TIER_PTS[tr], icon: ic, phone: true,
      test: k === "horloge" ? (x) => x.hours >= 24 : k === "deuxpays" ? (x) => x.twoCountries : k === "grandecart" ? (x) => x.altSwing : null,
      prog: k === "horloge" ? (x) => [x.hours, 24] : null })
  );
  // Ma liste
  ([["n10", 10, "Rêveur", "Mettre 10 idées dans ta liste", 1, "listN"], ["d10", 10, "Coché !", "Réaliser 10 choses de ta liste", 3, "listDone"], ["d100", 100, "Cent choses", "Réaliser 100 choses de ta liste", 5, "listDone"]] as const)
    .forEach(([k, n, t, d, tr, m]) =>
      L.push({ id: "liste:" + k, cat: "defis", sub: "Ma liste", title: t, desc: d, tier: tr, pts: TIER_PTS[tr], test: (x) => x[m] >= n, prog: (x) => [Math.min(x[m], n), n] })
    );
  return L;
}

/** Index des hauts faits par identifiant. */
export function byIdOf(L: Achievement[]): Record<string, Achievement> {
  const o: Record<string, Achievement> = {};
  L.forEach((a) => (o[a.id] = a));
  return o;
}
