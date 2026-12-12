/** Local composer for targeted packs and a host's consent-required course. */
import { useEffect, useRef, useState } from "react";
import { RecipientChoices } from "../GagOGramRecipients";
import { parsePublicRoom } from "../publicLobby";
import { skipMeshVoice } from "../scoreMeshTopology";
import { sameCourseRequirement, type CourseRequirement } from "../roomPackRequirement";
import type { PackRoomProps } from "./RoomPackControls";
import { parsePackLink } from "./downloadPolicy";
import { packEnabled, savedPacks, watchPackLibrary, type SavedPack } from "./library";
import { readPackFile, type LoadedBundle } from "./readPack";
import { roomPackLimit, type OfferSource } from "./roomWire";
import { courseGame, presetConfiguration } from "./geoCourse";

type Mode = "pack" | "course";
interface CourseChoice {
  packId: string;
  courseId: string;
  name: string;
  preset?: true;
}

function courseChoices(bundle: LoadedBundle): CourseChoice[] {
  return bundle.members.flatMap(({ pack }) => {
    const courses: CourseChoice[] = (pack.geography?.courses ?? []).map(({ id, name }) => ({
      packId: pack.id,
      courseId: id,
      name,
    }));
    if (pack.settings && !courses.length)
      courses.push({
        packId: pack.id,
        courseId: "pack-preset",
        name: pack.name + " · Gameplay preset",
        preset: true,
      });
    return courses;
  });
}
function isPlayable(bundle: LoadedBundle, course: CourseChoice): boolean {
  return course.preset
    ? !!presetConfiguration(bundle.members, course.packId)
    : courseGame(bundle.members, course.packId, course.courseId) !== undefined;
}

export function OfferDialog({
  state,
  self,
  bus,
  send,
  close,
}: PackRoomProps & { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<Mode>("pack");
  const [rows, setRows] = useState<SavedPack[]>([]);
  const [record, setRecord] = useState<SavedPack>();
  const [bundle, setBundle] = useState<LoadedBundle>();
  const [recipient, setRecipient] = useState<string>();
  const [course, setCourse] = useState<CourseChoice>();
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const peers = state.players.filter((p) => p.id !== self && !p.spectator && p.supportsGagConsent);
  const host =
    state.hostId === self &&
    state.phase === "lobby" &&
    !parsePublicRoom(state.code) &&
    !skipMeshVoice(state.code, false);

  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    function refresh(): void {
      void savedPacks().then(
        (packs) => {
          const enabled = packs.filter(packEnabled);
          setRows(enabled);
          setRecord((current) =>
            enabled.some((pack) => pack.hash === current?.hash) ? current : undefined,
          );
        },
        () => {
          setNote("Couldn’t open saved packs.");
        },
      );
    }
    refresh();
    const release = watchPackLibrary(refresh);
    return () => {
      release();
      el?.close();
    };
  }, []);

  async function select(item: SavedPack): Promise<void> {
    setRecord(item);
    setCourse(undefined);
    setBundle(undefined);
    setBusy(true);
    try {
      setBundle(await readPackFile(item.file));
    } catch {
      setNote("This saved pack could not be validated.");
    } finally {
      setBusy(false);
    }
  }

  function requireCourse() {
    if (!host || !bundle || !record || !course || !isPlayable(bundle, course))
      throw Error("Select a playable course in a saved pack first.");
    const requirement: CourseRequirement = {
      hash: bundle.fingerprint,
      packId: course.packId,
      courseId: course.courseId,
      title: course.name,
      ...(course.preset ? { preset: true } : {}),
    };
    const alreadyRequired = sameCourseRequirement(state.courseRequirement, requirement);
    if (!alreadyRequired) send({ kind: "ready", ready: false, coursePack: requirement });
    else if (!state.courseReceipts?.[self])
      send({
        kind: "ready",
        ready: false,
        courseReceipt: { hash: requirement.hash, accepted: true },
      });
    return requirement;
  }

  function sendCourse(source: OfferSource): void {
    const requirement = requireCourse();
    const current = state.courseRequirement;
    const matching = sameCourseRequirement(current, requirement);
    const pending = peers.filter((p) => !matching || state.courseReceipts?.[p.id] !== true);
    const count = pending.filter(({ id }) =>
      bus.offer(
        id,
        {
          label: requirement.title,
          hash: requirement.hash,
          purpose: "course",
          source,
        },
        "bytes" in source ? record?.file : undefined,
      ),
    ).length;
    setNote(
      pending.length
        ? `Offered to ${count.toString()} of ${pending.length.toString()} waiting players.`
        : "Required for this room.",
    );
  }
  function sendOptional(source: OfferSource, target: string): void {
    const ok = bus.offer(
      target,
      {
        label: record?.name ?? "Downloadable pack",
        ...(record ? { hash: record.hash } : {}),
        purpose: mode,
        source,
      },
      "bytes" in source ? record?.file : undefined,
    );
    setNote(
      ok
        ? "Offer sent. Nothing transfers until they accept."
        : "Couldn’t send the offer. Make sure the other player is connected.",
    );
  }
  function submit(): void {
    if (busy) return;
    try {
      const source = resolveSource(link, record);
      if (!source) throw Error("Pick a saved pack or paste its verified download link.");
      if (mode === "course") sendCourse(source);
      else {
        if (!recipient) throw Error("Choose a player.");
        sendOptional(source, recipient);
      }
    } catch (error) {
      setNote(error instanceof Error ? error.message : "Couldn’t send pack.");
    }
  }

  return (
    <dialog
      ref={ref}
      aria-label="Share a pack"
      className="room-pack-dialog"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <header>
        <h2>Share a pack</h2>
        <button type="button" aria-label="Close" onClick={close}>
          ×
        </button>
      </header>
      <div className="room-pack-options">
        <button
          type="button"
          aria-pressed={mode === "pack"}
          onClick={() => {
            setMode("pack");
          }}
        >
          Pack
        </button>
        {host && (
          <button
            type="button"
            aria-pressed={mode === "course"}
            onClick={() => {
              setMode("course");
            }}
          >
            Required course
          </button>
        )}
      </div>
      <div className="room-pack-list" role="group" aria-label="Saved pack choices">
        {rows.map((item) => (
          <button
            key={item.hash}
            type="button"
            disabled={busy}
            aria-pressed={record?.hash === item.hash}
            onClick={() => {
              void select(item);
            }}
          >
            {item.name}
          </button>
        ))}
        {!rows.length && (
          <a
            href={import.meta.env.BASE_URL + "creator-packs.html"}
            target="_blank"
            rel="noreferrer"
          >
            Open Creator Packs
          </a>
        )}
      </div>
      <label>
        Or paste a Gopher download link
        <input
          value={link}
          spellCheck={false}
          onChange={(event) => {
            setLink(event.currentTarget.value);
          }}
        />
      </label>
      {mode === "course" ? (
        <div className="room-pack-list" role="group" aria-label="Playable courses">
          {bundle &&
            courseChoices(bundle).map((item) => (
              <button
                type="button"
                key={item.packId + "/" + item.courseId}
                aria-pressed={
                  course === item ||
                  (course?.packId === item.packId && course.courseId === item.courseId)
                }
                onClick={() => {
                  setCourse(item);
                }}
              >
                {item.name}
              </button>
            ))}
        </div>
      ) : (
        <RecipientChoices targets={peers} selected={recipient} onChoose={setRecipient} />
      )}
      {note && <small role="status">{note}</small>}
      <button type="button" className="room-pack-send" onClick={submit} disabled={busy}>
        {mode === "course" ? "Require course & offer pack" : "Send offer"}
      </button>
    </dialog>
  );
}

function sourceFromLink(link: string): OfferSource {
  const claim = parsePackLink(new URL(link, location.href).hash);
  if (!claim || !("url" in claim)) throw Error("Use a Gopher link containing a download URL.");
  return claim;
}
function resolveSource(link: string, record: SavedPack | undefined): OfferSource | undefined {
  if (link.trim()) return sourceFromLink(link);
  if (record?.download) return record.download;
  if (record?.source === "download") throw Error("Paste the original download link for this pack.");
  if (record && record.file.size <= roomPackLimit) return { bytes: record.file.size };
  if (record) throw Error("For packs above 8 MiB, share a download link.");
  return undefined;
}
