import React from "react";

const offerLabels = {
  FLATRATE: "Im Abo enthalten", SUBSCRIPTION: "Im Abo enthalten",
  FREE: "Kostenlos", ADS: "Kostenlos mit Werbung",
  RENT: "Leihen", BUY: "Kaufen", CINEMA: "Im Kino"
};
const euro = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });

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
  const paid = kind === "BUY" || kind === "RENT";
  const price = paid ? (Number.isInteger(cents) ? "ab " + euro.format(cents / 100) : "Preis beim Anbieter") : "";
  const coverage = seasons > 0 ? seasons + (seasons === 1 ? " Staffel" : " Staffeln") : "";
  const Element = preview ? "span" : "a";
  const linkProps = preview ? {} : { href: link, target: "_blank", rel: "noopener noreferrer",
    "aria-label": [provider, label, price, coverage].filter(Boolean).join(" · ") };
  return <Element className="service-offer" {...linkProps}>
    <span className="offer-terms">
      <span className={["FLATRATE", "SUBSCRIPTION", "FREE", "ADS"].includes(kind) ? "offer-included" : undefined}>{label}</span>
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

export function Availability({ title }) {
  const hasImdbLink = /^tt\d+$/.test(title.id);
  const subscriptions = [], otherOffers = [];
  for (const provider of title.providers ?? []) {
    const options = provider.options ?? (provider.offer || "").split(",").map(value => ({
      kind: value.trim().toUpperCase(), link: provider.link
    }));
    const included = [], other = [];
    for (const option of options) {
      if (option.kind === "FLATRATE" || option.kind === "SUBSCRIPTION") included.push(option);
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
    {(hasImdbLink || title.offer_source) && <p className="stream-source">
      {hasImdbLink && <a href={`https://www.imdb.com/title/${title.id}/`} target="_blank" rel="noopener noreferrer">{title.type === "tv" ? "Serie" : "Film"} bei IMDb bewerten</a>}
      {title.offer_source && <span className="stream-attribution">Angebote von <a href={title.offer_source} target="_blank" rel="noopener noreferrer">JustWatch</a></span>}
    </p>}
  </section>;
}
