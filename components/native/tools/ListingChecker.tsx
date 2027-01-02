"use client";

// The visual check judges composition, not megapixels: a 12 MP phone photo
// goes up as a ~1600px JPEG, which is faster to upload and well inside the
// vision model's input budget.
async function downscaleForCheck(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 900_000) return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    if (scale >= 1) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

// The site's own data lines; analytics must never break the tool.
// trackEvent is the one helper and the one table: it appends to the visit
// record and posts { name, path, props } to /api/_site/events, whose
// handler stores props under their own key — the old flat spread
// ({ name, ...props }) had every prop dropped on the floor.
function fireToolEvent(name: string, props: Record<string, unknown> = {}) {
  try {
    trackEvent(name, props);
  } catch {
    /* ignore */
  }
}

// The site's one tool card, ported from the approved first-screen comp
// (.shipsite/plan/approved-drafts/home.html). Three jobs share the card:
//  - technical-check: pure, in this browser (lib/rules.ts), instant;
//  - visual-check: one metered POST to /api/check/visual (the Worker);
//  - resize-export: a canvas resize in this browser, free download.
// Every word comes from lib/ui-strings.ts via the `t` prop; this file never
// imports lib/site-config or page content.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import limits from "@/lib/review-plans.json";
import {
  PLATFORMS,
  presetFor,
  checkListing,
  resizeTargetFor,
  resizeCapFor,
  resizePhotoWithPng,
  readPhoto,
  type ListingReport,
  type PhotoMeta,
  type PlatformPreset,
  type ResizeResult,
  type RuleRow,
} from "@/lib/rules";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";
import { startAttempt, completeTask, failTask, endToolJob } from "@/lib/tool-jobs";
import { RULEBOOK_VERSION } from "@/lib/rules";
import CoverReview from "./CoverReview";
import { forUploader, type EbayUploader } from "@/lib/rules";
import PhotoMeasurements from "./PhotoMeasurements";
import { trackEvent } from "@/lib/track";

type PhotoEntry = { order?: number; file: File; meta: PhotoMeta; example?: boolean };
type WorkPhoto = { file: File; meta: PhotoMeta | null; example?: boolean };

type VisualFinding = {
  rule?: string;
  verdict?: string;
  requirement?: string;
  verified_on?: string;
  note?: string;
};
type VisualResponse = {
  findings?: VisualFinding[];
  usage?: { remaining_today?: number; tier?: string; per_month?: number };
  detail?: string;
  code?: string;
  error?: string;
};
type VisualState =
  | { status: "idle" }
  | { status: "busy"; late: boolean }
  | { status: "done"; findings: VisualFinding[] }
  | { status: "error"; message: string };
type ResizeState =
  | { status: "idle" }
  | { status: "busy" }
  | { status: "done"; result: ResizeResult; png: ResizeResult; fromW: number; fromH: number; target: number }
  | { status: "error"; message: string };

/** Budget for the client-side downscale before the check sends the original
 * file instead: in a fresh/headless context the canvas preprocess can stall
 * forever, while the server answers the original in seconds. */
const PREPROCESS_BUDGET_MS = 9000;
/** Hard stop for the upload itself: past this the tool shows a timeout error
 * instead of spinning without an answer. */
const UPLOAD_BUDGET_MS = 75000;

/** Resolve with p's value when it settles within ms; with fallback() when it
 * stalls past the budget or rejects. Both branches of p are handled here, so
 * a promise that settles late can never surface as an unhandled rejection. */
function settleBy<T>(p: Promise<T>, ms: number, fallback: () => T): Promise<T> {
  return new Promise<T>((resolve) => {
    let done = false;
    let timer = 0;
    const finish = (value: () => T) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      resolve(value());
    };
    timer = window.setTimeout(() => finish(fallback), ms);
    p.then(
      (v) => finish(() => v),
      () => finish(fallback),
    );
  });
}

/** KB/MB as the report's meta line writes it. */
function sizeOf(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** The formats line for the dropzone sub, from the formats rule's allowed list. */
function fmtNames(preset: PlatformPreset): string {
  const r = preset.tech.find((x) => x.id === "formats");
  const allowed = (r?.params.allowed as string[] | undefined) ?? ["jpg", "png", "heic", "webp"];
  const seen: string[] = [];
  for (const ext of allowed) {
    const name = ext === "jpeg" || ext === "jpg" ? "JPG" : ext.toUpperCase();
    if (!seen.includes(name)) seen.push(name);
    if (seen.length >= 4) break;
  }
  return seen.join(", ");
}

/** The per-listing photo cap, from the max-count rule's params. */
function maxPhotosOf(preset: PlatformPreset): number {
  const r = preset.tech.find((x) => x.id === "max-count");
  const v = r?.params.maxPhotos;
  return typeof v === "number" ? v : 5;
}

export default function ListingChecker({ t, measureFirst = false }: { t: UiStrings; measureFirst?: boolean }) {
  const [marketplace, setMarketplace] = useState(PLATFORMS[0]?.id ?? "eBay");
  const [uploader, setUploader] = useState<EbayUploader>("unknown");
  const preset: PlatformPreset = useMemo(() => forUploader(presetFor(marketplace), uploader), [marketplace, uploader]);
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("platform");
    if (requested && PLATFORMS.some(p => p.id === requested)) setMarketplace(requested);
  }, []);
  const selection = useRef(0);
  const attempt = useRef("");
  const done = useRef(false);
  const counts = useRef(new Set<string>());
  const emit = useCallback((name: string, context: string) => {
    const key = marketplace + ":" + name + ":" + context;
    if (!attempt.current || counts.current.has(key)) return;
    counts.current.add(key);
    fireToolEvent(name, { tool: "cover-preview", preset: marketplace, variant: context, rules: RULEBOOK_VERSION });
  }, [marketplace]);

  const [photos, setPhotos] = useState<PhotoEntry[]>([]);
  const [phase, setPhase] = useState<"arrival" | "ready" | "working" | "checked">("arrival");
  const [stage, setStage] = useState("");
  const [pct, setPct] = useState(0);
  const [report, setReport] = useState<ListingReport | null>(null);
  const [note, setNote] = useState("");

  const [work, setWork] = useState<WorkPhoto | null>(null);
  const [visual, setVisual] = useState<VisualState>({ status: "idle" });
  // The last usage numbers a server response actually reported. A failed
  // check never consumes quota and the server reports what it kept in its
  // own response, so this is only ever set from a server answer — never
  // decremented locally.
  const [meter, setMeter] = useState<{ remaining: number; tier: string; limit?: number } | null>(null);
  const [resize, setResize] = useState<ResizeState>({ status: "idle" });

  const [dragging, setDragging] = useState(false);
  const [exampleBusy, setExampleBusy] = useState("");

  const photosInput = useRef<HTMLInputElement>(null);
  const visualInput = useRef<HTMLInputElement>(null);
  const resizeInput = useRef<HTMLInputElement>(null);

  const timers = useRef<number[]>([]);

  useEffect(() => () => {
    timers.current.forEach((id) => window.clearTimeout(id));
  }, []);

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };

  useEffect(() => {
    const urls = photos.map(entry => entry.meta.url);
    return () => { for (const url of urls) URL.revokeObjectURL(url); };
  }, [photos.length ? photos.map(p => p.meta.id).sort().join("|") : ""]);

  const [pasted, setPasted] = useState(false);
  const addFiles = useCallback(async (files: File[], fromPaste = false) => {
    const list = measureFirst ? files : files.filter((f) => f.size > 0);
    if (!list.length) return;
    const revision = ++selection.current;
    setPasted(fromPaste);
    clearTimers();
    setPhase("arrival");
    attempt.current = "";
    setReport(null);
    setPhotos([]);
    setWork(null);
    setNote("Reading photos on this device…");
    const entries: PhotoEntry[] = [];
    for (const file of list) {
      entries.push({ order: entries.length, file, meta: await readPhoto(file) });
      if (revision !== selection.current) {
        entries.forEach(e => URL.revokeObjectURL(e.meta.url));
        return;
      }
    }
    clearTimers();
    done.current = false;
    counts.current.clear();
    attempt.current = !measureFirst && entries.some(e=>e.meta.readable) ? startAttempt("technical-check", false) : "";
    if (measureFirst) {
      const read = entries.filter(e => e.meta.readable).length;
      fireToolEvent(read ? "image_size_read" : "image_size_unreadable", {
        tool: "image-size", count: read, failed: entries.length - read, source: fromPaste ? "paste" : "file",
      });
    }
    setPhotos(entries);
    setVisual({ status: "idle" });
    setReport(null);
    setResize({ status: "idle" });
    setWork(entries[0]);
    setNote("");
    setPhase("ready");
  }, [measureFirst]);

  // Only handle an explicit image paste. Never read the clipboard on arrival
  // or replace an existing selection when pasting elsewhere on the page.
  useEffect(() => {
    if (!measureFirst || photos.length || phase !== "arrival" || note === "Reading photos on this device…" || exampleBusy) return;
    function onPaste(event: ClipboardEvent) {
      if (event.defaultPrevented || !event.clipboardData) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable ||
          target.closest("textarea, select, input:not([type=file]), [role=textbox], [role=dialog]"))) return;
      const images = Array.from(event.clipboardData.files).filter(file => file.type.startsWith("image/"));
      if (!images.length) return;
      event.preventDefault();
      void addFiles(images, true);
    }
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [measureFirst, photos.length, phase, note, exampleBusy, addFiles]);

  /** The real check, on entries already in hand (the primary and the sample chips share it). */
  const runCheck = useCallback(
    (entries: PhotoEntry[]) => {
      const attemptId = attempt.current;
      const startedAt = Date.now();
      clearTimers();
      setNote("");
      setPhase("working");
      setPct(8);
      const stages = [
        formatMessage(t.stageReading, { name: entries[0].meta.name }),
        t.stageResolution,
        t.stageFormat,
        t.stageSet,
        t.stageReport,
      ];
      const rows = checkListing(preset, entries.map((e) => e.meta));
      stages.forEach((label, i) => {
        timers.current.push(
          window.setTimeout(() => {
            setStage(label);
            setPct(Math.round(((i + 1) / (stages.length + 1)) * 100));
          }, 140 + i * 200),
        );
      });
      timers.current.push(
        window.setTimeout(() => {
          setReport(rows);
          setPct(100);
          setPhase("checked");
          if (!attemptId || done.current || attempt.current !== attemptId) return;
          done.current = true;
          completeTask("technical-check", attemptId, { preset: preset.id, count: entries.filter(p => p.meta.readable).length });
          endToolJob({
            tool: "technical-check",
            outcome: "success",
            lane: "device",
            fmt: "json",
            ms: Date.now() - startedAt,
            traits: {
              count: entries.length,
              megapixels:
                Math.round(
                  (entries.reduce((sum, e) => sum + (e.meta.width ?? 0) * (e.meta.height ?? 0), 0) / 1e6) * 10,
                ) / 10,
            },
          });
        }, 140 + stages.length * 200),
      );
    },
    [preset, t],
  );

  const check = useCallback(() => {
    if (phase === "working") return;
    if (!photos.length) {
      fireToolEvent("photo_prompt");
      setNote(t.noPhotosYet);
      photosInput.current?.focus();
      return;
    }
    if (measureFirst && !photos[0].example && photos.some(p => p.meta.readable)) {
      done.current = false;
      attempt.current = startAttempt("technical-check", false);
    }
    runCheck(photos);
  }, [phase, photos, runCheck, t, measureFirst]);

  const onMarketplace = (next: string) => {
    clearTimers();
    setMarketplace(next);
    if (photos.length) {
      setReport(null);
      setPhase("ready");
    }
    // The visual findings were judged against the preset that was chosen when
    // the check ran, so they must not survive a preset switch as if they were
    // about the new one — and a stale error card is not the new preset's
    // answer either. Reset to the waiting state; the next run re-judges.
    setVisual({ status: "idle" });
    setResize({ status: "idle" });
  };

  const clearPhotos = () => {
    selection.current++;
    attempt.current = "";
    setNote("");
    if (photosInput.current) photosInput.current.value = "";
    clearTimers();
    setPhotos([]);
    setReport(null);
    setWork(null);
    setVisual({ status: "idle" });
    setResize({ status: "idle" });
    setStage("");
    setPct(0);
    setPhase("arrival");
  };

  type PickedPhoto = { file: File; meta: Awaited<ReturnType<typeof readPhoto>> };
  // The photo inputs' onChange stores the read here so a press that arrives
  // while a large photo is still decoding waits for it instead of refusing.
  const pendingWork = useRef<Promise<PickedPhoto | null> | null>(null);

  const setWorkFromFile = async (file: File | undefined): Promise<PickedPhoto | null> => {
    if (!file) return null;
    const meta = await readPhoto(file);
    const next: PickedPhoto = { file, meta };
    setWork(next);
    return next;
  };

  // ---- visual check: one metered call to the Worker ----

  const runVisual = useCallback(async () => {
    let picked = work;
    if (!picked && pendingWork.current) {
      // The photo was picked but is still being read (a large photo takes a
      // moment to decode): wait for it instead of refusing, bounded by the
      // preprocessing budget so the tool can never wait forever.
      picked = await settleBy(pendingWork.current, PREPROCESS_BUDGET_MS, () => null);
    }
    if (!picked) {
      fireToolEvent("photo_prompt");
      setVisual({ status: "error", message: t.errNoPhoto });
      visualInput.current?.focus();
      return;
    }
    if (visual.status === "busy") return;
    const attemptId = picked.example ? "" : startAttempt("visual-check", visual.status === "error");
    clearTimers();
    setVisual({ status: "busy", late: false });
    timers.current.push(window.setTimeout(() => setVisual({ status: "busy", late: true }), 1300));
    const started = Date.now();
    const source = picked.file;
    // Hard stop for the whole upload: past this the tool shows a timeout
    // error instead of leaving the visitor with no answer at all.
    const controller = new AbortController();
    timers.current.push(window.setTimeout(() => controller.abort(), UPLOAD_BUDGET_MS));
    let response: Response | null = null;
    let timedOut = false;
    let uploadBytes = 0;
    try {
      const body = new FormData();
      body.set("marketplace", marketplace);
      // A run of the tool's own example photo is marked as a sample so the
      // server's trial-task settlement can exclude it from production usage.
      if (picked.example) body.set("sample", "1");
      // The client-side downscale can stall and never settle in a fresh or
      // headless browser context. Never wait on it forever: past the budget
      // (or on any failure) send the original file, which the server
      // answers in seconds.
      const upload = await settleBy(downscaleForCheck(source), PREPROCESS_BUDGET_MS, () => source);
      uploadBytes = upload.size;
      body.set("photo", upload, upload.name || source.name);
      fireToolEvent("visual_check_started", { marketplace });
      response = await fetch("/api/check/visual", { method: "POST", body, signal: controller.signal });
    } catch {
      response = null;
      timedOut = controller.signal.aborted;
    }
    clearTimers();
    const waited = Date.now() - started;
    const finishLate = (ms: number) =>
      new Promise<void>((resolve) => timers.current.push(window.setTimeout(resolve, Math.max(0, ms))));
    if (!response) {
      const reason = timedOut ? "timeout" : "network";
      if (attemptId) failTask("visual-check", attemptId, reason);
      if (attemptId) endToolJob({ tool: "visual-check", outcome: "fail", reason, lane: "cloud", ms: Date.now() - started });
      await finishLate(waited > 1300 ? 0 : 1300 - waited);
      setVisual({ status: "error", message: timedOut ? t.errTimeout : t.errNet });
      return;
    }
    if (response.ok) {
      const data = (await response.json().catch(() => ({}))) as VisualResponse;
      if (Array.isArray(data.findings) && data.findings.length) {
        await finishLate(waited > 1300 ? 0 : 1300 - waited);
        setMeter({ remaining: data.usage?.remaining_today ?? 0, tier: data.usage?.tier ?? "anonymous", limit: data.usage?.per_month });
        setVisual({
          status: "done",
          findings: data.findings,
        });
        if (!attemptId) return;
        fireToolEvent("visual_check_done", {
          marketplace,
          remaining: data.usage?.remaining_today ?? 0,
          tier: data.usage?.tier ?? "anonymous",
        });
        completeTask("visual-check", attemptId);
        endToolJob({
          tool: "visual-check",
          outcome: "success",
          lane: "cloud",
          fmt: "json",
          ms: Date.now() - started,
          kbps: uploadBytes ? Math.round((uploadBytes * 8) / Math.max(1, waited)) : undefined,
        });
      } else {
        if (attemptId) failTask("visual-check", attemptId, "unjudged");
        if (attemptId) endToolJob({ tool: "visual-check", outcome: "fail", reason: "unjudged", lane: "cloud", ms: Date.now() - started });
        setVisual({ status: "error", message: t.errBadPhoto });
      }
      return;
    }
    const data = (await response.json().catch(() => ({}))) as VisualResponse;
    const code = data.code || data.error || "";
    // A 503 always carries the server's own visitor-facing reason (an
    // unjudged photo, or the check not being connected): show it, with a
    // retry. A failed check never consumed quota, and the server reports
    // the usage it kept, so the remaining-checks line keeps its last
    // server-known value — it is never decremented here.
    const withMessage = data as VisualResponse & { message?: string };
    const serverMessage = typeof withMessage.message === "string" ? withMessage.message : "";
    if (typeof data.usage?.remaining_today === "number") {
      setMeter({ remaining: data.usage.remaining_today, tier: data.usage.tier ?? "anonymous", limit: data.usage.per_month });
    }
    let message = t.errNet;
    if (response.status === 503) message = serverMessage || t.errNotConnected;
    else if (response.status === 429 && code === "limit_reached") {
      message = data.detail?.startsWith("Monthly") ? t.errQuota : t.errLimit;
    } else if (response.status === 429) message = serverMessage || t.errSiteCap;
    else if (response.status === 402) message = t.errQuota;
    else if (response.status === 400 || response.status === 413) message = serverMessage || t.errBadPhoto;
    const reason =
      response.status === 429
        ? "rate_limited"
        : response.status === 402
          ? "quota"
          : response.status === 503
            ? code === "visual_check_unjudged"
              ? "unjudged"
              : "not_connected"
            : response.status === 400
              ? "bad_photo"
              : "provider_error";
    if (attemptId) failTask("visual-check", attemptId, reason);
    if (attemptId) endToolJob({
      tool: "visual-check",
      outcome: "fail",
      reason,
      lane: "cloud",
      fmt: "json",
      ms: Date.now() - started,
      kbps: uploadBytes ? Math.round((uploadBytes * 8) / Math.max(1, waited)) : undefined,
    });
    await finishLate(waited > 1300 ? 0 : 1300 - waited);
    setVisual({ status: "error", message });
  }, [work, visual.status, marketplace, t]);

  // ---- resize-export: canvas resize in this browser, then download ----

  const runResizeFor = useCallback(
    async (picked: WorkPhoto | null) => {
      if (!picked || !picked.meta) {
        fireToolEvent("photo_prompt");
        setResize({ status: "error", message: t.errPickFirst });
        resizeInput.current?.focus();
        return;
      }
      if (resize.status === "busy") return;
      const attemptId = picked.example ? "" : startAttempt("resize-export", resize.status === "error");
      const startedAt = Date.now();
      setResize({ status: "busy" });
      try {
        const target = resizeTargetFor(preset, picked.meta);
        // The preset's hard file-size cap: the JPEG
        // copy steps its quality down until it fits, so the resize fixes the
        // whole size failure the check flagged, not just the pixel count.
        const cap = resizeCapFor(preset);
        // One synchronous pass: the input-format copy and the always-PNG copy
        // are both encoded from the same canvas, so both download anchors hold
        // their encoded file the moment the result renders — in every browser
        // context, fresh and headless included. A genuine failure lands in the
        // catch below as an explicit error, never as dead-text labels.
        const { result, png } = await resizePhotoWithPng(picked.meta, target, cap, preset.square === true);
        const w0 = picked.meta.width ?? 0;
        const h0 = picked.meta.height ?? 0;
        setWork(picked);
        // The note reports the copy that was actually made: its longest side
        // (the preset's target unless the cap forced a smaller fit), never a
        // resize that did not happen.
        setResize({ status: "done", result, png, fromW: w0, fromH: h0, target: Math.max(result.width, result.height) });
        if (!attemptId) return;
        completeTask("resize-export", attemptId);
        const tookMs = Date.now() - startedAt;
        endToolJob({
          tool: "resize-export",
          outcome: "success",
          lane: "device",
          fmt: resizedFormat(result) === "PNG" ? "png" : "jpeg",
          ms: tookMs,
          kbps: Math.round((result.bytes * 8) / Math.max(1, tookMs)),
          traits: { megapixels: Math.round(((result.width * result.height) / 1e6) * 10) / 10 },
        });
        // No automatic download: the visible offers in the result are the
        // download path. A programmatic click would deliver an unrequested
        // file and a download event that is not the visitor's own choice
        // (Chromium delivers it, WebKit refuses it) — the anchors are what
        // every engine and every driver can click and verify.
      } catch {
        if (attemptId) failTask("resize-export", attemptId, "resize_failed");
        if (attemptId) endToolJob({
          tool: "resize-export",
          outcome: "fail",
          reason: "resize_failed",
          lane: "device",
          ms: Date.now() - startedAt,
        });
        setResize({ status: "error", message: t.errResize });
      }
    },
    [resize.status, preset, t],
  );

  const runResize = useCallback(async () => {
    let picked = work;
    if ((!picked || !picked.meta) && pendingWork.current) {
      // Same as the visual check: the photo may still be decoding when the
      // press arrives — wait for it instead of refusing.
      picked = await settleBy(pendingWork.current, PREPROCESS_BUDGET_MS, () => null);
    }
    await runResizeFor(picked);
  }, [work, runResizeFor]);

  // ---- sample chips: real photos, one press runs the real check ----

  const runExample = useCallback(
    async (src: string, label: string) => {
      if (exampleBusy) return;
      const revision = ++selection.current;
      setExampleBusy(label);
      try {
        const res = await fetch(src);
        const blob = await res.blob();
        const file = new File([blob], src.split("/").pop() ?? "sample.jpg", {
          type: blob.type || "image/jpeg",
        });
        const meta = await readPhoto(file);
        if (revision !== selection.current) { URL.revokeObjectURL(meta.url); return; }
        attempt.current = "";
        fireToolEvent("example_checked", { preset: marketplace, excluded: true });
        setReport(null);
        setVisual({ status: "idle" });
        const entries = [{ file, meta, example: true }];
        setPhotos(entries);
        // Carry the example marker onto the work photo: a visual check run on
        // the sample settles as a sample (props.excluded), never as production
        // usage.
        setWork({ file, meta, example: true });
        setResize({ status: "idle" });
        setNote("");
        runCheck(entries);
      } finally {
        setExampleBusy("");
      }
    },
    [exampleBusy, runCheck, marketplace],
  );

  const offerResize = (entry: PhotoEntry) => {
    // Taking the offer IS the decision to resize: run it on the spot so the
    // visitor lands on a finished result with the download offers, not a
    // preloaded form they must press again.
    setWork(entry);
    document.getElementById("resize-tool")?.scrollIntoView({ behavior: "smooth", block: "center" });
    void runResizeFor(entry);
  };

  // ---- derived report bits ----

  const rowsFor = (entry: PhotoEntry): RuleRow[] =>
    (report?.rows ?? []).filter((r) => r.photoId === entry.meta.id);

  const photoClean = (rows: RuleRow[]) => rows.every((r) => r.verdict === "pass" || r.verdict === "advice");

  // The rules' check date, stated once for the whole report (in the head),
  // not once per row. Same for the visual findings' date.
  const techCheckedOn: string | undefined = (report?.rows ?? []).find(
    (r) => typeof r.rule.checkedOn === "string",
  )?.rule.checkedOn;
  const visualCheckedOn: string | undefined =
    visual.status === "done"
      ? visual.findings.find((f) => typeof f.verified_on === "string")?.verified_on
      : undefined;

  const stampFor = (verdict: string): { cls: string; txt: string } => {
    if (verdict === "pass") return { cls: "pass", txt: t.stampPass };
    if (verdict === "fail") return { cls: "fail", txt: t.stampFail };
    if (verdict === "advice") return { cls: "advice", txt: t.stampAdvice };
    return { cls: "review", txt: t.stampReview };
  };

  const stampVisual = (verdict: string | undefined): { cls: string; txt: string } =>
    stampFor(verdict === "pass" ? "pass" : verdict === "fail" ? "fail" : "review");

  const photoCount =
    photos.length === 1 ? t.onePhoto : formatMessage(t.nPhotos, { n: photos.length });

  const names = photos.map((p) => p.meta.name).join(", ");

  // Always use the server's current free allowance.
  const usageKnown = meter;
  const usageText = usageKnown
    ? usageKnown.tier === "anonymous"
      ? formatMessage(t.usageLine, { left: usageKnown.remaining, limit: limits.guestDaily })
      : formatMessage(t.usageSignedLine, {
          left: usageKnown.remaining,
          limit: usageKnown.limit ?? limits.monthly.free,
        })
    : "";

  const resizedFormat = (result: ResizeResult): string =>
    result.mime === "image/png" ? "PNG" : "JPEG";

  const platformFields = (<>
      <div className="row2">
        <div className="cell">
          <label className="lbl" htmlFor="marketplace">
            {t.platformLabel}
          </label>
          <span className="selectwrap">
            <select
              id="marketplace"
              className="field"
              data-tool-input="preset"
              value={preset.name}
              onChange={(e) => {
                const found = PLATFORMS.find((p) => p.name === e.target.value);
                if (found) onMarketplace(found.id);
              }}
            >
              {PLATFORMS.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </span>
        </div>
        {marketplace === "ebay" && <div className="cell">
          <label className="lbl" htmlFor="uploader">Region / upload method</label>
          <select className="field" id="uploader" value={uploader} onChange={e=>{
            setUploader(e.target.value as EbayUploader);
            onMarketplace(marketplace);
          }}>
            <option value="unknown">Not sure</option>
            <option value="us">US photo uploader · 12 MB</option>
            <option value="export">Export guide · 7 MB</option>
          </select>
        </div>}
      </div>
      {marketplace === "ebay" && <p className="hint">Compare your cover with Poshmark after checking.</p>}
      {marketplace === "etsy" && <p className="hint">Check both sides and preview thumbnail crops.</p>}
      {marketplace === "facebook" && <p className="hint">Personal listings only. A square preview is a guide, not an ad requirement.</p>}

  </>);
  return (
    <>
    <section
      className="card toolcard"
      role="region"
      data-clarity-mask="true"
      data-tool="technical-check"
      data-capability="technical-check"
      data-operation="technical-check"
      data-shipsite-manual-tasks={measureFirst ? "true" : undefined}
      data-state={phase === "checked" ? "success" : phase}
      aria-label={t.ariaChecker}
    >
      {!measureFirst && platformFields}
      <label
        className={`dropzone${dragging ? " dragover" : ""}${photos.length ? " filled" : ""}`}
        data-dropzone
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void addFiles(Array.from(e.dataTransfer.files));
        }}
      >
        <svg className="dz-icon" width="30" height="30" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 16V5m0 0-4 4m4-4 4 4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="dz-line">{t.dropTitle}</span>
        <span className="dz-sub">
          {measureFirst ? (photos.length ? "Clear this selection to paste a new image." : "Or paste an image with Ctrl+V or ⌘V. See pixels, ratio, KB and MB here.") : formatMessage(t.dropSub, { formats: fmtNames(preset), count: String(maxPhotosOf(preset)) })}
        </span>
        <button className="btn-secondary dz-btn" type="button" onClick={(e) => {
          e.stopPropagation();
          photosInput.current?.click();
        }}>
          {t.choosePhotos}
        </button>
        <input
          ref={photosInput}
          id="photos"
          data-tool-input="photos"
          className="vh"
          type="file"
          accept="image/*"
          multiple
          aria-label={t.photosLabel}
          onChange={(e) => {void addFiles(Array.from(e.target.files ?? []));e.target.value=""}}
        />
      </label>

      {measureFirst && photos.length > 0 && !photos[0].example && (
        <>
          {pasted && <p className="hint" role="status">Clipboard copy selected. Its format and byte count can differ from the original. Choose the saved file to check an upload limit.</p>}
          <PhotoMeasurements photos={photos.map(p => p.meta)} />
        </>
      )}
      <p className="filestate" data-show="ready">
        <span>
          {t.photosAdded} {names} <em>({photoCount})</em>
        </span>
        <button className="linklike" type="button" onClick={clearPhotos}>
          {t.clearPhotos}
        </button>
      </p>

      {photos.length>1 && <label className="lbl">Cover photo (first in this listing)
        <select className="field" value={photos[0].meta.id} onChange={e=>{
          const entry=photos.find(p=>p.meta.id===e.target.value);
          if (!entry) return;
          clearTimers(); setReport(null);setPhase("ready");
          setPhotos([entry,...photos.filter(p=>p!==entry).sort((a,b)=>(a.order ?? 0) - (b.order ?? 0))]);
          setWork(entry);setVisual({status:"idle"});setResize({status:"idle"});
        }}>{photos.map((p,i)=><option key={p.meta.id} value={p.meta.id}>{i+1}. {p.meta.name}</option>)}</select>
      </label>}
      {photos.some(p=>!p.meta.readable) && <p role="alert">Some photos could not be decoded here. Check the originals or convert them locally. This does not mean the marketplace rejected them.</p>}
      {measureFirst && <>
        <p className="lbl">Optional · Check marketplace rules</p>
        {platformFields}
      </>}
      <div className={photos.length ? undefined : "ss-action"}>
        <div>
          <button
            className="btn-primary"
            data-primary
            data-jtbd-action
            type="button"
            aria-disabled={photos.length === 0 || phase === "working"}
            onClick={check}
          >
            {photos.length ? t.checkNow : t.addPhotosFirst}
          </button>
        </div>
      </div>
      {note ? (
        <p className="note-err" role="alert">
          {note}
        </p>
      ) : null}
      <p className="hint">{t.techHint}</p>

      <div id="example" className="exrow">
        <button
          className="chip"
          type="button"
          data-shipsite-example="sample-small"
          disabled={Boolean(exampleBusy)}
          onClick={() => void runExample("/images/samples/sample-small.jpg", t.exampleSmall)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/samples/sample-small.jpg" alt="Small sneaker product photo sample" />
          {exampleBusy === t.exampleSmall ? t.exampleLoading : t.exampleSmall}
        </button>
        <span className="credit" data-shipsite-example-credit={t.exampleCredit}>{t.exampleCredit}</span>
      </div>

      <div
        className="progress"
        data-show="working"
        role="progressbar"
        aria-label={t.progressLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <span className="pl-line">{stage}</span>
        <span className="bar">
          <span style={{ width: `${pct}%` }} />
        </span>
      </div>

      {report && photos[0] && <CoverReview key={marketplace+photos[0].meta.id}
        meta={photos[0].meta} photos={photos.map(p=>p.meta)} source={marketplace} emit={emit}/>}
      {report ? (
        <div className="report" role="region" data-show="checked" data-tool-output="technical-check" aria-label={t.ariaReport}>
          <div className="report-head">
            <span>{t.reportTitle} · {preset.name}</span>
            {techCheckedOn ? (
              <span className="r-date">{formatMessage(t.verifiedOn, { date: techCheckedOn })}</span>
            ) : null}
            <span className="r-count">
              {photos.filter((p) => photoClean(rowsFor(p))).length} / {photos.length}
            </span>
          </div>
          {report.rows.some(row=>!row.photoId && row.verdict==="fail") ?
            <p className="note-err">This listing exceeds the platform photo count. Remove extras and check again.</p>
          : photos.every((p) => photoClean(rowsFor(p))) ? (
            <p className="allpass">{t.reportSummaryPass.replace("{n}", String(photos.length)).replace("{m}", String(photos.length))}</p>
          ) : (
            <p className="allpass">
              {formatMessage(t.reportSummaryFail, {
                n: photos.length - photos.filter((p) => photoClean(rowsFor(p))).length,
                m: photos.length,
              })}
            </p>
          )}
          {(report.rows.filter((r) => !r.photoId)).length ? (
            <div className="setrules" data-tool-output="technical-check-set">
              {report.rows
                .filter((r) => !r.photoId)
                .map((row) => {
                  const stamp = stampFor(row.verdict);
                  return (
                    <span className={`tag setrule ${stamp.cls}`} key={row.key}>
                      <span className={`stamp ${stamp.cls}`}>{stamp.txt}</span>
                      <span className="tag-body">
                        <span className="rule">{row.rule.label}</span>
                        <span className="req">{row.rule.requirement}</span>
                        <span className="counting">{row.counting}</span>
                        {row.rule.checkedOn ? (
                          <span className="r-date">{formatMessage(t.verifiedOn, { date: row.rule.checkedOn })}</span>
                        ) : null}
                      </span>
                      {row.rule.sourceUrl ? (
                        <a className="src" href={row.rule.sourceUrl} target="_blank" rel="noreferrer" title={row.rule.source || t.sourceLabel}>
                          {row.rule.source || t.sourceLabel}
                        </a>
                      ) : row.rule.source ? (
                        <span className="src">{row.rule.source}</span>
                      ) : null}
                    </span>
                  );
                })}
            </div>
          ) : null}
          {photos.map((entry, i) => {
            const rows = rowsFor(entry);
            return (
              <div className="photoline" key={entry.meta.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={entry.meta.url} alt="" width={56} height={56} />
                <div className="pl-body">
                  <span className="pl-name">{entry.meta.name}</span>
                  <span className="pl-meta">
                    {entry.meta.readable
                      ? formatMessage(photos.length === 1 ? t.photoMetaSingle : t.photoMeta, {
                          w: entry.meta.width ?? 0,
                          h: entry.meta.height ?? 0,
                          format: entry.meta.format,
                          size: sizeOf(entry.meta.bytes),
                          i: i + 1,
                          n: photos.length,
                        })
                      : formatMessage(photos.length === 1 ? t.photoMetaUnreadableSingle : t.photoMetaUnreadable, {
                          format: entry.meta.format,
                          size: sizeOf(entry.meta.bytes),
                          i: i + 1,
                          n: photos.length,
                        })}
                  </span>
                  <span className="tags">
                    {rows.length ? (
                      rows.map((row) => {
                        const stamp = stampFor(row.verdict);
                        return (
                          <span className={`tag ${stamp.cls}`} key={row.key}>
                            <span className={`stamp ${stamp.cls}`}>{stamp.txt}</span>
                            <span className="tag-body">
                              <span className="rule">{row.rule.label}</span>
                              {stamp.cls !== "pass" ? (
                                <span className="req">{row.rule.requirement}</span>
                              ) : null}
                              <span className="counting">{row.counting}</span>
                            </span>
                            {row.rule.sourceUrl ? (
                              <a className="src" href={row.rule.sourceUrl} target="_blank" rel="noreferrer" title={row.rule.source || t.sourceLabel}>
                                {row.rule.source || t.sourceLabel}
                              </a>
                            ) : row.rule.source ? (
                              <span className="src">{row.rule.source}</span>
                            ) : null}
                          </span>
                        );
                      })
                    ) : (
                      <span className="tag pass">
                        <span className="stamp pass">{t.stampPass}</span>
                        <span className="tag-body">
                          <span className="rule">{t.allPassSummary}</span>
                        </span>
                      </span>
                    )}
                  </span>
                  {report.resizeTargetIds.includes(entry.meta.id) ? (
                    <button className="linklike" type="button" onClick={() => offerResize(entry)}>
                      {t.resizeOffer}
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      </section>

      <div
        className="visualfoot"
        data-capability="visual-check"
        data-tool="visual-check"
        data-example-output={work?.example || undefined}
        data-operation="visual-check"
        data-state={visual.status === "done" ? "success" : visual.status === "error" ? "error" : visual.status === "busy" ? "working" : "idle"}
      >
        <span className="vf-note">{t.visualLead} <a href="/privacy/">Privacy</a> · <a href="/pricing/">{t.proLink}</a></span>
        <span className="visualrow">
          <label className="lbl" htmlFor="photo">
            {t.pickPhoto}
          </label>
          {photos.length > 1 ? (
            <select
              className="field vr-set"
              aria-label={t.pickFromSet}
              value={work && photos.some((p) => p.file === work.file) ? work.file.name : "custom"}
              onChange={(e) => {
                const found = photos.find((p) => p.file.name === e.target.value);
                if (found) setWork({ file: found.file, meta: found.meta });
                else void visualInput.current?.click();
              }}
            >
              {photos.map((p) => (
                <option key={p.meta.id} value={p.file.name}>
                  {p.meta.name}
                </option>
              ))}
              {work && !photos.some((p) => p.file === work.file) ? (
                <option value="custom">{work.meta?.name ?? work.file.name}</option>
              ) : null}
            </select>
          ) : (
            <>
              {work ? (
                <span className="vr-name">{work.meta?.name ?? work.file.name}</span>
              ) : null}
            </>
          )}
          <button className="btn-secondary" type="button" onClick={() => visualInput.current?.click()}>
            {t.pickPhotoBtn}
          </button>
          <button
            className="btn-secondary"
            data-jtbd-action
            type="button"
            aria-disabled={!work || visual.status === "busy"}
            onClick={() => void runVisual()}
          >
            {t.visualRun}
          </button>
          <input
            ref={visualInput}
            id="photo"
            className="vh"
            type="file"
            accept="image/*"
            onChange={(e) => {
              pendingWork.current = setWorkFromFile(e.target.files?.[0]);
            }}
          />
        </span>
        <div className="examples">
          <span className="ex-lbl">{t.exampleLead}</span>
          <button
            className="chip"
            type="button"
            data-shipsite-example="sample-watermark"
            disabled={Boolean(exampleBusy)}
            onClick={() => void runExample("/images/samples/sample-watermark.jpg", t.exampleWatermark)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/samples/sample-watermark.jpg" alt="Watermarked listing photo sample" />
            {exampleBusy === t.exampleWatermark ? t.exampleLoading : t.exampleWatermark}
          </button>
          <span className="credit" data-shipsite-example-credit>{t.exampleCreditVisual}</span>
        </div>
        {visual.status === "busy" ? (
          <span className="visualrow" aria-live="polite">
            {visual.late ? t.visualChecking : t.visualBusy}
          </span>
        ) : null}
        {visual.status === "error" ? (
          <>
            <p className="vf-err" role="alert">
              {visual.message}
            </p>
            <button className="btn-secondary" type="button" data-retry="visual-check" onClick={() => void runVisual()}>
              {t.visualRetry}
            </button>
            {usageText ? <span className="usage-note">{usageText}</span> : null}
          </>
        ) : null}
        {visual.status === "done" ? (
          <span className="visualout" role="region" data-tool-output="visual-check" aria-label={t.ariaVisual}>
            <span className="vf-title">{t.visualFindingsTitle}</span>
            {visualCheckedOn ? <span className="r-date">{formatMessage(t.verifiedOn, { date: visualCheckedOn })}</span> : null}
            {visual.findings.map((f, idx) => {
              const stamp = stampVisual(f.verdict);
              return (
                <span className="tag" key={f.rule ?? idx}>
                  <span className={`stamp ${stamp.cls}`}>{stamp.txt}</span>
                  <span className="tag-body">
                    <span className="rule">{f.rule}</span>
                    <span className="req">{f.requirement}</span>
                    {f.note ? <span className="note">{f.note}</span> : null}
                  </span>
                </span>
              );
            })}
            <span className="usage-note">{usageText}</span>
            <span className="usage-note">{t.visualFindingsNote}</span>
          </span>
        ) : null}
      </div>

      <div
        className="resize"
        id="resize-tool"
        data-example-output={work?.example || undefined}
        data-capability="resize-export"
        data-operation="resize-export"
        data-tool="resize-export"
        data-state={resize.status === "done" ? "success" : resize.status === "error" ? "error" : resize.status === "busy" ? "working" : "idle"}
      >
        <span className="r-main">
          <label className="lbl" htmlFor="photo-resize">
            {t.pickResize}
          </label>
          {work ? (
            <span className="r-name">{work.meta?.name ?? work.file.name}</span>
          ) : null}
        </span>
        <button className="btn-secondary" type="button" onClick={() => resizeInput.current?.click()}>
          {t.pickPhotoBtn}
        </button>
        <select
          className="field vr-set"
          id="resize-marketplace"
          aria-label={t.platformLabel}
          value={preset.name}
          onChange={(e) => {
            const found = PLATFORMS.find((p) => p.name === e.target.value);
            if (found) onMarketplace(found.id);
          }}
        >
          {PLATFORMS.map((p) => (
            <option key={p.id} value={p.name}>
              {p.name}
            </option>
          ))}
        </select>
        <button
          className="btn-secondary"
          data-jtbd-action
          type="button"
          aria-disabled={!work || resize.status === "busy"}
          onClick={() => void runResize()}
        >
          {resize.status === "busy" ? t.resizeBusy : t.resizeRun}
        </button>
        <input
          ref={resizeInput}
          id="photo-resize"
          className="vh"
          type="file"
          accept="image/*"
          onChange={(e) => {
            pendingWork.current = setWorkFromFile(e.target.files?.[0]);
          }}
        />
        {resize.status === "done" ? (
          <span className="resized-ok" role="region" data-tool-output="resize-export" aria-label={t.ariaResize}>
            <span className="d">
              {formatMessage(t.resizeDone, {
                w0: resize.fromW,
                h0: resize.fromH,
                w1: resize.result.width,
                h1: resize.result.height,
                format: resizedFormat(resize.result),
                kb: Math.max(1, Math.round(resize.result.bytes / 1024)),
              })}
            </span>
            <span>
              {formatMessage(t.resizeTargetNote, { target: resize.target, platform: preset.name })}
            </span>
            <a className="linklike" href={resize.result.url} download={resize.result.name} data-shipsite-export="file">
              {t.downloadResized}
            </a>
            <a className="linklike" href={resize.png.url} download={resize.png.name} data-shipsite-export="png">
              {t.downloadResizedPng}
            </a>
          </span>
        ) : null}
        {resize.status === "error" ? (
          <span className="vf-err" role="alert">
            {resize.message}
          </span>
        ) : null}
        <div className="examples">
          <span className="ex-lbl">{t.exampleLead}</span>
          <button
            className="chip"
            type="button"
            data-shipsite-example="sample-clean"
            disabled={Boolean(exampleBusy)}
            onClick={() => void runExample("/images/samples/sample-clean.jpg", t.exampleClean)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/samples/sample-clean.jpg" alt="Clean listing photo sample" />
            {exampleBusy === t.exampleClean ? t.exampleLoading : t.exampleClean}
          </button>
          <span className="credit" data-shipsite-example-credit>{t.exampleCreditResize}</span>
        </div>
      </div>

    </>
  );
}
