import { useLayoutEffect, useState, type ReactNode } from "react";
import { Moon, Sun } from "lucide-react";

function Appearance() {
  const [dark, setDark] = useState(() => {
    try {
      const theme = localStorage.getItem("theme");
      if (theme === "dark" || theme === "light") return theme === "dark";
    } catch {
      // Browser storage can be disabled. The in-memory control still works.
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  });
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  const label = dark ? "Use light theme" : "Use dark theme";
  return (
    <button
      className="icon ghost"
      title={label}
      aria-label={label}
      onClick={() => {
        setDark(!dark);
        try {
          localStorage.setItem("theme", dark ? "light" : "dark");
        } catch {
          /* This tab will keep the preference until the next reload. */
        }
      }}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}

export function Header({
  children,
  actions,
  home = "#live",
}: {
  children?: ReactNode;
  actions?: ReactNode;
  home?: string;
}) {
  return (
    <header className="mast">
      <div className="wrap mast-inner">
        <a className="brand" href={home} aria-label="ZoneSight live">
          <img
            width={27}
            height={27}
            src={import.meta.env.BASE_URL + "mark.svg"}
            alt=""
          />
          ZoneSight
        </a>
        {children}
        <div className="user-actions">
          {actions}
          <Appearance />
        </div>
      </div>
    </header>
  );
}
