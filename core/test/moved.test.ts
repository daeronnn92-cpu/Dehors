// Les lieux mythiques que l'app place mieux que le site : chacun se valide là où l'on va vraiment, sans danger.
import { describe, expect, it } from "vitest";
import * as core from "../src";

const site = (id: string) => core.SITES.find((x) => x[0] === id)!;
const away = (id: string, lat: number, lng: number) => core.km(lat, lng, site(id)[3], site(id)[4]) * 1000;
/** « Je suis là » compte à ce point, avec un GPS ordinaire. */
const counts = (id: string, lat: number, lng: number) => {
  const ctx: core.Ctx = { state: core.fresh(), now: Date.UTC(2026, 11, 29, 12), venues: [], plusOn: false, authOn: true, seasonPlusOK: false, secured: false };
  core.checkin(ctx, { latitude: lat, longitude: lng, accuracy: 20 } as core.Coords);
  return !!ctx.state.unlocked["site:" + id];
};

/** Là où l'on se tient vraiment (points relevés sur OpenStreetMap). */
const STAND: Record<string, [string, number, number][]> = {
  grandcanyon: [["Yavapai Point", 36.06596, -112.1168], ["Mather Point", 36.0617, -112.1077], ["Hopi Point", 36.07452, -112.15489]],
  niagara: [["Table Rock", 43.07923, -79.0788], ["Terrapin Point", 43.08008, -79.07443], ["Prospect Point", 43.08614, -79.0697]],
  pilat: [["le haut de l'escalier", 44.59927, -1.20563], ["la crête, 1 km plus loin", 44.5915, -1.2116]],
  fournaise: [["le pas de Bellecombe", -21.22227, 55.68917], ["le bord du cratère", -21.24417, 55.71443]],
  gavarnie: [["le village", 42.735, -0.01], ["l'hôtellerie du Cirque", 42.70435, -0.00811], ["la Grande Cascade", 42.69332, -0.00445]],
  verdon: [["le point Sublime", 43.79134, 6.39927], ["La Palud", 43.77969, 6.34139], ["le pont du Galetas", 43.80167, 6.24944]],
  calanques: [["Sugiton", 43.21397, 5.44766], ["Morgiou", 43.21143, 5.44576], ["En-Vau", 43.20097, 5.50108], ["Port-Miou", 43.20504, 5.51468]],
  goldengate: [["Vista Point", 37.83229, -122.47964], ["le milieu du pont", 37.8199, -122.4783]],
  muraille: [["l'entrée de Badaling", 40.35431, 116.00696], ["le rempart", 40.35764, 116.01206]],
  gizeh: [["la Grande Pyramide", 29.9792, 31.1342], ["le Sphinx", 29.97528, 31.13751]],
  merzouga: [["le village", 31.09992, -4.01409], ["les grandes dunes", 31.13824, -3.97078]],
  burjarab: [["la plage publique", 25.14811, 55.1941]],
  croisette: [["le palais des Festivals", 43.55068, 7.01766], ["le Martinez", 43.54825, 7.03095]],
  rodeo: [["Two Rodeo", 34.06763, -118.40067], ["la partie nord", 34.06988, -118.4037]],
  montblanc: [["l'aiguille du Midi", 45.8786, 6.8873]],
};

describe("les lieux mythiques mieux placés", () => {
  it("chacun existe, et seuls son point et son rayon changent", () => {
    expect(Object.keys(STAND).sort()).toEqual(Object.keys(core.MOVED).sort());
    core.SITES.forEach((x, i) => {
      const w = core.PWA_SITES[i];
      expect([x[0], x[1], x[2], x[6], x[7], x[8]]).toEqual([w[0], w[1], w[2], w[6], w[7], w[8]]);
      if (!core.MOVED[x[0]]) expect(x).toEqual(w);
    });
  });

  it("« Je suis là » marche là où tout le monde se tient", () => {
    Object.entries(STAND).forEach(([id, L]) => L.forEach(([name, lat, lng]) => expect(counts(id, lat, lng), id + " : " + name).toBe(true)));
  });

  it("mais pas avant d'y être", () => {
    ([["grandcanyon", 35.999, -112.122], ["calanques", 43.23115, 5.4439], ["calanques", 43.2135, 5.537], ["montblanc", 45.9178, 6.8698], ["verdon", 43.847, 6.222]] as [string, number, number][])
      .forEach(([id, lat, lng]) => expect(counts(id, lat, lng), id + " " + Math.round(away(id, lat, lng)) + " m").toBe(false));
  });

  it("« Itinéraire » mène à l'entrée, pas au milieu d'un massif, d'un pont ou d'un hôtel", () => {
    const ctx: core.Ctx = { state: core.fresh(), now: Date.UTC(2026, 11, 29, 12), venues: [], plusOn: false, authOn: true, seasonPlusOK: false, secured: false };
    const byId = core.byIdOf(core.catalog(ctx)), go = (id: string) => core.placeOf(byId["site:" + id], [])!.go;
    expect(go("calanques")).toEqual([43.23115, 5.4439]);
    expect(go("montblanc")).toEqual([45.9178, 6.8698]);
    expect(go("louvre")).toBeUndefined();
    expect("go" in core.placeOf(byId["site:pilat"], [])!).toBe(false);
  });
});
