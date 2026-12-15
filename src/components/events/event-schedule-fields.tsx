import { eventDateInput } from "@/lib/event-time";
import { parseSchedule, type EventSchedule, type ScheduleInput } from "@/lib/event-status";

export type ScheduleInitial = EventSchedule & { registrationCount: number };

export function readSchedule(form: HTMLFormElement) {
  const values = new FormData(form);
  const input: ScheduleInput = {
    date: String(values.get("date")),
    maxAttendees: Number(values.get("maxAttendees")),
    registrationOpensAt: String(values.get("registrationOpensAt")),
    registrationClosesAt: String(values.get("registrationClosesAt")),
    registrationMode: values.get("registrationMode") as ScheduleInput["registrationMode"],
    registrationForm: values.get("registrationForm") as ScheduleInput["registrationForm"],
  };
  parseSchedule(input);
  return input;
}

const field = "mt-1.5 block h-11 w-full min-w-0 rounded-[3px] border border-border bg-background px-3 text-base text-foreground outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 sm:text-sm";
const label = "block min-w-0 text-sm font-medium";

export function EventScheduleFields({ initial }: { initial?: ScheduleInitial }) {
  const count = initial?.registrationCount ?? 0;
  return (
    <fieldset className="min-w-0 border-y border-border py-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-1">
        <h3 className="text-sm font-bold">행사 일정 및 참가 신청</h3>
        <span className="text-xs text-muted-foreground">인도 시간 기준 (IST)</span>
      </div>
      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
        <label className={label}>
          행사 일시
          <input name="date" type="datetime-local" className={field} required
            defaultValue={initial ? eventDateInput(initial.date) : ""} />
        </label>
        <label className={label}>
          참가 정원 (명)
          {initial && <span className="ml-2 text-xs font-normal text-muted-foreground">현재 {count}명 신청</span>}
          <input name="maxAttendees" type="number" min={Math.max(1, count)} max={2147483647}
            step={1} className={field} required defaultValue={initial?.maxAttendees ?? 50} />
        </label>
        <label className={label}>
          접수 시작
          <input name="registrationOpensAt" type="datetime-local" className={field}
            defaultValue={initial?.registrationOpensAt ? eventDateInput(initial.registrationOpensAt) : ""} />
          <span className="mt-1 block text-xs font-normal text-muted-foreground">비워 두면 바로 접수합니다.</span>
        </label>
        <label className={label}>
          접수 마감
          <input name="registrationClosesAt" type="datetime-local" className={field}
            defaultValue={initial?.registrationClosesAt ? eventDateInput(initial.registrationClosesAt) : ""} />
          <span className="mt-1 block text-xs font-normal text-muted-foreground">비워 두면 행사 시작과 함께 마감합니다.</span>
        </label>
      </div>
      <label className={`${label} mt-4`}>
        참가 신청 양식
        <select name="registrationForm" className={field} defaultValue={initial?.registrationForm ?? "AUTO"}>
          <option value="AUTO">행사 제목에 따라 자동 선택</option>
          <option value="STANDARD">일반 행사</option>
          <option value="GOLF">골프대회</option>
        </select>
        <span className="mt-1 block text-xs font-normal text-muted-foreground">
          자동 선택 시 제목에 ‘골프대회’ 또는 ‘골프 대회’가 있으면 골프대회 신청서를 사용합니다.
        </span>
      </label>
      <fieldset className="mt-4">
        <legend className="mb-1 text-sm font-medium">접수 상태</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-1">
          {([["AUTO", "일정에 따라 접수"], ["CLOSED", "접수 마감"], ["ENDED", "행사 종료"]] as const).map(([mode, text]) => (
            <label key={mode} className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
              <input type="radio" name="registrationMode" value={mode} className="size-4 accent-brand"
                defaultChecked={mode === (initial?.registrationMode ?? "AUTO")} />
              {text}
            </label>
          ))}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          정원이 차면 자동 마감됩니다. 접수를 다시 받으려면 ‘일정에 따라 접수’를 선택하고 기간과 정원을 확인하세요.
        </p>
      </fieldset>
    </fieldset>
  );
}
