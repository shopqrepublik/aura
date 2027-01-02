import Image from "next/image";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";
import { Comparisons, Discovery, MobileMenu, ModeTabs, MuseumDirectory } from "@/components/landing/HomeIslands";
import LandingVisitLink from "@/components/landing/LandingVisitLink";
import { HOME_COPY, type HomeLink } from "@/components/landing/home-copy";
import { GUIDE_COUNTS, comparisonSets, directory, featured } from "@/components/landing/home-data";
import { QR } from "@/components/landing/home-qr";
import "@/components/landing/home.css";
import Link from "@/components/seo/SeoLink";
import { LOCALES, SITE_URL, type SeoLocale } from "@/lib/seo-content";

// Not preloaded: it would compete with the hero picture on a slow connection.
const inter = Inter({ subsets: ["latin"], variable: "--font-home-sans", display: "swap", preload: false });
const LANGUAGE: Record<SeoLocale, readonly [string, string, string]> = { en: ["EN", "English", "en"], fr: ["FR", "Français", "fr"], "zh-hans": ["中文", "简体中文", "zh-Hans"] };

export default function HomePage({ locale }: { locale: SeoLocale }) {
  const c = HOME_COPY[locale];
  const visitHref = `/visit?from=organic&landing=home&locale=${locale}`;
  const atlasHref = `/${locale}/museums`;
  const links: Record<HomeLink, string> = { scan: visitHref, atlas: atlasHref, louvre: `${atlasHref}/musee-du-louvre` };
  const anchors = [["#how", c.nav.how], ["#value", c.nav.value], ["#museums", c.nav.museums], ["#faq", c.nav.faq]] as const;
  const [museumCount] = GUIDE_COUNTS;
  const arrow = <span className="hp-arrow" aria-hidden="true">→</span>;
  const qr = <div className="hp-qr"><svg viewBox={`-3 -3 ${QR[locale].size + 6} ${QR[locale].size + 6}`} role="img" aria-label={c.qr.alt} shapeRendering="crispEdges"><path d={QR[locale].path} /></svg><p>{c.qr.text}</p></div>;

  return (
    <div className={`hp ${inter.variable}`}>
      <header className="hp-top">
        <div className="hp-wrap hp-nav">
          <Link className="hp-wordmark" href={`/${locale}`}>ELYIO</Link>
          <nav className="hp-anchors" aria-label={c.nav.label}>{anchors.map(([href, label]) => <a key={href} href={href}>{label}</a>)}</nav>
          <nav className="hp-languages" aria-label={c.nav.language}>
            {LOCALES.map((l) => <Link key={l} href={`/${l}`} hrefLang={LANGUAGE[l][2]} lang={LANGUAGE[l][2]} title={LANGUAGE[l][1]} aria-current={l === locale ? "page" : undefined}>{LANGUAGE[l][0]}</Link>)}
          </nav>
          <LandingVisitLink className="hp-cta hp-cta-small" href={visitHref} sourceSurface="landing_header"><span className="hp-long">{c.scan}</span><span className="hp-short">{c.scanShort}</span></LandingVisitLink>
          <MobileMenu label={c.nav.menu}>{anchors.map(([href, label]) => <a key={href} href={href}>{label}</a>)}<Link href={atlasHref}>{c.atlas.all}</Link></MobileMenu>
        </div>
      </header>

      <main>
        <section className="hp-wrap hp-hero">
          <div>
            <h1>{c.hero.lines.map((line) => <span key={line}>{line} </span>)}</h1>
            <p className="hp-sub">{c.hero.intro}</p>
            <div className="hp-actions">
              <LandingVisitLink className="hp-cta" href={visitHref} sourceSurface="landing_hero">{c.scan}{arrow}</LandingVisitLink>
              <Link className="hp-link" href={atlasHref}>{c.hero.guides}</Link>
            </div>
            <p className="hp-note">{c.hero.note}</p>
            <details className="hp-phone-link"><summary className="hp-link">{c.qr.summary}</summary>{qr}</details>
          </div>
          <div className="hp-hero-picture"><Image src="/landing/home-hero.webp" alt={c.hero.alt} width={1254} height={1254} preload fetchPriority="high" sizes="(max-width: 760px) 68vw, (max-width: 1276px) 50vw, 600px" /></div>
        </section>

        <section className="hp-wrap">
          <div className="hp-presence">
            <p><strong>{c.presence.title}</strong><span>{c.presence.note}</span></p>
            <ul>{GUIDE_COUNTS.map((count, index) => <li key={c.presence.units[index]}><strong>{count}</strong> <span>{c.presence.units[index]}</span></li>)}</ul>
          </div>
        </section>

        <section className="hp-wrap hp-section hp-how" id="how">
          <div>
            <p className="hp-label">{c.how.label}</p>
            <h2>{c.how.title}</h2>
            <p className="hp-sub">{c.how.lead}</p>
            <ol className="hp-steps">{c.how.steps.map(([title, body]) => <li key={title}><h3>{title}</h3><p>{body}</p></li>)}</ol>
          </div>
          <div className="hp-demo">
            <div className="hp-phone">
              <div className="hp-phone-screen">
                <p className="hp-phone-brand" aria-hidden="true">ELYIO</p>
                <Image src="/landing/home-cheat.webp" alt={c.demo.title} width={620} height={449} sizes="310px" />
                <div className="hp-phone-body">
                  <ModeTabs label={c.demo.modesLabel} modes={c.demo.modes} panels={c.demo.text.map(({ why, look }) => (
                    <dl key={why}><dt>{c.demo.why}</dt><dd>{why}</dd><dt>{c.demo.look}</dt><dd>{look}</dd></dl>
                  ))}>
                    <div className="hp-identity"><p>{c.demo.artist}</p><h3>{c.demo.title}</h3><p>{c.demo.meta}</p></div>
                  </ModeTabs>
                  <LandingVisitLink className="hp-cta" href={visitHref} sourceSurface="direct">{c.demo.cta}</LandingVisitLink>
                </div>
              </div>
            </div>
            <p className="hp-note">{c.demo.note}</p>
          </div>
        </section>

        <section className="hp-value" id="value">
          <div className="hp-wrap hp-value-grid">
            <figure>
              <Image src="/landing/home-value.webp" alt={c.value.alt} width={1200} height={1100} sizes="(max-width: 760px) calc(100vw - 32px), (max-width: 1276px) 45vw, 560px" />
              <figcaption>{c.value.caption}</figcaption>
            </figure>
            <div>
              <h2>{c.value.title}</h2>
              <p className="hp-value-lead">{c.value.lead}</p>
              <p className="hp-amount">{c.value.range}</p>
              <p className="hp-estimate">{c.value.label}</p>
              <Comparisons sets={comparisonSets(locale, c.value.categories)} button={c.value.surprise} question={c.value.question} />
              <p className="hp-basis">{c.value.basis}</p>
            </div>
          </div>
        </section>

        <section className="hp-wrap hp-section hp-experience">
          <div>
            <p className="hp-label">{c.experience.label}</p>
            <h2>{c.experience.title}</h2>
            <p className="hp-sub">{c.experience.lead}</p>
            <ul className="hp-features">{c.experience.features.map(([title, body]) => <li key={title}><h3>{title}</h3><p>{body}</p></li>)}</ul>
          </div>
          <div className="hp-discovery">
            <Image src="/images/museums/national-gallery-london/01-the-arnolfini-portrait.jpg" alt={c.discovery.alt} width={1280} height={1751} sizes="(max-width: 760px) calc(100vw - 72px), 460px" />
            <p className="hp-note">{c.discovery.label}</p>
            <h3>{c.discovery.title}</h3>
            <p className="hp-note">{c.discovery.artist}</p>
            <h4>{c.discovery.look}</h4>
            <Discovery missions={c.discovery.missions} reveal={c.discovery.reveal} clue={c.discovery.clue} copy={c.discovery.copy} copied={c.discovery.copied} failed={c.discovery.failed} text={`${c.discovery.share}\n${SITE_URL}/${locale}`} />
          </div>
          <div className="hp-sharing">
            <div>
              <h3>{c.sharing.title}</h3>
              <p>{c.sharing.lead}</p>
              <p>{c.sharing.journey}</p>
              <p className="hp-note">{c.sharing.note}</p>
            </div>
            {c.sharing.cards.map(([alt, caption], index) => (
              <figure key={caption}>
                <Image src={`/landing/share-${index ? "recap" : "discovery"}-${locale}.webp`} alt={alt} width={864} height={1080} sizes="(max-width: 760px) calc(50vw - 26px), 330px" />
                <figcaption className="hp-note">{caption}</figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section className="hp-wrap">
          <div className="hp-trust">
            <div><h2>{c.trust.title}</h2><p>{c.trust.lead}</p></div>
            <div className="hp-source hp-source-catalog"><h3>{c.trust.catalog}</h3><p>{c.trust.catalogText}</p></div>
            <div className="hp-source hp-source-ai"><h3>{c.trust.ai}</h3><p>{c.trust.aiText}</p></div>
          </div>
        </section>

        <section className="hp-atlas" id="museums">
          <div className="hp-wrap">
            <div className="hp-atlas-head"><div><p className="hp-label">{c.atlas.label}</p><h2>{c.atlas.title}</h2></div><p className="hp-sub">{c.atlas.lead(museumCount)}</p></div>
            <ul className="hp-featured">{featured(locale).map((museum) => <li key={museum.slug}><Link href={museum.href}><span>{museum.city}</span><strong>{museum.name}</strong></Link><small data-live={museum.live}>{museum.live ? c.atlas.live : c.atlas.testing}</small></li>)}</ul>
            <MuseumDirectory cities={directory(locale)} browse={c.atlas.browse(museumCount)} close={c.atlas.close} search={c.atlas.search} none={c.atlas.none} />
            <Link className="hp-cta hp-atlas-cta" href={atlasHref}>{c.atlas.all}{arrow}</Link>
            <p className="hp-disclaimer">{c.atlas.coverage} {c.atlas.independent}</p>
          </div>
        </section>

        <section className="hp-wrap hp-section hp-faq" id="faq">
          <div><p className="hp-label">{c.faq.label}</p><h2>{c.faq.title}</h2><p className="hp-sub">{c.faq.lead}</p></div>
          <div>{c.faq.items.map(({ q, a, link }) => <details key={q}><summary>{q}</summary><p>{a}{link && <> {faqLink(link, links)}</>}</p></details>)}</div>
        </section>

        <section className="hp-wrap">
          <div className="hp-final">
            <div><h2>{c.end.title}</h2><p>{c.end.lead}</p><LandingVisitLink className="hp-cta" href={visitHref} sourceSurface="landing_footer">{c.begin}{arrow}</LandingVisitLink></div>
            {qr}
          </div>
        </section>
      </main>

      <footer className="hp-wrap">
        <div className="hp-footer">
          <p><Link className="hp-wordmark" href={`/${locale}`}>ELYIO</Link><span>{c.footer.tagline}</span></p>
          <ul>
            <li><Link href={atlasHref}>{c.footer.guides}</Link></li>
            {LOCALES.filter((l) => l !== locale).map((l) => <li key={l}><Link href={`/${l}`} hrefLang={LANGUAGE[l][2]} lang={LANGUAGE[l][2]}>{LANGUAGE[l][1]}</Link></li>)}
            <li><Link href={`/${locale}/privacy`}>{c.footer.privacy}</Link></li>
            <li><a href="https://www.instagram.com/elyo_museum/" target="_blank" rel="noopener noreferrer">Instagram</a></li>
          </ul>
        </div>
      </footer>
    </div>
  );
}

function faqLink([target, label]: readonly [HomeLink, string], links: Record<HomeLink, string>): ReactNode {
  if (target === "scan") return <LandingVisitLink className="hp-inline" href={links.scan} sourceSurface="direct">{label}</LandingVisitLink>;
  return <Link className="hp-inline" href={links[target]}>{label}</Link>;
}
