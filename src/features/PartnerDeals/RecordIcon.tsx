import { avatarFallbackStyle } from "@libs/components/avatar-colors";
import { Avatar, AvatarFallback, AvatarImage } from "@libs/components/ui/avatar";
import { companyDomain } from "./directory-fields";

const sizes = {
  row: "size-[18px] text-[10px]",
  record: "size-9 text-base",
  card: "size-6 text-xs",
};

function logoUrl(website?: string) {
  const host = website && companyDomain(website);
  // Only send a public hostname to the image service, never the pasted URL or deal details.
  if (!host || /\.(?:\d+|local|localhost|internal|lan|test|example|invalid|home|arpa|onion)$/.test(host))
    return undefined;
  return "https://icon.horse/icon/" + host + "/128?fallback=404";
}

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
  const src = person ? undefined : logoUrl(domain);
  const shape = person ? "rounded-full" : size === "card" ? "rounded-[7px]" : "rounded-[5px]";
  return (
    <Avatar
      key={src}
      aria-hidden
      className={sizes[size] + " " + shape + " font-medium ring-1 ring-foreground/10 after:hidden"}
    >
      {src && (
        <AvatarImage
          src={src}
          alt=""
          draggable={false}
          referrerPolicy="no-referrer"
          crossOrigin="anonymous"
          className="rounded-[inherit] bg-white object-contain p-px"
        />
      )}
      <AvatarFallback
        className="rounded-[inherit] text-[length:inherit] before:content-[attr(data-initials)]"
        data-initials={name.trim()[0]?.toUpperCase()}
        style={avatarFallbackStyle(id)}
      />
    </Avatar>
  );
}
