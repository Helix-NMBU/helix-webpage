import type { ComponentProps } from "react";
import { PhoneInput } from "@libs/components/ui/phone-input";

type Props = Pick<ComponentProps<"input">, "id" | "required" | "aria-describedby"> & {
  value: string;
  onChange: (digits: string) => void;
  allowBankAccount?: boolean;
};

// Finance accepts only Norwegian national digits. The combined destination field
// also accepts an 11-digit account, so wait for eight digits before showing +47.
export function RefundPhoneInput({ value, onChange, allowBankAccount, ...props }: Props) {
  const account = allowBankAccount && !/^\d{8}$/.test(value);
  return (
    <PhoneInput
      {...props}
      value={{ country: "NO", national: value, changed: false }}
      onChange={(next) => onChange(next.national.replace(/^(?:\+|00)47(?=\d{8}$)/, ""))}
      countryMode={account ? "hidden" : "fixed"}
      placeholder={allowBankAccount ? "Bank account or phone number" : "xxx-xx-xxx"}
      autoComplete={allowBankAccount ? "off" : "tel-national"}
      inputMode="numeric"
    />
  );
}
