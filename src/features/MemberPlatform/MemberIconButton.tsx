import type { ComponentProps } from "react";
import type { TablerIcon } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@libs/components/ui/tooltip";
import { useMemberLanguage } from "./MemberLanguage";

type Props = Omit<ComponentProps<typeof Button>, "children" | "asChild" | "size" | "aria-label"> & {
  icon: TablerIcon;
  label: string;
  values?: Record<string, string | number>;
  size?: "icon" | "icon-sm" | "icon-xs";
};

export function MemberIconButton({ icon: Icon, label, values, size = "icon-sm", ...props }: Props) {
  const { t } = useMemberLanguage();
  const name = t(label, values);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="ghost" {...props} size={size} aria-label={name}>
          <Icon aria-hidden="true" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{name}</TooltipContent>
    </Tooltip>
  );
}
