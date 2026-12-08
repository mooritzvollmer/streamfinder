import React from "react";

const offerLabels = {
  FLATRATE: "Im Abo enthalten", SUBSCRIPTION: "Im Abo enthalten",
  FREE: "Kostenlos", ADS: "Kostenlos mit Werbung",
  RENT: "Leihen", BUY: "Kaufen", CINEMA: "Im Kino"
};
const euro = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });

function offerLabel({ kind, cents, seasons }) {
  let label = offerLabels[kind] || "Angebot beim Anbieter prüfen";
  if (kind === "BUY" || kind === "RENT") {
    label += Number.isInteger(cents) ? " ab " + euro.format(cents / 100) : " · Preis beim Anbieter";
  }
  if (seasons > 0) label += " · " + seasons + (seasons === 1 ? " Staffel" : " Staffeln");
  return label;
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
          <h3>{provider.provider_name}</h3>
          <ul>{options.map(option => <li key={option.kind + "-" + (option.seasons || 0)}>
            <a href={option.link} target="_blank" rel="noopener noreferrer"
              aria-label={provider.provider_name + " – " + offerLabel(option)}>
              {offerLabel(option)} <span aria-hidden="true">↗</span>
            </a>
          </li>)}</ul>
        </li>;
      })}
    </ul> : <p>{title.offers_unavailable ? "Die Anbieterangebote sind gerade nicht abrufbar." : "Für diesen Titel sind derzeit keine deutschen Streamingangebote gemeldet."}</p>}
    {title.offer_source && <p className="stream-source">Angebote von <a href={title.offer_source} target="_blank" rel="noopener noreferrer">JustWatch</a></p>}
  </section>;
}
