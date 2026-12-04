"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";

type PhoneOrientation = "landscape" | "portrait";
type LockableOrientation = ScreenOrientation & { lock?: (mode: PhoneOrientation) => Promise<void> };
type Session = { element: HTMLElement; native: boolean; orientation?: LockableOrientation };

function unlock(orientation?: LockableOrientation) {
  try {
    orientation?.unlock();
  } catch {
    // The document may already be inactive or the OS may have released the lock.
  }
}

function exitNative(element: HTMLElement) {
  if (document.fullscreenElement === element) return document.exitFullscreen().catch(() => {});
}

export function useWorkspaceFullscreen({ orientationOnPhone }: { orientationOnPhone?: PhoneOrientation } = {}) {
  const ref = useRef<HTMLElement>(null);
  const enterButton = useRef<HTMLButtonElement>(null);
  const exitButton = useRef<HTMLButtonElement>(null);
  const returnScroll = useRef<number | null>(null);
  const session = useRef<Session | null>(null);
  const [active, setActive] = useState(false);

  const release = useCallback(() => {
    const current = session.current;
    if (!current) return;
    session.current = null;
    unlock(current.orientation);
    return exitNative(current.element);
  }, []);

  const exit = useCallback(async () => {
    if (!session.current) return;
    // Restore the normal layout and its scroll position once the native viewport is back.
    await release();
    setActive(false);
  }, [release]);

  async function enter() {
    const element = ref.current;
    if (!element || session.current) return;
    const current: Session = { element, native: false };
    session.current = current;
    returnScroll.current = window.scrollY;
    setActive(true);
    const isPhone = window.matchMedia("(pointer: coarse) and (max-width: 600px), (pointer: coarse) and (max-height: 600px)").matches;
    try {
      // Capacitor's Android WebChromeClient immediately dismisses fullscreen custom views.
      if (Capacitor.getPlatform() !== "android") await element.requestFullscreen?.();
    } catch {
      // The focused layout also works in a normal browser viewport.
    }
    if (session.current !== current) {
      if (!session.current) exitNative(element);
      return;
    }
    current.native = document.fullscreenElement === element;
    const orientation: LockableOrientation | undefined = window.screen.orientation;
    if (!isPhone || !orientationOnPhone || !orientation?.lock) return;
    current.orientation = orientation;
    try {
      await orientation.lock(orientationOnPhone);
      if (!session.current) unlock(orientation);
    } catch {
      // Manual rotation remains available when the browser declines the lock.
      current.orientation = undefined;
    }
  }

  useEffect(() => {
    if (!active) {
      if (returnScroll.current !== null) {
        enterButton.current?.focus({ preventScroll: true });
        window.scrollTo({ top: returnScroll.current, behavior: "instant" });
        returnScroll.current = null;
      }
      return;
    }
    exitButton.current?.focus({ preventScroll: true });
    // In the in-page fallback, keep keyboard and screen-reader navigation inside the workspace.
    const outside: HTMLElement[] = [];
    for (let child = ref.current; child?.parentElement && child !== document.body; child = child.parentElement) {
      for (const sibling of child.parentElement.children) {
        if (sibling !== child && sibling instanceof HTMLElement && !sibling.inert) {
          sibling.inert = true;
          outside.push(sibling);
        }
      }
    }
    return () => { outside.forEach((element) => { element.inert = false; }); };
  }, [active]);

  useEffect(() => {
    function onFullscreenChange() {
      const current = session.current;
      if (!current) return;
      if (document.fullscreenElement === current.element) current.native = true;
      else if (current.native) exit();
    }
    function onBack(event: Event) {
      // A nested dialog (including a portalled chord diagram) handles its own dismissal.
      if (!session.current || event.defaultPrevented || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      exit();
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onBack(event);
    }
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("fretlab:back", onBack);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("fretlab:back", onBack);
      release();
    };
  }, [exit, release]);

  return { ref, active, enter, exit, enterButton, exitButton };
}
