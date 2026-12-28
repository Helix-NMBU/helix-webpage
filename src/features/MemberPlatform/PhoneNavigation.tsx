import { IconCheckbox, IconSmartHome } from "@tabler/icons-react";
import { useLocation } from "react-router-dom";
import { Avatar, AvatarFallback } from "@libs/components/ui/avatar";
import { avatarFallbackStyle } from "@libs/components/avatar-colors";
import { Button } from "@libs/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@libs/components/ui/dropdown-menu";
import { accountInitials } from "./account";
import { destinationLink } from "./destination-link";
import { useMemberAccount } from "./MemberAccountContext";
import { useMemberLanguage, type PlatformLanguage } from "./MemberLanguage";
import { useMemberTheme, type MemberTheme } from "./MemberTheme";

const pages = [
  { title: "Home", url: "/", icon: IconSmartHome },
  { title: "My tasks", url: "/tasks", icon: IconCheckbox },
];

/** Phones reach only the pages in phone-routes.ts. Profile and Settings stay on wider screens. */
export function PhoneNavigation({ disabled, onNavigate, onSignOut }: {
  disabled: boolean;
  onNavigate: (to: string, opener?: HTMLElement) => void;
  onSignOut: () => void;
}) {
  const { t, language, setLanguage } = useMemberLanguage();
  const { theme, setTheme } = useMemberTheme();
  const { pathname } = useLocation();
  const account = useMemberAccount();
  const name = account?.name || account?.email || t("Helix member");
  return (
    <header className="sticky top-0 z-30 flex items-center gap-1 border-b bg-background px-2 py-1">
      <nav aria-label={t("Main navigation")} className="flex min-w-0 flex-1 gap-1">
        {pages.map(({ title, url, icon: Icon }) => {
          const current = url === "/" ? pathname === "/" : pathname.startsWith(url);
          return (
            <a
              key={url}
              {...destinationLink(url, disabled, onNavigate)}
              aria-current={current ? "page" : undefined}
              className={`flex h-11 min-w-0 items-center gap-2 rounded-md px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring ${current ? "bg-muted font-medium" : "text-muted-foreground"}`}
            >
              <Icon aria-hidden="true" className="size-5 shrink-0" />
              <span className="truncate">{t(title)}</span>
            </a>
          );
        })}
      </nav>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="size-11 rounded-full p-0" aria-label={t("Account menu")}>
            <Avatar className="size-8">
              <AvatarFallback aria-hidden="true" data-initials={accountInitials(name)} className="before:content-[attr(data-initials)]" style={avatarFallbackStyle(account?.email || name)} />
            </Avatar>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="truncate">{name}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>{t("Language")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup aria-label={t("Language")} value={language} onValueChange={value => setLanguage(value as PlatformLanguage)}>
            <DropdownMenuRadioItem value="en" lang="en">English</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="nb" lang="nb">Norsk bokmål</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>{t("Appearance")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup aria-label={t("Appearance")} value={theme} onValueChange={value => setTheme(value as MemberTheme)}>
            <DropdownMenuRadioItem value="light">{t("Light")}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark">{t("Dark")}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="system">{t("System")}</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={disabled} onSelect={onSignOut}>{t("Sign out")}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
