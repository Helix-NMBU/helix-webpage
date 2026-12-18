export function TeamSwitcher() {
  return (
    <div className="flex min-w-0 items-center gap-2 pl-2 group-data-[collapsible=icon]:pl-0">
      <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#002ec4]">
        <img src="/Vector.png" alt="" className="h-4 w-3 object-contain" />
      </div>
      <span className="truncate text-base font-semibold tracking-tight group-data-[collapsible=icon]:sr-only">
        Helix NMBU
      </span>
    </div>
  );
}
