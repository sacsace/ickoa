export function OwnEntry({ mine }: { mine: boolean }) {
  return mine ? (
    <span className="mr-1.5 inline-block whitespace-nowrap rounded-[3px] bg-secondary px-1.5 py-0.5 align-middle text-[11px] font-semibold leading-4 tracking-normal text-secondary-foreground">
      내가 등록
    </span>
  ) : null;
}
