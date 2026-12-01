/**
 * Buyers and suppliers the product, pricing, purchasing and stock fixtures refer to. Synthetic names only
 * (CLAUDE.md rule 5). The parties module owns parties; these ids are what our mock records point at.
 * Global from day one: buyers across Europe, the Gulf, the Americas, Africa and Asia; the demo company is
 * Meridian Exports (India pack), but nothing here assumes India.
 */
import { fixtureId } from "./mock-kit";
import type { PartyRef } from "./types";

const P = 0x50;

export const BUYERS: PartyRef[] = [
  { id: fixtureId(P, 1), name: "Rheinwerk Handels GmbH", country: "DE", role: "buyer" },
  { id: fixtureId(P, 2), name: "Al Noor Foodstuff Trading LLC", country: "AE", role: "buyer" },
  { id: fixtureId(P, 3), name: "Sertão Distribuidora Ltda", country: "BR", role: "buyer" },
  { id: fixtureId(P, 4), name: "Savanna Home Supplies Ltd", country: "KE", role: "buyer" },
  { id: fixtureId(P, 5), name: "Mekong Ceramics JSC", country: "VN", role: "buyer" },
  { id: fixtureId(P, 6), name: "Bluewater Industrial Supply Inc", country: "US", role: "buyer" },
  { id: fixtureId(P, 7), name: "Lumière Textiles SARL", country: "FR", role: "buyer" },
  { id: fixtureId(P, 8), name: "Andes Química SAC", country: "PE", role: "buyer" },
];

export const SUPPLIERS: PartyRef[] = [
  { id: fixtureId(P, 101), name: "Narmada Solvents Pvt Ltd", country: "IN", role: "supplier" },
  { id: fixtureId(P, 102), name: "Kerala Spice Growers Co-op", country: "IN", role: "supplier" },
  { id: fixtureId(P, 103), name: "Coimbatore Weaving Mills", country: "IN", role: "supplier" },
  { id: fixtureId(P, 104), name: "Morbi Vitrified Tiles LLP", country: "IN", role: "supplier" },
  { id: fixtureId(P, 105), name: "Anatolia Pompa Sanayi A.Ş.", country: "TR", role: "supplier" },
  { id: fixtureId(P, 106), name: "Ningbo Brightdye Chemical Co., Ltd", country: "CN", role: "supplier" },
  { id: fixtureId(P, 107), name: "Rajkot Forge & Flanges", country: "IN", role: "supplier" },
];

export const PARTIES: PartyRef[] = [...BUYERS, ...SUPPLIERS];

export function partyById(id: string | null | undefined): PartyRef | undefined {
  return PARTIES.find((p) => p.id === id);
}
