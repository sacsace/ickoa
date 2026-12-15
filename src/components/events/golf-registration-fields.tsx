import { useState } from "react";
import { golfFees, golfSlots } from "@/lib/golf-registration";

const field = "mt-1.5 block h-11 w-full rounded border border-border bg-background px-3 text-base font-normal outline-none focus:border-brand focus:ring-2 focus:ring-brand/15";
const choice = "flex min-h-10 cursor-pointer items-center gap-2.5";
const mark = <span className="text-red-600 [.dark_&]:text-red-400" aria-hidden="true">*</span>;

function SingleChoice({ name, label, options }: { name: string; label: string; options: string[] }) {
  return (
    <fieldset>
      <legend className="font-medium">{label} {mark}</legend>
      <div className="mt-1 flex flex-wrap gap-x-8">
        {options.map((option) => (
          <label key={option} className={choice}>
            <input type="radio" name={name} value={option} required className="size-4 accent-brand" />
            {option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function GolfRegistrationFields({ applicant }: {
  applicant: { name: string | null; phone: string | null; email: string | null } | null;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  return (
    <div className="space-y-5 text-sm">
      <p className="text-xs text-muted-foreground">{mark} 표시는 필수 항목입니다.</p>
      <label className="block font-medium">
        이메일 {mark}
        <input name="email" type="email" autoComplete="email" required maxLength={254}
          defaultValue={applicant?.email ?? ""} className={field} placeholder="이메일 주소" />
      </label>
      <label className="block font-medium">
        이름 {mark}
        <input name="name" autoComplete="name" required maxLength={80}
          defaultValue={applicant?.name ?? ""} className={field} />
      </label>
      <SingleChoice name="gender" label="성별" options={["남성", "여성"]} />
      <label className="block font-medium">
        전화번호 {mark}
        <input name="phone" type="tel" autoComplete="tel" required maxLength={32}
          defaultValue={applicant?.phone ?? ""} placeholder="예) 95000-10000" className={field} />
      </label>
      <label className="block font-medium">
        카카오톡 아이디 {mark}
        <span className="ml-2 text-xs font-normal text-muted-foreground">대회 공식 카톡방 초대용</span>
        <input name="kakaoId" required maxLength={80} autoComplete="off" className={field} />
      </label>
      <fieldset className="border-t border-border pt-4">
        <legend className="float-left mb-1 w-full font-medium">참석 희망 슬롯 {mark}</legend>
        <p className="clear-both text-xs text-muted-foreground">인도 시간 기준으로 가능한 시간을 모두 선택하세요. 한 자리만 신청됩니다.</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {golfSlots.map((slot, index) => (
            <label key={slot} className={`${choice} rounded border border-border px-3 py-1 has-checked:border-brand has-checked:bg-brand/5`}>
              <input type="checkbox" name="preferredSlots" value={slot} className="size-4 accent-brand"
                checked={selected.includes(slot)} required={index === 0 && !selected.length}
                onChange={(e) => setSelected(e.target.checked ? [...selected, slot] : selected.filter((value) => value !== slot))} />
              {slot} 시작
            </label>
          ))}
        </div>
      </fieldset>
      <div className="rounded-md bg-secondary p-4 text-secondary-foreground">
        <p className="font-semibold">대회 참가비 · 현장 현금 결제 {mark}</p>
        <dl className="my-2 space-y-1 tabular-nums">
          <div className="flex justify-between"><dt>일반 참가자</dt><dd>INR {golfFees.standard.toLocaleString("en-IN")}</dd></div>
          <div className="flex justify-between"><dt>코스모 TNGF 회원</dt><dd>INR {golfFees.member.toLocaleString("en-IN")}</dd></div>
        </dl>
        <p className="text-xs">두 금액 모두 캐디피가 포함되어 있습니다.</p>
        <label className={`${choice} mt-2 border-t border-current/15 pt-2`}>
          <input type="checkbox" name="feeConfirmed" value="예" required className="size-4 shrink-0 accent-brand" />
          참가비와 현장 현금 결제 안내를 확인했습니다.
        </label>
      </div>
      <SingleChoice name="tngfMember" label="코스모 TNGF 회원이십니까?" options={["예", "아니요"]} />
      <label className={`${choice} border-t border-border pt-4 leading-relaxed`}>
        <input type="checkbox" name="consent" value="예" required className="size-4 shrink-0 accent-brand" />
        <span>한인 골프대회 참가 신청과 대회 운영을 위한 개인정보 제공에 동의합니다. {mark}</span>
      </label>
    </div>
  );
}
