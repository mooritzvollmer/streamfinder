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
    {url && <img key={url} src={url} alt="" width="42" height="42" loading="lazy"
      onError={event => { event.currentTarget.hidden = true; }}/>}
  </span>;
}

function OfferLink({ option, provider }) {
  const { kind, cents, seasons, link } = option;
  const label = offerLabels[kind] || "Angebot beim Anbieter prüfen";
  const paid = kind === "BUY" || kind === "RENT";
  const price = paid ? (Number.isInteger(cents) ? "ab " + euro.format(cents / 100) : "Preis beim Anbieter") : "";
  const coverage = seasons > 0 ? seasons + (seasons === 1 ? " Staffel" : " Staffeln") : "";
  return <a className="service-offer" href={link} target="_blank" rel="noopener noreferrer"
    aria-label={[provider, label, price, coverage].filter(Boolean).join(" · ")}>
    <span className="offer-terms">
      <span className={["FLATRATE", "SUBSCRIPTION", "FREE", "ADS"].includes(kind) ? "offer-included" : undefined}>{label}</span>
      {coverage && <small>{coverage}</small>}
    </span>
    {price && <span className="offer-price">{price}</span>}
    <span className="offer-arrow" aria-hidden="true">↗</span>
  </a>;
}

export function Availability({ title }) {
  return <section className="stream-availability" aria-labelledby="availability-heading">
    <h2 id="availability-heading">Streaming in Deutschland</h2>
    {title.providers?.length ? <ul className="stream-services">
      {title.providers.map(provider => {
        const options = provider.options ?? (provider.offer || "").split(",").map(value => ({
          kind: value.trim().toUpperCase(), link: provider.link
        }));
        return <li key={provider.provider_name + provider.link}>
          <div className="service-heading">
            <ServiceLogo name={provider.provider_name} url={provider.logo}/>
            <h3>{provider.provider_name}</h3>
          </div>
          <ul className="service-offers">{options.map(option => <li key={option.kind + "-" + (option.seasons || 0)}>
            <OfferLink option={option} provider={provider.provider_name}/>
          </li>)}</ul>
        </li>;
      })}
    </ul> : <p>{title.offers_unavailable ? "Die Anbieterangebote sind gerade nicht abrufbar." : "Für diesen Titel sind derzeit keine deutschen Streamingangebote gemeldet."}</p>}
    {title.offer_source && <p className="stream-source">Angebote von <a href={title.offer_source} target="_blank" rel="noopener noreferrer">JustWatch</a></p>}
  </section>;
}
