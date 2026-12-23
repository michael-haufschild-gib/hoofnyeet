import './film.css';

/** Step one: she gallops for as long as somebody holds the button. Only
 * transforms move, so a loading course cannot make it stutter. */
export function RunFilm() {
  return (
    <div className="start-film film-run" aria-hidden="true">
      <div className="film-stage">
        <i className="film-fence" />
        <i className="film-road" />
        <i className="film-cell film-pony" />
      </div>
    </div>
  );
}

/** Step two: the jump, and what comes back from it. */
export function JumpFilm() {
  return (
    <div className="start-film film-jump" aria-hidden="true">
      <div className="film-stage">
        <i className="film-zone" />
        <i className="film-cell film-splat" />
        <i className="film-cell film-drop film-leg" />
        <i className="film-cell film-drop film-helmet" />
        <i className="film-cell film-drop film-burger" />
        <i className="film-cell film-drop film-brain" />
        <i className="film-cell film-trampoline" />
        <b className="film-burp">Burp.</b>
        <div className="film-track">
          <div className="film-hop">
            <i className="film-cell film-pony" />
            <i className="film-cell film-flyer" />
          </div>
        </div>
      </div>
    </div>
  );
}
