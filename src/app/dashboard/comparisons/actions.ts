"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { conditionPhotos } from "@/db/schema";
import {
  addItem,
  deleteItem,
  removePhoto,
  runComparison,
  savePhoto,
  sendReport,
  startReport,
  updateItem,
  applySamplePhotos,
} from "@/lib/server/condition";
import { requireOwner } from "@/lib/server/session";

type Result = { ok: true; message?: string; id?: string } | { ok: false; error: string };

async function run(fn: () => Promise<string | void>, message?: string): Promise<Result> {
  try {
    const id = await fn();
    revalidatePath("/dashboard", "layout");
    return { ok: true, message, id: id ?? undefined };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function savePhotoAction(leaseId: string, phase: "move_in" | "move_out", room: string, url: string, source: "upload" | "camera", label?: string): Promise<Result> {
  await requireOwner();
  return run(async () => savePhoto(await getDb(), { leaseId, phase, room, label, url, source }));
}

export async function removeRoomPhotoAction(leaseId: string, phase: "move_in" | "move_out", room: string): Promise<Result> {
  await requireOwner();
  return run(async () => {
    const db = await getDb();
    const rows = await db.select({ id: conditionPhotos.id }).from(conditionPhotos).where(and(eq(conditionPhotos.leaseId, leaseId), eq(conditionPhotos.phase, phase), eq(conditionPhotos.room, room)));
    for (const r of rows) await removePhoto(db, r.id);
  });
}

export async function applySamplePhotosAction(leaseId: string, phase: "move_in" | "move_out"): Promise<Result> {
  await requireOwner();
  return run(async () => applySamplePhotos(await getDb(), leaseId, phase), "Demo photos added.");
}

export async function startReportAction(leaseId: string): Promise<Result> {
  const user = await requireOwner();
  return run(async () => startReport(await getDb(), leaseId, user.id));
}

export async function runComparisonAction(reportId: string): Promise<Result> {
  const user = await requireOwner();
  return run(async () => {
    await runComparison(await getDb(), reportId, user.id);
  }, "Photos compared.");
}

export async function updateItemAction(itemId: string, patch: { costCents?: number; include?: boolean; kind?: "damage" | "wear" }): Promise<Result> {
  await requireOwner();
  return run(async () => updateItem(await getDb(), itemId, patch));
}

export async function addItemAction(reportId: string, input: { room: string; label: string; description: string; costCents: number }): Promise<Result> {
  await requireOwner();
  if (!input.label.trim()) return { ok: false, error: "Describe the damage." };
  if (!Number.isFinite(input.costCents) || input.costCents < 0) return { ok: false, error: "Enter a repair cost." };
  return run(async () => addItem(await getDb(), reportId, { ...input, label: input.label.trim().slice(0, 80), description: input.description.trim().slice(0, 300) }));
}

export async function deleteItemAction(itemId: string): Promise<Result> {
  await requireOwner();
  return run(async () => deleteItem(await getDb(), itemId));
}

export async function sendReportAction(reportId: string): Promise<Result> {
  const user = await requireOwner();
  return run(async () => sendReport(await getDb(), reportId, user.id), "Sent to the tenant's phone by SMS, WhatsApp and email.");
}
