import type { ReactNode } from "react";
import { Label } from "@libs/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";

export function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return <div className="space-y-2"><Label htmlFor={id}>{label}</Label>{children}</div>;
}

export function Choice({ id, value, onChange, options, disabled = false, ariaLabel }: { id: string; value: string; onChange: (value: string) => void; options: { value: string; label: string; icon?: ReactNode }[]; disabled?: boolean; ariaLabel?: string }) {
  return <Select value={value} onValueChange={onChange} disabled={disabled}><SelectTrigger id={id} aria-label={ariaLabel} className="w-full"><SelectValue>{options.find(option => option.value === value)?.label}</SelectValue></SelectTrigger><SelectContent>{options.map(option => <SelectItem key={option.value} value={option.value}><span className="flex items-center gap-2">{option.icon}{option.label}</span></SelectItem>)}</SelectContent></Select>;
}
