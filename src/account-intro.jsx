export function AccountIntro({ user, lists, currentId, summary, items, pick, pickerRef, onListChange, onDraw, onOpen, Hand, Label }) {
  const keys = summary ? Object.keys(summary.counts) : [];
  const movies = keys.filter(key => key.startsWith("movie-")).length;
  const series = keys.filter(key => key.startsWith("tv-")).length;
  const mediaCounts = [
    movies > 0 && (movies + (movies === 1 ? " Film" : " Filme")),
    series > 0 && (series + (series === 1 ? " Serie" : " Serien"))
  ].filter(Boolean).join(" und ");
  const listCount = lists.length ? lists.length + (lists.length === 1 ? " Liste" : " Listen") : "";
  function open(event) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    onOpen(pick);
  }
  return <div className="account-intro">
    <h1 className="account-greeting"><span aria-hidden="true"><Hand/></span><span>Hallo, <strong>{user.username}</strong>!</span></h1>
    <p className="account-invitation">Was läuft heute bei dir?</p>
    {summary && (mediaCounts || listCount) && <p className="account-stats">
      Du hast aktuell {mediaCounts && <strong>{mediaCounts}</strong>}{mediaCounts && listCount && " in "}{listCount && <strong>{listCount}</strong>}.
    </p>}
    <p id="lostopf-hint" className="lostopf-hint">Du kannst dich nicht entscheiden? Lass den Lostopf einen Titel aus deiner Liste ziehen.</p>
    <button type="button" className="lostopf-trigger random-draw" aria-haspopup="dialog" aria-describedby="lostopf-hint"
      onClick={() => pickerRef.current.showModal()}><Label icon="ticket">Lostopf öffnen</Label></button>
    <dialog ref={pickerRef} className="list-dialog random-picker" aria-labelledby="random-heading" aria-describedby="random-help">
      <div className="list-dialog-heading">
        <h2 id="random-heading">Dein Lostopf</h2>
        <button type="button" className="dialog-close" aria-label="Lostopf schließen" onClick={() => pickerRef.current.close()}>×</button>
      </div>
      <p id="random-help">Wähle die Liste, aus der du ziehen möchtest.</p>
      <div className="random-controls">
        <select aria-label="Liste für den Zufallsvorschlag" value={currentId ?? ""} onChange={event => onListChange(Number(event.target.value))} disabled={!lists.length}>
          {lists.map(list => <option key={list.id} value={list.id}>{list.name === "watchlist" ? "Allgemeine Watchlist" : list.name}</option>)}
        </select>
        <button type="button" className="random-draw" disabled={!items?.length || (items.length === 1 && !!pick)} onClick={onDraw}>
          <Label icon="ticket">{pick && items.length > 1 ? "Neu auslosen" : "Titel auslosen"}</Label>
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
    </dialog>
  </div>;
}
