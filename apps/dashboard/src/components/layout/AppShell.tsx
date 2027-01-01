import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import {
  BookOpen,
  CreditCard,
  KeyRound,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  Settings,
  Smartphone,
  X,
} from "lucide-react";
import { BRAND_NAME } from "@/brand";
import { ThemeToggle } from "./ThemeToggle";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const links = [
  { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/sessions", label: "Sessions", icon: Smartphone },
  { to: "/messages", label: "Messages", icon: MessageSquareText },
  { to: "/docs", label: "Quickstart", icon: BookOpen },
  { to: "/settings/billing", label: "Billing", icon: CreditCard },
  { to: "/settings/tokens", label: "API tokens", icon: KeyRound },
  { to: "/settings", label: "Settings", icon: Settings, end: true },
];

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <>
      {links.map((link) => {
        const Icon = link.icon;
        return (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted hover:bg-accent-soft hover:text-ink",
                isActive && "bg-accent-soft font-medium text-ink",
              )
            }
          >
            <Icon className="h-4 w-4" />
            {link.label}
          </NavLink>
        );
      })}
    </>
  );
}

export function AppShell() {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="border-b border-line bg-panel/90 backdrop-blur lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-3 px-4 py-4">
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-semibold tracking-tight text-ink">
              {BRAND_NAME}
            </p>
            <p className="text-xs text-muted">Operator console</p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <ThemeToggle />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label={open ? "Close menu" : "Open menu"}
              onClick={() => setOpen((value) => !value)}
            >
              {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </Button>
          </div>
        </div>
        <nav
          className={cn("flex-col gap-1 px-3 pb-4 lg:flex", open ? "flex" : "hidden lg:flex")}
          aria-label="Main"
        >
          <NavItems onNavigate={() => setOpen(false)} />
        </nav>
      </aside>
      <div className="flex min-h-screen flex-col">
        <div className="border-b border-line bg-panel/70 px-4 py-2 text-xs text-muted sm:px-8">
          Unofficial WhatsApp API. Not affiliated with WhatsApp or Meta. Linking a number carries
          ban risk.
        </div>
        <main className="flex-1 px-4 py-6 sm:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
