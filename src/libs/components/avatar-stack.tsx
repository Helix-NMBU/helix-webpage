import type { ComponentProps } from "react";
import { cn } from "@libs/lib/utils";
import { AvatarGroup, AvatarGroupCount } from "./ui/avatar";

/**
 * The shadcn avatar group for small avatars, in the proportions it has at its default size: each covers a quarter of the one before it.
 * The gaps are cut out instead of drawn, so they fit any background. The cut-out follows the size of the avatar.
 */
export function AvatarStack({ className, ...props }: ComponentProps<typeof AvatarGroup>) {
  return <AvatarGroup className={cn("-space-x-1.5 *:data-[slot=avatar]:ring-0 [&>*:not(:last-child)]:[mask-image:radial-gradient(56%_56%_at_125%_50%,transparent_98%,black)]", className)} {...props} />;
}

/** How many more there are. */
export function AvatarStackCount({ className, ...props }: ComponentProps<typeof AvatarGroupCount>) {
  return <AvatarGroupCount className={cn("text-[10px] ring-0", className)} {...props} />;
}
