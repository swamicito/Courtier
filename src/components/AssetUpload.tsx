"use client";

import { useRef, useState } from "react";

type UploadTarget = {
  mode: "local" | "s3";
  storageKey: string;
  uploadUrl: string;
  method: "PUT";
  headers: Record<string, string>;
  expiresAt: string;
};

type UploadedAsset = {
  id: string;
  filename: string;
  kind: "image" | "video" | "document" | "file";
};

type MediaMetadata = {
  width?: number;
  height?: number;
  durationSeconds?: number;
  posterBlob?: Blob;
};

const videoTypes = new Set(["video/mp4", "video/quicktime", "video/webm"]);
const maxVideoBytes = 200 * 1024 * 1024;
const maxStandardBytes = 8 * 1024 * 1024;

function waitForMediaEvent(target: HTMLVideoElement, events: string[], timeoutMs: number) {
  return new Promise<string | null>((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    function finish(eventName: string | null) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      for (const event of events) target.removeEventListener(event, listener);
      resolve(eventName);
    }
    function listener(event: Event) {
      finish(event.type);
    }
    for (const event of events) target.addEventListener(event, listener, { once: true });
  });
}

async function imageMetadata(file: File): Promise<MediaMetadata> {
  try {
    if (typeof createImageBitmap === "function") {
      const bitmap = await createImageBitmap(file);
      const metadata = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
      return metadata;
    }
  } catch {
    // Fall through to the Image element decoder below.
  }
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const metadata = { width: image.naturalWidth, height: image.naturalHeight };
      URL.revokeObjectURL(url);
      resolve(metadata);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({});
    };
    image.src = url;
  });
}

async function videoMetadata(file: File): Promise<MediaMetadata> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  video.playsInline = true;
  try {
    const metadataEvent = waitForMediaEvent(video, ["loadedmetadata", "error"], 6000);
    video.src = url;
    if (await metadataEvent !== "loadedmetadata" || !video.videoWidth || !video.videoHeight) return {};
    const durationSeconds = Number.isFinite(video.duration) && video.duration > 0 ? Math.round(video.duration * 100) / 100 : undefined;
    const metadata: MediaMetadata = {
      width: video.videoWidth,
      height: video.videoHeight,
      durationSeconds
    };

    try {
      await waitForMediaEvent(video, ["loadeddata", "error"], 3000);
      const targetTime = durationSeconds ? Math.min(0.75, Math.max(0, durationSeconds * 0.1)) : 0;
      if (targetTime > 0) {
        const seeked = waitForMediaEvent(video, ["seeked", "error"], 3500);
        video.currentTime = targetTime;
        await seeked;
      }
      const scale = Math.min(1, 1280 / video.videoWidth);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      const context = canvas.getContext("2d");
      if (context) {
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        metadata.posterBlob = await new Promise<Blob | null>((resolve) => {
          const timer = window.setTimeout(() => resolve(null), 3000);
          canvas.toBlob((blob) => {
            window.clearTimeout(timer);
            resolve(blob);
          }, "image/jpeg", 0.78);
        }) || undefined;
      }
    } catch {
      // Poster generation is a progressive enhancement; the video can still be uploaded.
    }
    return metadata;
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

function putFile(uploadUrl: string, file: File | Blob, headers: Record<string, string>, onProgress: (fraction: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`Object storage rejected the upload (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("The direct upload failed. If this is production, check the bucket CORS policy."));
    xhr.send(file);
  });
}

async function uploadOne(input: {
  clubId: string;
  file: File | Blob;
  filename: string;
  contentType: string;
  byteSize: number;
  purpose: string;
  metadata?: MediaMetadata;
  posterAssetId?: string;
  onProgress: (fraction: number) => void;
}) {
  const intentResponse = await fetch("/api/uploads/intent", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      clubId: input.clubId,
      filename: input.filename,
      contentType: input.contentType,
      byteSize: input.byteSize,
      purpose: input.purpose
    })
  });
  const intentBody = await intentResponse.json();
  if (!intentResponse.ok) throw new Error(intentBody.error || "Could not prepare upload");
  const target = intentBody as UploadTarget;
  await putFile(target.uploadUrl, input.file, target.headers, input.onProgress);

  const confirmResponse = await fetch("/api/uploads/confirm", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      clubId: input.clubId,
      storageKey: target.storageKey,
      filename: input.filename,
      contentType: input.contentType,
      byteSize: input.byteSize,
      purpose: input.purpose,
      width: input.metadata?.width,
      height: input.metadata?.height,
      durationSeconds: input.metadata?.durationSeconds,
      posterAssetId: input.posterAssetId
    })
  });
  const confirmBody = await confirmResponse.json();
  if (!confirmResponse.ok) throw new Error(confirmBody.error || "Could not confirm upload");
  return confirmBody.asset as UploadedAsset;
}

function validateFile(file: File) {
  if (!file.type) throw new Error("This browser did not provide a file type. Export the video as MP4, WebM, or QuickTime and try again.");
  const isVideo = videoTypes.has(file.type);
  const isStandard = file.type.startsWith("image/") || file.type === "application/pdf";
  if (!isVideo && !isStandard) throw new Error("Choose an image, PDF, MP4, QuickTime, or WebM file");
  if (isVideo && file.size > maxVideoBytes) throw new Error("Videos must be 200 MB or smaller");
  if (!isVideo && file.size > maxStandardBytes) throw new Error("Images and PDFs must be 8 MB or smaller");
}

export function AssetUpload({ clubId, purpose = "site", label = "Image, PDF, or video", onUploaded }: { clubId: string; purpose?: string; label?: string; onUploaded?: (asset: UploadedAsset) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const [stage, setStage] = useState("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [asset, setAsset] = useState<UploadedAsset | null>(null);
  const [copied, setCopied] = useState(false);

  async function upload() {
    if (!file) return;
    setPending(true);
    setError("");
    setAsset(null);
    setCopied(false);
    setProgress(0);
    try {
      validateFile(file);
      setStage("Reading media metadata…");
      const metadata = file.type.startsWith("video/") ? await videoMetadata(file) : file.type.startsWith("image/") ? await imageMetadata(file) : {};
      let posterAssetId: string | undefined;
      const { posterBlob, ...assetMetadata } = metadata;
      if (posterBlob) {
        setStage("Uploading generated poster frame…");
        const posterName = `${file.name.replace(/\.[^.]+$/, "") || "video"}-poster.jpg`;
        const poster = await uploadOne({
          clubId,
          file: posterBlob,
          filename: posterName,
          contentType: "image/jpeg",
          byteSize: posterBlob.size,
          purpose: "video-poster",
          metadata: { width: metadata.width, height: metadata.height },
          onProgress: (fraction) => setProgress(Math.round(fraction * 8))
        });
        posterAssetId = poster.id;
      }
      setStage("Uploading media directly to object storage…");
      const uploaded = await uploadOne({
        clubId,
        file,
        filename: file.name,
        contentType: file.type,
        byteSize: file.size,
        purpose,
        metadata: assetMetadata,
        posterAssetId,
        onProgress: (fraction) => setProgress(Math.round(8 + fraction * 90))
      });
      setProgress(100);
      setStage("");
      setAsset(uploaded);
      onUploaded?.(uploaded);
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
    } catch (err) {
      setStage("");
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="stack asset-upload">
      {error ? <div className="form-message error">{error}</div> : null}
      {asset ? (
        <div className="form-message ok">
          Uploaded {asset.filename}. Asset ID: <code>{asset.id}</code>
          <button
            className="button small secondary"
            type="button"
            style={{ marginLeft: 10, minHeight: 28, padding: "4px 10px" }}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(asset.id);
                setCopied(true);
              } catch {
                setCopied(false);
              }
            }}
          >{copied ? "Copied" : "Copy ID"}</button>
        </div>
      ) : null}
      <div className="field">
        <label>{label}</label>
        <input
          ref={inputRef}
          type="file"
          accept="image/*,application/pdf,video/mp4,video/quicktime,video/webm"
          disabled={pending}
          onChange={(event) => {
            setFile(event.target.files?.[0] || null);
            setAsset(null);
            setError("");
            setProgress(0);
          }}
        />
      </div>
      {pending ? (
        <div className="upload-progress" aria-live="polite">
          <div className="upload-progress-bar" style={{ width: `${progress}%` }} />
          <span className="small muted">{stage} {progress}%</span>
        </div>
      ) : null}
      <button className="button" type="button" disabled={!file || pending} onClick={upload}>{pending ? "Uploading…" : "Upload file"}</button>
    </div>
  );
}
