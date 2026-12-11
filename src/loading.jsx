export function detailHistoryState({ id, type, title, poster, year }) {
  return { detail: true, preview: { id, type, title, poster, year } };
}

export function DetailPlaceholder({ preview, backButton, error, retry }) {
  return <section className="detail pending-detail">
    {backButton}
    <div className="pending-title">
      <div className="pending-poster" aria-hidden="true">{preview?.poster && <img src={preview.poster} alt=""/>}</div>
      <div className="pending-copy">
        {preview?.title && <h1>{preview.title}</h1>}
        {preview?.year && <span>{preview.year}</span>}
        {error ? <>
          <p role="alert">{error}</p>
          <button type="button" className="preview-action" onClick={retry}>Erneut versuchen</button>
        </> : <>
          <p role="status">Titeldetails werden geladen …</p>
          <div className="loading-lines" aria-hidden="true"><i/><i/></div>
        </>}
      </div>
    </div>
  </section>;
}

export function LoadingCards({ label }) {
  return <div className="pending-cards">
    <p role="status">{label}</p>
    <div aria-hidden="true">{[0, 1, 2].map(key => <div key={key} className="pending-card">
      <i className="pending-poster"/><div className="loading-lines"><i/><i/></div>
    </div>)}</div>
  </div>;
}
