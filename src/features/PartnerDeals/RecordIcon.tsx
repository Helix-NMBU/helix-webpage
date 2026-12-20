import { avatarFallbackStyle } from "@libs/components/avatar-colors";
import { Avatar, AvatarFallback, AvatarImage } from "@libs/components/ui/avatar";
import { companyLogo } from "./company-logo";

const sizes = {
  row: "size-[18px] text-[10px]",
  record: "size-9 text-base",
  card: "size-6 text-xs",
};

export function RecordIcon({
  id,
  name,
  domain,
  person = false,
  size = "row",
}: {
  id: string;
  name: string;
  domain?: string;
  person?: boolean;
  size?: keyof typeof sizes;
}) {
  const initial = name.trim()[0]?.toUpperCase();
  const logo = person ? undefined : companyLogo(domain);
  const shape = person ? "rounded-full" : size === "card" ? "rounded-[7px]" : "rounded-[5px]";
  return (
    <Avatar
      key={logo?.src}
      aria-hidden
      className={sizes[size] + " " + shape + " font-medium ring-1 ring-foreground/10 after:hidden"}
    >
      {logo && (
        <AvatarImage
          src={logo.src}
          alt=""
          draggable={false}
          referrerPolicy="no-referrer"
          crossOrigin="anonymous"
          className={"rounded-[inherit] object-contain p-px " + (logo.dark ? "bg-zinc-900" : "bg-white")}
        />
      )}
      <AvatarFallback
        className="rounded-[inherit] text-[length:inherit] before:content-[attr(data-initials)]"
        data-initials={size === "row" ? initial : undefined}
        style={avatarFallbackStyle(id)}
      >
        {size !== "row" && initial}
      </AvatarFallback>
    </Avatar>
  );
}
