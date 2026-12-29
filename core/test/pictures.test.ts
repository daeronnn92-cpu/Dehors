// Une fiche montre des photos du lieu, pas une carte ni un blason (vrais noms d'images de Wikipédia).
import { describe, expect, it } from "vitest";
import { isPicture, pictureFiles } from "../src";

describe("les photos d'une fiche", () => {
  it("écarte cartes, plans, blasons, drapeaux, logos et graphiques", () => {
    ["Bouches-du-Rhône department relief location map 2.jpg", "Location map Italy Rome.png", "Carte de transport en commun de Toulouse.png", "Toulouse OSM 01.png", "Plan.cathedrale.Paris.png",
      "Taj site plan.png", "Reliefkarte Spanien.png", "Géolocalisation Parc de la Tête d'Or.png", "Coupe.transversale.cathedrale.Paris.png", "Coats of arms, balcony of Capitole of Toulouse 01.JPG",
      "Flag of Surabaya City.png", "Logo Château de Versailles 2017.png", "Zoom-icon.png", "Réunion Fournaise NASA 2009-01-16.JPG", "Topographic map of Mascarene Islands.png", "Tour Eiffel.svg", "Hymne.ogg"]
      .forEach((f) => expect(isPicture(f), f).toBe(false));
  });

  it("garde les vraies photos, même quand un mot y ressemble", () => {
    ["Dune du Pilat.jpg", "French Flag Flying.jpg", "Brandenburg Gate in French flag colours after Paris attack (23028317551).jpg", "Le Stade de France lors de la finale de la Coupe de la Ligue 2015 - 2016.jpg",
      "Emblem of Saint Luke - Interior of Sagrada Família - Barcelona 2014.JPG", "Carte postale ancienne du Vieux-Port.jpg", "Plan d'eau de Strasbourg.jpg", "Marseille, le port au premier plan.jpg",
      "Planétarium de Saint-Étienne.jpg", "Cirque de Gavarnie.png", "Bas-relief du Louvre.jpg", "Maple trees in Montreal.jpg", "American Falls Niagara Falls USA from Skylon Tower on 2002-05-28.png"]
      .forEach((f) => expect(isPicture(f), f).toBe(true));
  });

  it("l'image choisie d'abord, puis les JPEG de l'article, six au plus et jamais deux fois la même", () => {
    expect(pictureFiles("Vue_du_port.png", ["Relief_location_map.jpg", "Vue du port.png", "Sols.png", "A.jpg", "B.JPG", "A.jpg"])).toEqual(["Vue du port.png", "A.jpg", "B.JPG"]);
    expect(pictureFiles("", Array.from({ length: 9 }, (_, i) => i + ".jpg"))).toHaveLength(6);
  });

  it("sans aucun JPEG, un dessin vaut mieux que rien ; et une carte, jamais", () => {
    expect(pictureFiles("", ["Gravure du port.png", "Location map.png"])).toEqual(["Gravure du port.png"]);
    expect(pictureFiles("Carte de la ville.jpg", ["Blason de la ville.png"])).toEqual([]);
  });
});
