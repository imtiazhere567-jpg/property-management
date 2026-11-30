"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, Plus, RefreshCw, Sparkles, Trash2, X } from "lucide-react";
import { EXTRA_ROOMS, customRoomKey, type RoomSlot } from "@/lib/condition";
import { Select } from "@/components/select";
import { buttonClass, cx, inputClass } from "@/components/ui";

export type RoomPhoto = { room: string; label?: string; url: string; source: "sample" | "upload" | "camera" };

/** Shrinks a photo in the browser so it uploads fast and fits the database (max 1280 px, JPEG). */
export async function resizeImage(file: Blob, max = 1280): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.8);
}

/**
 * One tile per room: shows the photo, or lets you upload one, take one live with the camera, or use the demo photo.
 * `before` shows the matching move-in photo next to each slot (for move-out).
 */
export function RoomPhotoGrid({
  slots,
  photos,
  onSet,
  onRemove,
  onSamples,
  before,
  busyRoom,
  disabled,
  sampleLabel = "Use demo photos",
  addRooms = false,
  removeRooms = "none",
}: {
  slots: RoomSlot[];
  photos: RoomPhoto[];
  onSet: (room: string, url: string, source: "upload" | "camera", label: string) => void;
  onRemove?: (room: string) => void;
  onSamples?: (slots: RoomSlot[]) => void;
  before?: RoomPhoto[];
  busyRoom?: string | null;
  disabled?: boolean;
  sampleLabel?: string;
  /** Show the "Add a room" tile (pick from a list or type a name). */
  addRooms?: boolean;
  /** Which rooms without a photo can be taken off the list: every room, or only ones added here. */
  removeRooms?: "none" | "all" | "added";
}) {
  const [cameraFor, setCameraFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<RoomSlot[]>([]);
  const [hidden, setHidden] = useState<string[]>([]);
  const all = [...slots.filter((s) => !hidden.includes(s.room)), ...added.filter((a) => !slots.some((s) => s.room === a.room) && !hidden.includes(a.room))];
  const done = all.filter((s) => photos.some((p) => p.room === s.room)).length;
  const labelOf = (room: string) => all.find((s) => s.room === room)?.label ?? room;
  const sampleable = all.filter((s) => s.scene && !photos.some((p) => p.room === s.room));

  const pick = async (room: string, file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      onSet(room, await resizeImage(file), "upload", labelOf(room));
    } catch {
      setError("That file couldn't be read as an image.");
    }
  };
  const canDrop = (room: string) => removeRooms === "all" || (removeRooms === "added" && added.some((a) => a.room === room) && !slots.some((s) => s.room === room));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-espresso-600"><b className="text-espresso-900">{done} of {all.length}</b> rooms photographed</p>
        {onSamples && sampleable.length > 0 && (
          <button type="button" disabled={disabled} onClick={() => onSamples(all)} className={buttonClass("secondary", "sm")}>
            <Sparkles size={15} aria-hidden="true" /> {sampleLabel}
          </button>
        )}
      </div>
      {error && <p role="alert" className="text-sm font-semibold text-st-red">{error}</p>}
      <ul className={cx("grid gap-3", before ? "md:grid-cols-2" : "grid-cols-2 md:grid-cols-3")}>
        {all.map((s) => {
          const photo = photos.find((p) => p.room === s.room);
          const was = before?.find((p) => p.room === s.room);
          const busy = busyRoom === s.room;
          return (
            <li key={s.room} className="rounded-2xl border border-sand-200 bg-white p-2.5">
              <div className="mb-2 flex min-h-7 items-center justify-between gap-2 px-0.5">
                <span className="truncate text-sm font-bold">{s.label}</span>
                {photo ? (
                  <span className="text-[11px] font-semibold text-st-green">{photo.source === "camera" ? "Live photo" : photo.source === "sample" ? "Demo photo" : "Uploaded"}</span>
                ) : (
                  !disabled && canDrop(s.room) && (
                    <button type="button" onClick={() => { setHidden((h) => [...h, s.room]); setAdded((a) => a.filter((x) => x.room !== s.room)); }} aria-label={`Remove ${s.label} from the list`} title="Not in this property" className="grid size-7 place-items-center rounded-lg text-espresso-500 hover:bg-sand-100 hover:text-espresso-900">
                      <X size={15} aria-hidden="true" />
                    </button>
                  )
                )}
              </div>
              <div className={cx("grid gap-2", before && "grid-cols-2")}>
                {before && (
                  <figure className="m-0">
                    {was ? <img src={was.url} alt={`${s.label} at move-in`} className="aspect-[4/3] w-full rounded-xl object-cover" /> : <div className="grid aspect-[4/3] place-items-center rounded-xl bg-sand-100 text-xs text-espresso-500">No move-in photo</div>}
                    <figcaption className="mt-1 text-center text-[11px] font-semibold text-espresso-500">Move-in</figcaption>
                  </figure>
                )}
                <figure className="m-0">
                  {photo ? (
                    <div className="group relative">
                      <img src={photo.url} alt={`${s.label}${before ? " at move-out" : ""}`} className={cx("aspect-[4/3] w-full rounded-xl object-cover", busy && "opacity-50")} />
                      {!disabled && onRemove && (
                        <button type="button" onClick={() => onRemove(s.room)} aria-label={`Remove ${s.label} photo`} className="absolute top-1.5 right-1.5 grid size-8 place-items-center rounded-lg bg-white/90 text-espresso-900 shadow hover:bg-white">
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className={cx("flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-sand-300 bg-sand-50 p-2", busy && "opacity-50")}>
                      <label className={cx(buttonClass("secondary", "sm", "w-full max-w-[150px] cursor-pointer"), disabled && "pointer-events-none opacity-50")}>
                        <ImagePlus size={15} aria-hidden="true" /> Upload
                        <input type="file" accept="image/*" className="sr-only" disabled={disabled} onChange={(e) => { pick(s.room, e.target.files?.[0]); e.target.value = ""; }} />
                      </label>
                      <button type="button" disabled={disabled} onClick={() => setCameraFor(s.room)} className={buttonClass("dark", "sm", "w-full max-w-[150px]")}>
                        <Camera size={15} aria-hidden="true" /> Take live
                      </button>
                    </div>
                  )}
                  {before && <figcaption className="mt-1 text-center text-[11px] font-semibold text-espresso-500">Move-out</figcaption>}
                </figure>
              </div>
            </li>
          );
        })}
        {addRooms && (
          <li>
            <AddRoomTile
              disabled={disabled}
              taken={[...slots, ...added].map((s) => s.room)}
              labels={all.map((s) => s.label)}
              onAdd={(slot) => {
                setAdded((a) => [...a, slot]);
                setHidden((h) => h.filter((r) => r !== slot.room));
              }}
            />
          </li>
        )}
      </ul>
      {hidden.length > 0 && (
        <p className="text-[13px] text-espresso-500">
          Removed: {hidden.map((r) => [...slots, ...added].find((s) => s.room === r)?.label ?? r).join(", ")}.{" "}
          <button type="button" onClick={() => setHidden([])} className="font-semibold text-terracotta-700 hover:underline">Bring back</button>
        </p>
      )}
      {cameraFor && (
        <CameraDialog
          label={labelOf(cameraFor)}
          onClose={() => setCameraFor(null)}
          onShot={(url) => {
            onSet(cameraFor, url, "camera", labelOf(cameraFor));
            setCameraFor(null);
          }}
        />
      )}
    </div>
  );
}

const OTHER = "__other";

/** Adds a room to the list: pick a common one, or choose "Other" and type its name. Then upload or take its photo. */
function AddRoomTile({ taken, labels, onAdd, disabled }: { taken: string[]; labels: string[]; onAdd: (slot: RoomSlot) => void; disabled?: boolean }) {
  const [choice, setChoice] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const add = () => {
    let label = (choice === OTHER ? name : choice).trim().replace(/\s+/g, " ").slice(0, 40);
    if (!label) return setError(choice === OTHER ? "Type the room's name." : "Choose a room.");
    // "Bedroom" twice becomes "Bedroom 2".
    const lower = labels.map((l) => l.toLowerCase());
    if (lower.includes(label.toLowerCase())) {
      let n = 2;
      while (lower.includes(`${label} ${n}`.toLowerCase())) n++;
      label = `${label} ${n}`;
    }
    onAdd({ room: customRoomKey(label, taken), label });
    setChoice("");
    setName("");
    setError(null);
  };
  return (
    <div className="flex h-full min-h-[200px] flex-col justify-center gap-2 rounded-2xl border-2 border-dashed border-terracotta-300 bg-terracotta-50/40 p-3">
      <p className="flex items-center gap-1.5 text-sm font-bold text-espresso-900"><Plus size={15} aria-hidden="true" /> Add a room</p>
      <Select
        aria-label="Room to add"
        value={choice}
        onChange={(v) => { setChoice(v); setError(null); }}
        placeholder="Choose a room…"
        searchable
        searchPlaceholder="Search rooms"
        disabled={disabled}
        options={[...EXTRA_ROOMS.map((r) => ({ value: r, label: r })), { value: OTHER, label: "Other…", description: "type the name yourself" }]}
      />
      {choice === OTHER && (
        <input
          aria-label="Room name"
          value={name}
          maxLength={40}
          autoFocus
          onChange={(e) => { setName(e.target.value); setError(null); }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          placeholder="e.g. Sunroom, Guest bathroom"
          className={inputClass}
        />
      )}
      {error && <p role="alert" className="text-xs font-semibold text-st-red">{error}</p>}
      <button type="button" disabled={disabled || !choice} onClick={add} className={buttonClass("primary", "sm")}>
        <Plus size={15} aria-hidden="true" /> Add room
      </button>
      <p className="text-[11.5px] text-espresso-500">Then upload its photo or take it live.</p>
    </div>
  );
}

/** Live camera: the phone's back camera, or the laptop webcam. */
function CameraDialog({ label, onShot, onClose }: { label: string; onShot: (url: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 } }, audio: false });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        if (video.current) {
          video.current.srcObject = stream;
          await video.current.play();
        }
      } catch {
        setError("The camera isn't available. Allow camera access in your browser, or upload a photo instead.");
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [facing]);

  const shoot = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const scale = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    onShot(c.toDataURL("image/jpeg", 0.8));
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={`Take a photo of the ${label}`} className="fixed inset-0 z-[70] grid place-items-center bg-espresso-900/80 p-4">
      <div className="w-full max-w-[720px] overflow-hidden rounded-[24px] bg-espresso-900 text-white">
        <div className="flex items-center justify-between px-5 py-3.5">
          <p className="font-display font-bold">{label}: live photo</p>
          <button type="button" onClick={onClose} aria-label="Close camera" className="grid size-9 place-items-center rounded-lg hover:bg-white/10"><X size={18} /></button>
        </div>
        {error ? (
          <p className="px-5 pb-8 text-sm text-sand-300">{error}</p>
        ) : (
          <video ref={video} playsInline muted className="aspect-[4/3] w-full bg-black object-cover" />
        )}
        <div className="flex items-center justify-center gap-4 px-5 py-4">
          <button type="button" onClick={() => setFacing(facing === "environment" ? "user" : "environment")} aria-label="Switch camera" className="grid size-11 place-items-center rounded-full bg-white/10 hover:bg-white/15"><RefreshCw size={18} /></button>
          <button type="button" disabled={!!error} onClick={shoot} aria-label="Take photo" className="grid size-16 place-items-center rounded-full border-4 border-white bg-terracotta-500 disabled:opacity-40" />
          <span className="size-11" />
        </div>
      </div>
    </div>
  );
}
