/** Rooms photographed for a unit, and the demo photo set. Shared by server and client code. */

export type Scene = "living" | "kitchen" | "bedroom" | "bathroom" | "shopfloor" | "storefront";
/** A room to photograph. Rooms the owner adds themselves have no demo scene. */
export type RoomSlot = { room: string; label: string; scene?: Scene };

/** Rooms the owner can add on top of the defaults. "Other" lets them type any name. */
export const EXTRA_ROOMS = ["Living room", "Kitchen", "Bedroom", "Bathroom", "Dining room", "Hallway", "Entryway", "Laundry room", "Garage", "Balcony / patio", "Basement", "Attic", "Closet", "Office / study", "Backyard", "Storage room", "Stairs"];

/** A stable key for a room the owner added, e.g. "Dining room" becomes "custom-dining-room". */
export function customRoomKey(label: string, taken: string[]) {
  const base = `custom-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "room"}`;
  let key = base;
  for (let n = 2; taken.includes(key); n++) key = `${base}-${n}`;
  return key;
}
export const isCustomRoom = (room: string) => /^custom-[a-z0-9-]{1,48}$/.test(room);

/**
 * The rooms of one lease: the unit's default rooms plus any the owner added.
 * "lease": once move-in photos exist, default rooms the owner skipped are left out (used for comparing and on the tenant's phone).
 * "edit": every default room, so missing ones can still be photographed.
 */
export function leaseRooms(defaults: RoomSlot[], photos: { room: string; roomLabel: string; phase: string }[], mode: "lease" | "edit" = "lease"): RoomSlot[] {
  const extras: RoomSlot[] = [];
  for (const p of photos) if (!defaults.some((d) => d.room === p.room) && !extras.some((e) => e.room === p.room)) extras.push({ room: p.room, label: p.roomLabel });
  const hasMoveIn = photos.some((p) => p.phase === "move_in");
  const base = mode === "edit" || !hasMoveIn ? defaults : defaults.filter((d) => photos.some((p) => p.room === d.room));
  return [...base, ...extras];
}

/** The checklist of rooms to photograph, from the unit's type and size. */
export function roomsForUnit(unit: { unitType: string; bedrooms: number | null; bathrooms: number | null }): RoomSlot[] {
  if (unit.unitType === "shop") {
    return [
      { room: "storefront", label: "Storefront", scene: "storefront" },
      { room: "floor", label: "Sales floor", scene: "shopfloor" },
      { room: "restroom", label: "Restroom", scene: "bathroom" },
    ];
  }
  if (unit.unitType === "office") {
    return [
      { room: "floor", label: "Office floor", scene: "shopfloor" },
      { room: "restroom", label: "Restroom", scene: "bathroom" },
    ];
  }
  const beds = Math.max(1, Math.min(unit.bedrooms ?? 1, 2));
  const baths = Math.max(1, Math.min(Math.floor(unit.bathrooms ?? 1), 1));
  return [
    { room: "living", label: "Living room", scene: "living" },
    { room: "kitchen", label: "Kitchen", scene: "kitchen" },
    ...Array.from({ length: beds }, (_, i) => ({ room: `bedroom-${i + 1}`, label: beds > 1 ? `Bedroom ${i + 1}` : "Bedroom", scene: "bedroom" as const })),
    ...Array.from({ length: baths }, (_, i) => ({ room: `bathroom-${i + 1}`, label: "Bathroom", scene: "bathroom" as const })),
  ];
}

/** Demo photos. Only the first room of each kind gets the damaged "after" photo; the rest come back clean. */
export function samplePhoto(slots: RoomSlot[], room: string, phase: "move_in" | "move_out") {
  const slot = slots.find((s) => s.room === room);
  if (!slot?.scene) return null;
  const first = slots.find((s) => s.scene === slot.scene)?.room === room;
  return `/demo/rooms/${slot.scene}-${phase === "move_out" && first ? "after" : "before"}.jpg`;
}

export type SampleFinding = { label: string; description: string; kind: "damage" | "wear"; severity: "minor" | "moderate" | "major"; costCents: number; confidence: number };

/**
 * What the demo "after" photos really show. Used when no Claude API key is set,
 * so the demo still produces an honest damage list for the sample photos.
 */
export const SAMPLE_FINDINGS: Record<Scene, SampleFinding[]> = {
  living: [
    { label: "Hole in drywall", description: "Fist-sized hole with cracks in the wall above the sofa. Not in the move-in photo.", kind: "damage", severity: "major", costCents: 35_000, confidence: 96 },
    { label: "Stain on area rug", description: "Large dark stain on the rug in front of the coffee table.", kind: "damage", severity: "moderate", costCents: 18_000, confidence: 90 },
    { label: "Light scuffs on wall", description: "Faint scuff marks near the plant, typical of daily use.", kind: "wear", severity: "minor", costCents: 0, confidence: 78 },
  ],
  kitchen: [
    { label: "Cabinet door off its hinge", description: "Lower cabinet door right of the sink is hanging loose.", kind: "damage", severity: "moderate", costCents: 22_000, confidence: 95 },
    { label: "Burn marks on countertop", description: "Two scorch marks on the counter by the sink, likely from hot pans.", kind: "damage", severity: "major", costCents: 45_000, confidence: 88 },
    { label: "Fine scratches on floor tiles", description: "Light scratches near the cabinets from normal foot traffic.", kind: "wear", severity: "minor", costCents: 0, confidence: 70 },
  ],
  bedroom: [
    { label: "Carpet stain", description: "Large stain on the carpet near the window.", kind: "damage", severity: "moderate", costCents: 20_000, confidence: 92 },
    { label: "Cracked window pane", description: "Crack across the upper left pane of the window.", kind: "damage", severity: "major", costCents: 38_000, confidence: 89 },
    { label: "Nail holes from pictures", description: "Three small nail holes where a picture hung. Normal wear in most states.", kind: "wear", severity: "minor", costCents: 0, confidence: 85 },
  ],
  bathroom: [
    { label: "Cracked mirror", description: "Crack running across the vanity mirror.", kind: "damage", severity: "moderate", costCents: 16_000, confidence: 93 },
    { label: "Cracked floor tile", description: "Floor tile in front of the tub is cracked.", kind: "damage", severity: "moderate", costCents: 24_000, confidence: 87 },
    { label: "Scuffs on vanity", description: "Light marks on the vanity cabinet from everyday use.", kind: "wear", severity: "minor", costCents: 0, confidence: 72 },
  ],
  shopfloor: [
    { label: "Broken display shelf", description: "Middle shelf on the center unit has collapsed.", kind: "damage", severity: "moderate", costCents: 14_000, confidence: 94 },
    { label: "Gouge in wood floor", description: "Deep gouge in the floor in front of the shelves, likely from dragging fixtures.", kind: "damage", severity: "major", costCents: 52_000, confidence: 90 },
    { label: "Floor stain", description: "Dark stain near the right wall.", kind: "damage", severity: "minor", costCents: 9_000, confidence: 80 },
    { label: "Scuffs on wall", description: "Light scuffs beside the shelving.", kind: "wear", severity: "minor", costCents: 0, confidence: 74 },
  ],
  storefront: [
    { label: "Cracked storefront glass", description: "Crack across the right display window.", kind: "damage", severity: "major", costCents: 120_000, confidence: 95 },
    { label: "Faded sign", description: "Sign paint has faded in the sun. Normal wear.", kind: "wear", severity: "minor", costCents: 0, confidence: 76 },
  ],
};

export const REPORT_STATUS: Record<string, { label: string; tone: "gray" | "blue" | "amber" | "green" | "red" | "brand" }> = {
  collecting: { label: "Taking photos", tone: "gray" },
  compared: { label: "Owner reviewing", tone: "brand" },
  sent: { label: "Waiting for tenant", tone: "blue" },
  approved: { label: "Approved · awaiting payment", tone: "amber" },
  disputed: { label: "Disputed", tone: "red" },
  settled: { label: "Settled", tone: "green" },
};
