export function createAuthDialog(React, api, Notice) {
  const { useLayoutEffect, useRef, useState } = React;

  return function AuthDialog({ onClose, onAuthenticated }) {
    const dialog = useRef(null);
    const identity = useRef(null);
    const [mode, setMode] = useState("login");
    const [error, setError] = useState(null);
    const [pending, setPending] = useState(false);
    const signup = mode === "signup";

    useLayoutEffect(() => {
      const element = dialog.current;
      element.showModal();
      identity.current.focus();
      return () => element.close();
    }, []);

    function switchMode(nextMode) {
      setMode(nextMode);
      setError(null);
    }

    function wrapTab(event) {
      if (event.key !== "Tab") return;
      const controls = dialog.current.querySelectorAll("button:enabled, input:enabled");
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    async function submit(event) {
      event.preventDefault();
      if (pending) return;
      setError(null);
      setPending(true);
      const body = Object.fromEntries(new FormData(event.currentTarget));
      try {
        const { user } = await api(mode, { method: "POST", body });
        onAuthenticated(user);
        onClose();
      } catch (reason) {
        setError(reason);
      } finally {
        setPending(false);
      }
    }

    return <dialog ref={dialog} className="auth-dialog modal-card" aria-labelledby="auth-heading"
      onKeyDown={wrapTab} onCancel={event => { event.preventDefault(); onClose(); }}>
      <button type="button" className="close" aria-label="Fenster schließen" onClick={onClose}>×</button>
      <p className="eyebrow">Streamfinder Account</p>
      <h2 id="auth-heading">{signup ? "Account erstellen" : "Einloggen"}</h2>
      <div className="auth-tabs" role="group" aria-label="Kontozugang">
        <button type="button" aria-pressed={!signup} className={!signup ? "active" : ""} onClick={() => switchMode("login")}>Login</button>
        <button type="button" aria-pressed={signup} className={signup ? "active" : ""} onClick={() => switchMode("signup")}>Neu</button>
      </div>
      {!signup && <p className="auth-benefits">Ohne Konto bleibt deine Watchlist in diesem Browser. <strong>Mit Konto</strong> kannst du mehrere Listen anlegen, auf deinen Geräten öffnen und per Link teilen.</p>}
      <form onSubmit={submit}>
        <label>{signup ? "Benutzername" : "Benutzername oder E-Mail"}
          <input ref={identity} name={signup ? "username" : "login"} autoComplete="username" required/>
        </label>
        {signup && <label>E-Mail<input type="email" name="email" autoComplete="email" required/></label>}
        <label>Passwort<input type="password" name="password" autoComplete={signup ? "new-password" : "current-password"} minLength={8} required/></label>
        <button type="submit" className="primary" disabled={pending}>{signup ? "Registrieren" : "Login"}</button>
        {error && <Notice error eventKey={error}>{error.message}</Notice>}
      </form>
    </dialog>;
  };
}
