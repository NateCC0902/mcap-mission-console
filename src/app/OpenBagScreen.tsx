import { useEffect, useRef, useState } from "react";
import { useBag } from "../state/bagStore";
import { openBagFile } from "../bag/openBag";
import { loadHandle, saveHandle } from "../bag/persist";
import styles from "./OpenBagScreen.module.css";

// Minimal typings for the File System Access bits TS' lib doesn't fully cover.
interface Permissionish {
  queryPermission?: (d: { mode: "read" }) => Promise<PermissionState>;
  requestPermission?: (d: { mode: "read" }) => Promise<PermissionState>;
}
type Handle = FileSystemFileHandle & Permissionish;
const hasPicker = typeof (window as unknown as { showOpenFilePicker?: unknown }).showOpenFilePicker === "function";

export default function OpenBagScreen() {
  const status = useBag((s) => s.status);
  const error = useBag((s) => s.error);
  const fileName = useBag((s) => s.fileName);
  const inputRef = useRef<HTMLInputElement>(null);
  const [lastHandle, setLastHandle] = useState<Handle | null>(null);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    loadHandle().then((h) => setLastHandle(h as Handle | null));
  }, []);

  async function pickViaHandle() {
    try {
      const picker = (window as unknown as {
        showOpenFilePicker: (o: unknown) => Promise<Handle[]>;
      }).showOpenFilePicker;
      const [handle] = await picker({
        types: [{ description: "MCAP", accept: { "application/octet-stream": [".mcap"] } }],
      });
      await saveHandle(handle);
      void openBagFile(await handle.getFile());
    } catch (e) {
      if ((e as DOMException)?.name !== "AbortError") console.warn(e);
    }
  }

  async function reopenLast() {
    if (!lastHandle) return;
    try {
      const q = (await lastHandle.queryPermission?.({ mode: "read" })) ?? "granted";
      if (q !== "granted") {
        const r = (await lastHandle.requestPermission?.({ mode: "read" })) ?? "denied";
        if (r !== "granted") return;
      }
      void openBagFile(await lastHandle.getFile());
    } catch (e) {
      console.warn(e);
    }
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.items?.[0]?.getAsFile() ?? e.dataTransfer.files?.[0];
    if (file) void openBagFile(file);
  }

  return (
    <div className={styles.screen}>
      <div className={styles.card}>
        <svg width={56} height={56} viewBox="0 0 38 38" aria-hidden>
          <path d="M19 2 L34 10.5 L34 27.5 L19 36 L4 27.5 L4 10.5 Z" fill="none" stroke="#22d3ee" strokeWidth={1.4} opacity={0.55} />
          <path d="M19 6 L30 12.5 L30 25.5 L19 32 L8 25.5 L8 12.5 Z" fill="rgba(34,211,238,0.07)" stroke="#2dd4bf" strokeWidth={1} />
          <path d="M11 24 Q19 14 27 24" fill="none" stroke="#22d3ee" strokeWidth={1.6} />
          <circle cx="19" cy="22" r="2" fill="#22d3ee" />
        </svg>
        <h1 className={styles.title}>
          NCKU <span className={styles.usv}>USV</span> Sensor Console
        </h1>
        <p className={styles.lead}>
          Open a local rosbag2 <strong>.mcap</strong> recording to replay it as a mission console.
          Everything runs in your browser — the file is read lazily through its index and never
          uploaded.
        </p>

        {status === "opening" ? (
          <div className={styles.opening}>
            <span className={styles.spinner} />
            Opening {fileName}…
          </div>
        ) : (
          <>
            <div
              className={`${styles.dropzone} ${dragOver ? styles.dropActive : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              onClick={() => (hasPicker ? pickViaHandle() : inputRef.current?.click())}
            >
              <div className={styles.dropTitle}>Drop an .mcap here</div>
              <div className={styles.dropSub}>or click to browse</div>
            </div>

            <div className={styles.actions}>
              {hasPicker ? (
                <button className={styles.primary} onClick={pickViaHandle}>
                  Open .mcap
                </button>
              ) : (
                <button className={styles.primary} onClick={() => inputRef.current?.click()}>
                  Open .mcap
                </button>
              )}
              {lastHandle && (
                <button className={styles.secondary} onClick={reopenLast}>
                  Reopen last bag
                </button>
              )}
            </div>

            <input
              ref={inputRef}
              type="file"
              accept=".mcap"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void openBagFile(f);
              }}
            />

            {!hasPicker && (
              <p className={styles.note}>
                For reload-persistence and the native file picker, use a Chromium browser
                (Chrome / Edge / Arc / Brave). Drag-drop works everywhere.
              </p>
            )}
            {error && <div className={styles.error}>{error}</div>}
          </>
        )}
      </div>
    </div>
  );
}
