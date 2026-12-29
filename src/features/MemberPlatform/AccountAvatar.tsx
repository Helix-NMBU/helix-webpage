import { avatarFallbackStyle } from "@libs/components/avatar-colors";
import { avatarImageSource } from "@libs/components/avatar-image";
import { Avatar, AvatarFallback, AvatarImage } from "@libs/components/ui/avatar";
import { accountInitials } from "./account";
import { useMemberAccount } from "./MemberAccountContext";

/** The signed-in member's photo, or initials when there is none. The name is always shown or labelled beside it. */
export function AccountAvatar({ name, email, className, fallbackClassName = "" }: {
  name: string;
  email?: string;
  className?: string;
  fallbackClassName?: string;
}) {
  const account = useMemberAccount();
  const src = avatarImageSource(account?.avatarUrl);
  return (
    <Avatar className={className}>
      {src && <AvatarImage src={src} alt="" referrerPolicy="no-referrer" />}
      <AvatarFallback
        aria-hidden="true"
        data-initials={accountInitials(name)}
        className={`before:content-[attr(data-initials)] ${fallbackClassName}`}
        style={avatarFallbackStyle(account?.email || email || name)}
      />
    </Avatar>
  );
}
