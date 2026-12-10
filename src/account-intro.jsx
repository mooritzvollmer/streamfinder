export function AccountIntro({ user, lists, currentId, summary, items, pick, onListChange, onDraw, onOpen, Hand, Label }) {
  const keys = summary ? Object.keys(summary.counts) : [];
  const movies = keys.filter(key => key.startsWith("movie-")).length;
  const series = keys.filter(key => key.startsWith("tv-")).length;
  function open(event) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    onOpen(pick);
  }
  return <div className="account-intro">
    <h1 className="account-greeting"><span aria-hidden="true"><Hand/></span><span>Hallo, <strong>{user.username}</strong>!</span></h1>
    {summary && <p className="account-stats"><span className="collection-label">Deine Sammlung</span> <strong>{movies} {movies === 1 ? "Film" : "Filme"}</strong> und <strong>{series} {series === 1 ? "Serie" : "Serien"}</strong> in <strong>{lists.length} {lists.length === 1 ? "Liste" : "Listen"}</strong></p>}
    <section className="random-picker" aria-labelledby="random-heading">
      <h2 id="random-heading">Zufallstipp aus deiner Liste</h2>
      <div className="random-controls">
        <select aria-label="Liste für den Zufallsvorschlag" value={currentId ?? ""} onChange={event => onListChange(Number(event.target.value))} disabled={!lists.length}>
          {lists.map(list => <option key={list.id} value={list.id}>{list.name === "watchlist" ? "Allgemeine Watchlist" : list.name}</option>)}
        </select>
        <button type="button" className="random-draw" disabled={!items?.length || (items.length === 1 && !!pick)} onClick={onDraw}>
          <Label icon="dice">{pick && items.length > 1 ? "Neu auslosen" : "Titel auslosen"}</Label>
        </button>
      </div>
      <div aria-live="polite">
        {items?.length === 0 && <p className="random-empty">Diese Liste ist noch leer.</p>}
        {pick && <a className="random-result" href={"/title?" + new URLSearchParams({ type: pick.type, id: pick.id })} onClick={open}>
          {pick.poster && <img src={pick.poster} alt=""/>}
          <span><small>{[pick.type === "tv" ? "Serie" : "Film", pick.year].filter(Boolean).join(" · ")}</small><strong>{pick.title}</strong></span>
          <span className="random-arrow" aria-hidden="true">→</span>
        </a>}
      </div>
    </section>
  </div>;
}
