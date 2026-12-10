export function createAccountHeader(React, LogoutIcon, Label) {
  const layout = window.matchMedia("(max-width: 560px)");
  const isCompact = () => layout.matches;
  function subscribeToLayout(callback) {
    layout.addEventListener("change", callback);
    return () => layout.removeEventListener("change", callback);
  }

  return function AccountHeader({ user, onLogin, onLogout, onSettings }) {
    const info = React.useRef(null);
    const trigger = React.useRef(null);

    const compact = React.useSyncExternalStore(subscribeToLayout, isCompact);
    const infoButton = <button key="info" ref={trigger} type="button" className="info-trigger" aria-label="Über Streamfinder"
      title="Über Streamfinder" aria-haspopup="dialog" aria-controls="streamfinder-info"
      onClick={() => info.current.showModal()}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="7.9" r="1" fill="currentColor" stroke="none"/>
      </svg>
    </button>;
    const logoutButton = <button key="logout" type="button" className="account-control logout-button" aria-label="Logout" onClick={onLogout}><LogoutIcon/><span>Logout</span></button>;

    return <nav className="topbar">
      <a className="brand" href="/" aria-label="Streamfinder Startseite">
        <img src="/logo/mv_logo.svg" alt=""/><span>Stream<strong>Finder</strong></span>
      </a>
      <div className="account-actions">
        {user && <button type="button" className="account-control settings-trigger" aria-label="Konto verwalten" aria-haspopup="dialog" title="Konto verwalten" onClick={onSettings}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></svg><span>Konto</span>
        </button>}
        {user ? (compact ? [logoutButton, infoButton] : [infoButton, logoutButton]) : <>{infoButton}
          <button type="button" className="primary small login-button" onClick={onLogin}>
              <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></svg><span>Login</span>
            </button></>}
      </div>
      <dialog ref={info} id="streamfinder-info" className="list-dialog info-dialog" aria-labelledby="info-heading"
        onClose={() => trigger.current?.focus({ preventScroll: true })}>
        <div className="list-dialog-heading">
          <h2 id="info-heading"><Label icon="clapperboard">So nutzt du Streamfinder</Label></h2>
          <button type="button" className="dialog-close" aria-label="Info schließen" onClick={() => info.current.close()}>×</button>
        </div>
        <p>Suche einen Film oder eine Serie. Auf der Detailseite siehst du, wo du den Titel im Abo streamen, leihen oder kaufen kannst. Dort kannst du auch den Link zum Titel teilen.</p>
        {user
          ? <section className="info-account"><h3><Label icon="lists">Deine Listen</Label></h3><p>Unter „Gespeichert“ verwaltest du deine Titel und markierst sie als gesehen. Eigene Listen kannst du per Link teilen. Wenn du dich nicht entscheiden kannst, zieht der Lostopf einen Titel aus deiner Liste.</p></section>
          : <>
              <section><h3><Label icon="watchlist">Ohne Konto</Label></h3><p>Speichere Titel auf einer Watchlist in diesem Browser und markiere sie als gesehen.</p></section>
              <section className="info-account"><h3><Label icon="lists">Mit Konto</Label></h3><p>Erstelle mehrere Listen, öffne sie auf deinen Geräten und teile eigene Listen per Link. Der Lostopf hilft dir bei der Filmauswahl.</p></section>
            </>}
      </dialog>
    </nav>;
  };
}
