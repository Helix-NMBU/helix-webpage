import { useEffect, useState } from "react";
import { avatarFallbackStyle } from "@libs/components/avatar-colors";
import { Avatar, AvatarFallback, AvatarImage } from "@libs/components/ui/avatar";
import { companyLogo } from "./company-logo";
import { loadCompanyLogo } from "./company-logo-cache";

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
      key={logo}
      aria-hidden
      className={sizes[size] + " " + shape + " font-medium ring-1 ring-foreground/10 after:hidden"}
    >
      {logo && <CompanyImage url={logo} />}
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

function CompanyImage({ url }: { url: string }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    const reader = new FileReader();
    let active = true;
    reader.onload = () => setSrc(String(reader.result));
    loadCompanyLogo(url)
      .then((image) => {
        if (active && image) reader.readAsDataURL(image);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      reader.abort();
    };
  }, [url]);

  return src ? (
    <AvatarImage
      src={src}
      alt=""
      draggable={false}
      className="rounded-[inherit] bg-white object-contain p-px"
    />
  ) : null;
}
