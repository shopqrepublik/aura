"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

// The only client code of the homepage. These are demonstrations: none of them
// calls recognition or sends an analytics or advertising event.

/** Menu that closes after a choice, on Escape and on a click outside. */
export function MobileMenu({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = () => { if (ref.current) ref.current.open = false; };
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element;
      if (!ref.current?.contains(target) || target.closest("a")) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !ref.current?.open) return;
      close();
      ref.current.querySelector("summary")?.focus();
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("click", onClick); document.removeEventListener("keydown", onKey); };
  }, []);
  return (
    <details className="hp-menu" ref={ref}>
      <summary aria-label={label}><span aria-hidden="true" /></summary>
      <div className="hp-menu-panel">{children}</div>
    </details>
  );
}

/** Normal / Simple / Kids, all three texts present in the server HTML. */
export function ModeTabs({ label, modes, panels, children }: { label: string; modes: readonly string[]; panels: readonly ReactNode[]; children: ReactNode }) {
  const [active, setActive] = useState(0);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const move = (to: number) => { setActive(to); tabs.current[to]?.focus(); };
  return (
    <>
      <div className="hp-tabs" role="tablist" aria-label={label}>
        {modes.map((mode, index) => (
          <button
            key={mode} type="button" role="tab" id={`hp-mode-${index}`} aria-controls={`hp-mode-panel-${index}`}
            aria-selected={active === index} tabIndex={active === index ? 0 : -1}
            ref={(node) => { tabs.current[index] = node; }}
            onClick={() => setActive(index)}
            onKeyDown={(event) => {
              const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? modes.length - 1 : 0;
              if (step) { event.preventDefault(); move((index + step) % modes.length); }
            }}
          >{mode}</button>
        ))}
      </div>
      {children}
      <div className="hp-panels">
        {panels.map((panel, index) => (
          <div key={modes[index]} role="tabpanel" id={`hp-mode-panel-${index}`} aria-labelledby={`hp-mode-${index}`} data-active={active === index}>{panel}</div>
        ))}
      </div>
    </>
  );
}

export type ComparisonRow = { id: string; count: string; label: string; category?: string };

/** Cycles through sets that the production comparison engine computed at build time. */
export function Comparisons({ sets, button, question }: { sets: readonly ComparisonRow[][]; button: string; question: string }) {
  const [index, setIndex] = useState(0);
  return (
    <>
      <ul className="hp-compare" aria-live="polite">
        {sets[index].map((row) => (
          <li key={row.id}><strong>{row.count}</strong><span>{row.label}</span>{row.category && <small>{row.category}</small>}</li>
        ))}
      </ul>
      <div className="hp-value-actions">
        {sets.length > 1 && <button type="button" className="hp-outline" onClick={() => setIndex((index + 1) % sets.length)}>{button}</button>}
        <p>{question}</p>
      </div>
    </>
  );
}

export function Discovery({ missions, reveal, clue, copy, copied, failed, text }: { missions: readonly string[]; reveal: string; clue: string; copy: string; copied: string; failed: string; text: string }) {
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState("");
  const copyExample = () => {
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(() => setFeedback(copied), () => setFeedback(failed));
  };
  return (
    <>
      {missions.map((mission) => <label key={mission} className="hp-mission"><input type="checkbox" /><span>{mission}</span></label>)}
      <button type="button" className="hp-link hp-reveal" aria-expanded={open} aria-controls="hp-clue" onClick={() => setOpen(!open)}>{reveal}</button>
      <p id="hp-clue" className="hp-clue" hidden={!open}>{clue}</p>
      <button type="button" className="hp-outline hp-copy" onClick={copyExample}>{copy}</button>
      <p className="hp-feedback" role="status">{feedback}</p>
    </>
  );
}

export type DirectoryCity = { city: string; museums: { href: string; name: string; search: string }[] };

/** Every link is in the server HTML; small screens start with the list folded (home.css). */
export function MuseumDirectory({ cities, browse, close, search, none }: { cities: readonly DirectoryCity[]; browse: string; close: string; search: string; none: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const needle = query.trim().toLocaleLowerCase();
  const matches = (value: string) => value.toLocaleLowerCase().includes(needle);
  const visible = cities.map(({ city, museums }) => ({ city, museums: museums.filter((museum) => matches(museum.search)) })).filter(({ museums }) => museums.length);
  return (
    <div className="hp-directory" data-open={open}>
      <button type="button" className="hp-link hp-directory-toggle" aria-expanded={open} aria-controls="hp-directory-list" onClick={() => setOpen(!open)}>{open ? close : browse}</button>
      <div id="hp-directory-list" className="hp-directory-list">
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={search} aria-label={search} />
        <div className="hp-cities">
          {visible.map(({ city, museums }) => (
            <div key={city} className="hp-city">
              <h3>{city}</h3>
              <ul>{museums.map((museum) => <li key={museum.href}><a href={museum.href}>{museum.name}</a></li>)}</ul>
            </div>
          ))}
        </div>
        {!visible.length && <p role="status">{none}</p>}
      </div>
    </div>
  );
}
