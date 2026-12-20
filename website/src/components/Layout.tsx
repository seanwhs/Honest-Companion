import { NavLink, Link } from "react-router-dom";
import { BookOpen, GraduationCap, Library, Gamepad2, UploadCloud, Info, Bot } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Home", icon: BookOpen },
  { to: "/library", label: "Library", icon: Library },
  { to: "/checklists", label: "Checklists", icon: GraduationCap },
  { to: "/arena", label: "3D Arena", icon: Gamepad2 },
  { to: "/upload", label: "Upload", icon: UploadCloud },
  { to: "/about", label: "About", icon: Info },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="container flex h-14 items-center gap-2">
          <Link to="/" className="flex items-center gap-2 mr-4">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Bot className="h-5 w-5" />
            </span>
            <span className="font-bold text-sm sm:text-base leading-tight">
              The Honest Companion
              <span className="hidden sm:inline text-muted-foreground font-normal"> · learning portal</span>
            </span>
          </Link>
          <nav className="flex items-center gap-1 overflow-x-auto">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                className={({ isActive }) =>
                  cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground hover:bg-secondary",
                  )
                }
              >
                <Icon className="h-4 w-4" />
                <span className="hidden xs:inline sm:inline">{label}</span>
              </NavLink>
            ))}
          </nav>
          <span className="ml-auto hidden md:inline-flex rounded-full border border-border px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
            Draft Edition
          </span>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-border py-6 text-center text-xs text-muted-foreground">
        The Honest Companion Suite · Draft Edition · Grounded in SycoBench-600 (ACL 2026 Findings) and the
        ageing-Singapore companion analysis · Built with React 19 + Tailwind + R3F
      </footer>
    </div>
  );
}
