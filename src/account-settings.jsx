const pages = {
  email: "E-Mail-Adresse ändern",
  password: "Passwort ändern",
  delete: "Konto löschen"
};

export function createAccountSettings(React, api) {
  return function AccountSettings({ user, onClose, onEmail, onDelete, notify }) {
    const dialog = React.useRef(null);
    const heading = React.useRef(null);
    const [page, setPage] = React.useState("");
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState("");

    React.useLayoutEffect(() => {
      const element = dialog.current;
      element.showModal();
      return () => element.close();
    }, []);
    React.useLayoutEffect(() => { heading.current.focus(); }, [page]);

    function navigate(next) {
      setError("");
      setPage(next);
    }

    async function save(event) {
      event.preventDefault();
      if (busy) return;
      const fields = new FormData(event.currentTarget);
      const body = { current_password: fields.get("current_password") };
      if (page === "email") body.email = fields.get("email");
      if (page === "password") {
        body.new_password = fields.get("new_password");
        if (body.new_password !== fields.get("repeat_password")) {
          setError("Die neuen Passwörter stimmen nicht überein.");
          return;
        }
      }
      if (page === "delete") body.confirm_delete = fields.has("confirm_delete");
      setBusy(true);
      setError("");
      try {
        const result = await api("account-" + page, { method: "POST", body });
        if (page === "delete") { onDelete(); return; }
        if (page === "email") onEmail({ ...user, email: result.email });
        onClose();
        notify({ text: page === "email" ? "Deine E-Mail-Adresse wurde geändert." : "Dein Passwort wurde geändert." });
      } catch (reason) {
        setError(reason.message);
      } finally {
        setBusy(false);
      }
    }

    return <dialog ref={dialog} className="list-dialog settings-dialog" aria-labelledby="settings-heading"
      onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
      <div className="list-dialog-heading">
        <h2 id="settings-heading" tabIndex="-1" ref={heading}>{pages[page] || "Dein Konto"}</h2>
        <button type="button" className="dialog-close" disabled={busy} aria-label="Kontoverwaltung schließen" onClick={onClose}>×</button>
      </div>
      {page ? <form key={page} onSubmit={save}>
        {page === "email" && <label>Neue E-Mail-Adresse<input type="email" name="email" autoComplete="email" defaultValue={user.email} required maxLength={254}/></label>}
        {page === "delete" && <p>Dein Konto, deine Listen und alle darin gespeicherten Titel werden dauerhaft gelöscht. Geteilte Listen sind danach über ihre Links nicht mehr erreichbar.</p>}
        <label>Aktuelles Passwort<input type="password" name="current_password" autoComplete="current-password" required/></label>
        {page === "password" && <>
          <label>Neues Passwort <small>Mindestens 8 Zeichen</small><input type="password" name="new_password" autoComplete="new-password" minLength={8} required/></label>
          <label>Neues Passwort wiederholen<input type="password" name="repeat_password" autoComplete="new-password" minLength={8} required/></label>
          <p>Auf anderen Geräten meldest du dich anschließend mit dem neuen Passwort an.</p>
        </>}
        {page === "delete" && <label className="settings-confirm"><input type="checkbox" name="confirm_delete" required/>Ich möchte mein Konto und meine Listen endgültig löschen.</label>}
        {error && <p role="alert" className="settings-error">{error}</p>}
        <div className="dialog-footer">
          <button type="button" disabled={busy} onClick={() => navigate("")}>Zurück</button>
          <button type="submit" className={page === "delete" ? "settings-danger" : "dialog-submit"} disabled={busy}>
            {page === "delete" ? "Endgültig löschen" : "Speichern"}
          </button>
        </div>
      </form> : <>
        <p className="settings-identity"><strong>{user.username}</strong><span>{user.email}</span></p>
        <div className="settings-menu">{Object.entries(pages).map(([key, title]) =>
          <button key={key} type="button" className={key === "delete" ? "settings-danger" : ""} onClick={() => navigate(key)}>
            {title}<span aria-hidden="true">›</span>
          </button>)}</div>
      </>}
    </dialog>;
  };
}
