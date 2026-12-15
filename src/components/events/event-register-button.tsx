"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CheckCircle2, Download, QrCode, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { eventDateInput } from "@/lib/event-time";
import { eventFileName } from "@/lib/event-download";
import { usesGolfForm } from "@/lib/golf-registration";
import { GolfRegistrationFields } from "@/components/events/golf-registration-fields";
import { registrationLabels, registrationStatus, type EventSchedule } from "@/lib/event-status";
import { cn } from "@/lib/utils";

type Applicant = { name: string | null; phone: string | null; email: string | null };
type Props = {
  eventId: string;
  title: string;
  schedule: EventSchedule;
  count: number;
  registered: boolean;
  applicant: Applicant | null;
  initialNow: number;
  className?: string;
};

const field = "mt-1.5 h-11 w-full rounded-[3px] border border-border bg-background px-3 text-base font-normal outline-none focus:border-brand focus:ring-2 focus:ring-brand/15";

function formatTime(date: Date) {
  return eventDateInput(date).replace("T", " ").replaceAll("-", ".");
}

export function EventRegisterButton({
  eventId, title, schedule, count, registered, applicant, initialNow, className,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const login = `/login?callbackUrl=${encodeURIComponent(pathname || "/events")}`;
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [qr, setQr] = useState("");
  const [now, setNow] = useState(initialNow);
  const state = registrationStatus(schedule, count, now);
  const { date, registrationOpensAt: opens, registrationClosesAt: closes } = schedule;
  const confirmed = registered || !!qr;
  const golf = usesGolfForm(title, schedule.registrationForm);

  // Update a page left open across a start or deadline without polling the server.
  useEffect(() => {
    const next = Math.min(...[opens, closes, date].map((d) => d?.getTime() ?? 0).filter((t) => t > now));
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(2147483647, Math.max(0, next - Date.now())));
    return () => window.clearTimeout(timer);
  }, [opens, closes, date, now]);

  async function requestQr(info?: FormData) {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId, ...(info && Object.fromEntries(info)),
          ...(info && golf && { preferredSlots: info.getAll("preferredSlots") }),
        }),
      });
      if (response.status === 401) {
        router.push(login);
        return;
      }
      const data = await response.json();
      if (!response.ok || !data.qrDataUrl) {
        setError(data.error || "신청을 처리할 수 없습니다.");
        if (response.status === 409) router.refresh();
        return;
      }
      setQr(data.qrDataUrl);
      if (info) router.refresh();
    } catch {
      setError("연결을 확인한 뒤 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  }

  function openDialog() {
    setError("");
    dialog.current?.showModal();
    if (confirmed && !qr) void requestQr();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "open") void requestQr(new FormData(event.currentTarget));
  }

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
        <span className={cn("font-semibold", state === "open" ? "text-brand" : "text-muted-foreground")}>
          {registrationLabels[state]}
        </span>
        <span className="text-muted-foreground">인도 시간 기준</span>
      </div>
      <dl className="space-y-1 text-[13px] tabular-nums">
        {opens && (
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">접수 시작</dt>
            <dd>{formatTime(opens)}</dd>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <dt className="text-muted-foreground">접수 마감</dt>
          <dd>{formatTime(closes ?? date)}</dd>
        </div>
      </dl>
      {confirmed ? (
        <Button type="button" className="h-10 w-full" onClick={openDialog}>
          <QrCode className="size-4" />신청 완료 · QR 보기
        </Button>
      ) : state !== "open" ? (
        <Button type="button" className="h-10 w-full bg-muted text-muted-foreground disabled:opacity-100" disabled>
          {registrationLabels[state]}
        </Button>
      ) : !applicant ? (
        <Link href={login} className="flex h-10 items-center justify-center rounded-[3px] bg-brand text-sm font-semibold text-white hover:bg-brand-dark">
          로그인 후 참가 신청
        </Link>
      ) : (
        <Button type="button" className="h-10 w-full" onClick={openDialog}>참가 신청</Button>
      )}

      <dialog
        ref={dialog}
        aria-labelledby={heading}
        onCancel={(e) => { if (loading) e.preventDefault(); }}
        className={cn("fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto overscroll-contain rounded-lg bg-card p-0 text-foreground shadow-xl backdrop:bg-black/50",
          golf && !confirmed && "max-w-xl")}
      >
        <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 id={heading} className="text-lg font-bold">{confirmed ? "참가 신청 완료" : golf ? "골프대회 참가 신청" : "참가 신청"}</h2>
            <p className="mt-1 break-words text-sm text-muted-foreground">{title}</p>
            <p className="mt-1 text-xs text-muted-foreground">{formatTime(date)} (인도 시간)</p>
          </div>
          <button type="button" aria-label="닫기" disabled={loading} onClick={() => dialog.current?.close()}
            className="-mr-2 flex size-9 shrink-0 items-center justify-center rounded hover:bg-muted">
            <X className="size-5" />
          </button>
        </header>
        {confirmed ? (
          <div className="space-y-4 p-5 text-center">
            {qr && (
              <>
                <Image src={qr} alt="행사 체크인 QR 코드" width={208} height={208} className="mx-auto" unoptimized />
                <p className="flex items-center justify-center gap-2 text-sm">
                  <CheckCircle2 className="size-4 text-brand" /> 행사장에서 이 코드를 보여주세요.
                </p>
              </>
            )}
            {loading && <p role="status">QR 코드를 불러오는 중입니다.</p>}
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" className={cn("h-11 px-6", !qr && "w-full")}
                onClick={() => dialog.current?.close()}>닫기</Button>
              {qr && (
                <a href={qr} download={eventFileName(title, date, "QR.png")}
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-[3px] bg-brand px-3 text-sm font-semibold text-background hover:bg-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                  <Download className="size-4" aria-hidden="true" />
                  QR 코드 다운로드
                </a>
              )}
            </div>
          </div>
        ) : (
          <form className="space-y-4 p-5" onSubmit={submit} onInput={() => setError("")}>
            {golf ? <GolfRegistrationFields applicant={applicant} /> : <>
            <label className="block text-sm font-medium">
              이름
              <input name="name" autoComplete="name" required maxLength={80} defaultValue={applicant?.name ?? ""} className={field} />
            </label>
            <label className="block text-sm font-medium">
              연락처
              <input type="tel" name="phone" autoComplete="tel" required maxLength={32} defaultValue={applicant?.phone ?? ""}
                placeholder="휴대전화 번호" className={field} />
            </label>
            <label className="block text-sm font-medium">
              이메일 <span className="font-normal text-muted-foreground">(선택)</span>
              <input type="email" name="email" autoComplete="email" maxLength={254} defaultValue={applicant?.email ?? ""} className={field} />
            </label>
            </>}
            <p className="text-xs leading-relaxed text-muted-foreground">
              회원 한 명당 한 자리만 신청할 수 있습니다. 입력한 정보는 행사 작성자만 확인할 수 있습니다.
            </p>
            {error || state !== "open" ? (
              <p role="alert" className="text-sm text-red-600 [.dark_&]:text-red-400">{error || registrationLabels[state]}</p>
            ) : null}
            <div className="flex gap-2">
              <Button type="button" variant="secondary" className="h-11 px-6" onClick={() => dialog.current?.close()} disabled={loading}>취소</Button>
              <Button type="submit" className="h-11 flex-1" disabled={loading || state !== "open"}>
                {loading ? "신청 중…" : "신청 확정"}
              </Button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
