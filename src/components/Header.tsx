"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Container } from "./Container";
import { Icon } from "./Icon";
import { tools } from "@/lib/content";
import { Brand } from "./Brand";
const tracks = tools.find(tool => tool.id === "backingTracks");
const otherTools = tools.filter(tool => tool !== tracks);

export function Header() {
  const path = usePathname().replace(/\/+$/, "") || "/";
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const dropdown = useRef<HTMLDetailsElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    if (dropdown.current) dropdown.current.open = false;
  }, []);
  useEffect(() => {
    function dismissOutside(event: Event) {
      if (event.target instanceof Node && !navigation.current?.contains(event.target)) close();
    }
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("focusin", dismissOutside);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("focusin", dismissOutside);
    };
  }, [close]);
  return (
    <header className="site-header">
      <Container className="header-inner">
        <Link href="/" aria-label="FretLab, accueil" onClick={close}>
          <Brand />
        </Link>
        <nav
          ref={navigation}
          className="header-nav"
          aria-label="Navigation principale"
          onKeyDown={event => {
            if (event.key !== "Escape") return;
            if (open && menuButton.current?.offsetWidth) menuButton.current.focus();
            else if (dropdown.current?.open) dropdown.current.querySelector("summary")?.focus();
            close();
          }}
        >
          {tracks && <Link href={tracks.href} className="header-tracks"
            aria-current={path === tracks.href ? "page" : path.startsWith(tracks.href + "/") ? "location" : undefined}
            onFocus={close} onClick={close}>{tracks.name}</Link>}
          <button
            ref={menuButton}
            className="mobile-toggle"
            aria-expanded={open}
            aria-controls="main-nav"
            onClick={() => open ? close() : setOpen(true)}
          >
            {open ? "Fermer" : "Menu"}
            <Icon name="chevron" size={16} />
          </button>
          <div id="main-nav" className={open ? "main-nav is-open" : "main-nav"}>
            <details ref={dropdown} className="tools-menu"
              onBlur={event => {
                if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget))
                  event.currentTarget.open = false;
              }}>
              <summary className={path.startsWith("/outils") ? "active" : ""}>
                Outils <Icon name="chevron" size={14} />
              </summary>
              <div className="tools-dropdown">
                {otherTools.map(tool => (
                  <Link key={tool.slug} href={tool.href} onClick={close}
                    aria-current={path === tool.href ? "page" : undefined}>
                    <Icon name={tool.icon} size={20} />
                    {tool.name}
                  </Link>
                ))}
              </div>
            </details>
            <Link href="/articles" aria-current={path === "/articles" ? "page" : undefined} onClick={close}>Articles</Link>
            <Link href="/suggestions/" aria-current={path === "/suggestions" ? "page" : undefined} onClick={close}>Suggestions</Link>
            <Link href="/a-propos" aria-current={path === "/a-propos" ? "page" : undefined} onClick={close}>À propos</Link>
          </div>
        </nav>
      </Container>
    </header>
  );
}
