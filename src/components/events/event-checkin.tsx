"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ImageUp } from "lucide-react";
import { Button } from "@/components/ui/button";

type Verification = {
  code: string;
  name: string;
  event: { title: string };
  checkedIn: boolean;
  justCheckedIn: boolean;
};

// Decode in the browser. Never upload a participant's file or camera frames.
async function readQr(source: HTMLVideoElement | ImageBitmap, canvas: HTMLCanvasElement) {
  const { default: jsQR } = await import("jsqr");
  const width = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const height = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  if (!width || !height) return;
  const scale = Math.min(1, 1200 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas unavailable");
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const frame = context.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(frame.data, frame.width, frame.height, { inversionAttempts: "dontInvert" })?.data;
}

function QrCamera({ onCode, onError }: { onCode: (code: string) => void; onError: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const player = video.current!;
    let cancelled = false;
    let timer: number;
    let stream: MediaStream | undefined;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    const canvas = document.createElement("canvas");
    async function scan() {
      try {
        const code = player.readyState >= 2 ? await readQr(player, canvas) : undefined;
        if (cancelled) return;
        if (code) onCode(code);
        else timer = window.setTimeout(scan, 200);
      } catch {
        if (!cancelled) onError();
      }
    }
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } }, audio: false,
        });
        if (cancelled) return stop();
        player.srcObject = stream;
        await player.play();
        if (!cancelled) void scan();
      } catch {
        if (!cancelled) onError();
      }
    }
    void start();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stop();
      player.srcObject = null;
    };
  }, [onCode, onError]);
  return <video ref={video} muted playsInline aria-label="QR 스캔 카메라"
    className="mx-auto max-h-[42dvh] w-full max-w-md rounded bg-black object-contain" />;
}

export function EventCheckin({ eventId }: { eventId?: string }) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Verification | null>(null);

  const lookup = useCallback(async (code: string, action: "verify" | "checkin" = "verify") => {
    setCamera(false);
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch("/api/events/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qrCode: code, eventId, action }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "QR 코드를 확인할 수 없습니다.");
        return;
      }
      setResult({ ...data, code, justCheckedIn: action === "checkin" });
      if (data.checkedIn) router.refresh();
    } catch {
      setError("연결을 확인한 뒤 QR 코드를 다시 확인해 주세요.");
    } finally {
      setBusy(false);
    }
  }, [eventId, router]);

  const cameraError = useCallback(() => {
    setCamera(false);
    setError("카메라를 사용할 수 없습니다. 카메라 권한을 확인하거나 QR 이미지를 선택해 주세요.");
  }, []);

  async function readFile(file: File) {
    setBusy(true);
    setResult(null);
    setError("");
    try {
      const image = await createImageBitmap(file);
      try {
        const code = await readQr(image, document.createElement("canvas"));
        if (code) await lookup(code);
        else setError("QR 코드를 찾지 못했습니다. 신청 완료 화면에서 저장한 이미지를 선택해 주세요.");
      } finally {
        image.close();
      }
    } catch {
      setError("이미지를 열지 못했습니다. QR 코드가 있는 PNG 또는 JPG 파일을 선택해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 text-sm">
      <p className="text-muted-foreground">
        {eventId ? "참가자의 QR을 읽고 이름을 확인한 후 체크인을 확정하세요." : "직접 만든 행사의 QR만 확인할 수 있습니다."}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy} className="h-10" onClick={() => {
          setError("");
          setResult(null);
          setCamera(!camera);
        }}>
          <Camera className="size-4" />{camera ? "카메라 끄기" : "카메라로 스캔"}
        </Button>
        <Button type="button" variant="outline" className="h-10" disabled={busy || camera} onClick={() => fileInput.current?.click()}>
          <ImageUp className="size-4" />QR 이미지 선택
        </Button>
        <input hidden type="file" ref={fileInput} accept="image/png,image/jpeg,image/webp" aria-label="QR 이미지 파일"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void readFile(file);
          }} />
      </div>
      {camera && <QrCamera onCode={lookup} onError={cameraError} />}
      <details>
        <summary className="cursor-pointer text-brand">코드 직접 입력</summary>
        <form className="mt-2 flex max-w-lg gap-2" onSubmit={(event) => {
          event.preventDefault();
          const code = String(new FormData(event.currentTarget).get("code")).trim();
          if (code) void lookup(code);
          event.currentTarget.reset();
        }}>
          <input name="code" required autoComplete="off" maxLength={128} aria-label="QR 고유번호"
            className="h-10 min-w-0 flex-1 rounded-sm border border-border bg-background px-3"
            disabled={busy || camera} placeholder="QR에서 읽은 고유번호" />
          <Button type="submit" className="h-10" disabled={busy || camera}>확인</Button>
        </form>
      </details>
      {busy && <p role="status">처리 중입니다.</p>}
      {error && <p role="alert" className="text-red-600 [.dark_&]:text-red-400">{error}</p>}
      {result && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded border border-border bg-card p-3">
          <div>
            <p className="text-xs text-muted-foreground">{result.event.title}</p>
            <p className="mt-1 font-semibold">{result.name} · {result.checkedIn
              ? result.justCheckedIn ? "체크인 완료" : "이미 체크인한 참가자입니다."
              : "참가 신청 확인"}</p>
          </div>
          {!result.checkedIn && (
            <Button type="button" className="h-10" onClick={() => void lookup(result.code, "checkin")}>체크인 확정</Button>
          )}
        </div>
      )}
    </div>
  );
}
