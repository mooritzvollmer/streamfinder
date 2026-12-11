import React from "react";

const offerLabels = {
  FLATRATE: "Im Abo enthalten", SUBSCRIPTION: "Im Abo enthalten",
  FREE: "Kostenlos", ADS: "Kostenlos mit Werbung",
  RENT: "Leihen", BUY: "Kaufen", CINEMA: "Im Kino"
};
const euro = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });

function isSubscription(kind) {
  return kind === "FLATRATE" || kind === "SUBSCRIPTION";
}

export function SearchOfferHint({ kinds }) {
  if (!kinds?.length) return null;
  let label;
  let paid = false;
  if (kinds.includes("FREE")) label = "Kostenlos verfügbar";
  else if (kinds.includes("ADS")) label = "Kostenlos mit Werbung";
  else if (kinds.some(isSubscription)) label = "Ohne Aufpreis im Abo";
  else {
    if (!kinds.every(kind => ["BUY", "RENT", "CINEMA"].includes(kind))) return null;
    const buy = kinds.includes("BUY"), rent = kinds.includes("RENT");
    if (!buy && !rent) return null;
    label = buy && rent ? "Nur Kauf oder Leihe" : buy ? "Nur zum Kauf" : "Nur zur Leihe";
    paid = true;
  }
  return <span className={paid ? "subscription-hint paid-offer" : "subscription-hint"}>
    <SubscriptionCheck/>{label}
  </span>;
}

function SubscriptionCheck() {
  return <svg className="offer-check" viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="8" r="7" fill="currentColor" fillOpacity=".12" stroke="currentColor" strokeOpacity=".65"/>
    <path d="m4.5 8 2.3 2.3 4.7-4.8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}

function ServiceLogo({ name, url }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase();
  return <span className="service-logo" aria-hidden="true">
    <span>{initials}</span>
    {url && <img key={url} src={url} alt="" width="32" height="32" loading="lazy"
      onError={event => { event.currentTarget.hidden = true; }}/>}
  </span>;
}

function ServiceOffer({ option, provider, preview = false }) {
  const { kind, cents, seasons, link } = option;
  const label = offerLabels[kind] || "Angebot beim Anbieter prüfen";
  const subscription = isSubscription(kind);
  const paid = kind === "BUY" || kind === "RENT";
  const price = paid ? (Number.isInteger(cents) ? "ab " + euro.format(cents / 100) : "Preis beim Anbieter") : "";
  const coverage = seasons > 0 ? seasons + (seasons === 1 ? " Staffel" : " Staffeln") : "";
  const Element = preview ? "span" : "a";
  const linkProps = preview ? {} : { href: link, target: "_blank", rel: "noopener noreferrer",
    "aria-label": [provider, label, price, coverage].filter(Boolean).join(" · ") };
  return <Element className="service-offer" {...linkProps}>
    <span className="offer-terms">
      <span className={subscription || kind === "FREE" || kind === "ADS" ? "offer-included" : undefined}>
        {subscription && <SubscriptionCheck/>}
        <span>{label}</span>
      </span>
      {coverage && <small>{coverage}</small>}
    </span>
    {price && <span className="offer-price">{price}</span>}
    <span className="offer-arrow" aria-hidden="true">↗</span>
  </Element>;
}

function ServiceGrid({ services }) {
  return <ul className="stream-services">{services.map(({ provider, options }) =>
    <li key={provider.provider_name + provider.link}>
      <div className="service-heading">
        <ServiceLogo name={provider.provider_name} url={provider.logo}/>
        <h3>{provider.provider_name}</h3>
      </div>
      <ul className="service-offers">{options.map(option => <li key={option.kind + "-" + (option.seasons || 0)}>
        <ServiceOffer option={option} provider={provider.provider_name}/>
      </li>)}</ul>
    </li>
  )}</ul>;
}

export function DetailFooter({ title }) {
  const hasImdbLink = /^tt\d+$/.test(title.id);
  if (!hasImdbLink && !title.offer_source) return null;
  return <footer className="stream-source">
    {hasImdbLink && <a href={`https://www.imdb.com/title/${title.id}/`} target="_blank" rel="noopener noreferrer">{title.type === "tv" ? "Serie" : "Film"} bei IMDb bewerten</a>}
    {title.offer_source && <span className="stream-attribution">Angebote von <a href={title.offer_source} target="_blank" rel="noopener noreferrer">JustWatch</a></span>}
  </footer>;
}

export function Availability({ title }) {
  const subscriptions = [], otherOffers = [];
  for (const provider of title.providers ?? []) {
    const options = provider.options ?? (provider.offer || "").split(",").map(value => ({
      kind: value.trim().toUpperCase(), link: provider.link
    }));
    const included = [], other = [];
    for (const option of options) {
      if (isSubscription(option.kind)) included.push(option);
      else other.push(option);
    }
    if (included.length) subscriptions.push({ provider, options: included });
    if (other.length) otherOffers.push({ provider, options: other });
  }

  const firstOffer = otherOffers[0];
  return <section className="stream-availability" aria-labelledby="availability-heading">
    <h2 id="availability-heading">Verfügbar bei...</h2>
    {subscriptions.length > 0 ? <ServiceGrid services={subscriptions}/> :
      <p>{title.offers_unavailable ? "Die Anbieterangebote sind gerade nicht abrufbar." :
        otherOffers.length ? "Derzeit ist kein Abo-Angebot gemeldet." : "Für diesen Titel sind derzeit keine deutschen Streamingangebote gemeldet."}</p>}
    {firstOffer && <details className="stream-options" key={title.id}>
      <summary>
        <span className="stream-options-label">Weitere Optionen
          <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
        </span>
        <span className="stream-options-preview" aria-hidden="true">
          <span className="service-heading">
            <ServiceLogo name={firstOffer.provider.provider_name} url={firstOffer.provider.logo}/>
            <span className="service-name">{firstOffer.provider.provider_name}</span>
          </span>
          <span className="service-offers"><ServiceOffer preview option={firstOffer.options[0]}/></span>
        </span>
      </summary>
      <ServiceGrid services={otherOffers}/>
    </details>}
  </section>;
}
