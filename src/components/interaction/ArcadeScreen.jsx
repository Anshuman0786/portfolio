import { useBack } from "../../lib/back.js";
import { useEffect, useRef } from "react";
import { motionStore } from "../../motion/preferences.js";
import { useArcade, hasSession, padGlyph, padName } from "../../arcade/useArcade.js";

export { arcadeStore } from "../../arcade/useArcade.js";

// The film's game host: a skin over the shared controller (arcade/useArcade.js). It renders
// inside whatever glass hosts it: the workshop CRT or the booth cabinet's own tube. Only one host
// runs a game at a time; a game left behind stays paused for this visit and the menu offers it
// again. Keyboard input is read only while this screen has the focus.
export default function ArcadeScreen({ hostId, active = true, onBack, backLabel = "Back" }) {
  const canvas = useRef(null);
  const screen = useRef(null);
  const lastGame = useRef(null);
  const a = useArcade({ hostId, canvas, keepSessions: true });
  const { game, status, label } = a;

  // the menu takes the focus when it appears (the button that opened it may have unmounted, and a
  // focus lost to <body> would let Escape leave the whole object instead of one level)
  useEffect(() => {
    if (game || !active) return;
    const root = screen.current;
    if (!root || (root.contains(document.activeElement) && document.activeElement !== root)) return;
    const pick = root.querySelector(`.arcade-pick[data-game="${lastGame.current}"]`) || root.querySelector(".arcade-pick");
    pick?.focus({ preventScroll: true });
  }, [game, active]);

  // the idle or paused frame, whenever the canvas exists or changes size
  useEffect(() => {
    if (!game) return undefined;
    a.draw();
    const ro = new ResizeObserver(() => (a.statusRef.current === "playing" ? a.fit() : a.draw()));
    if (canvas.current) ro.observe(canvas.current);
    document.fonts?.ready.then(() => a.statusRef.current === "ready" && a.draw());
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, status]);

  // pause when the host is put away or the motion mode changes
  useEffect(() => {
    if (!active) a.pause();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  useEffect(() => motionStore.subscribe(() => a.pause()), [a.pause]);

  const open = (g) => {
    a.open(g);
    // the picked button unmounts: keep the keyboard on the game screen
    requestAnimationFrame(() => screen.current?.focus({ preventScroll: true }));
  };
  const toMenu = () => {
    lastGame.current = a.gameId;
    a.leave();
  };
  useBack("Back to arcade", toMenu, active && !!a.gameId);
  const start = () => {
    a.start();
    screen.current?.focus({ preventScroll: true });
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      if (game) {
        e.preventDefault();
        e.stopPropagation();
        toMenu();
      }
      return;
    }
    a.keyDown(e);
  };

  const message = game
    ? {
        ready: `${game.title}. Press Start (or Enter), then: ${game.help}`,
        playing: `Playing. ${label}`,
        paused: `Paused. ${label} Press Resume or P.`,
        won: `${label} ${a.note} Restart, or go back to the games.`,
        lost: `${label} Game over. Restart, or go back to the games.`,
      }[status]
    : "";

  return (
    <div
      ref={screen}
      className={`arcade${game ? " is-game" : ""}`}
      tabIndex={-1}
      data-keys
      onKeyDown={onKeyDown}
      onKeyUp={a.keyUp}
      aria-label={game ? `${game.title}, arcade game` : "Arcade: choose a game"}
      role="group"
    >
      {!game ? (
        <div className="arcade-menu">
          <p className="arcade-head">
            <span>Arcade</span>
            <span className="meta">4 games</span>
          </p>
          <ul className="arcade-list">
            {a.games.map((g) => (
              <li key={g.id}>
                <button type="button" className="arcade-pick" data-game={g.id} onClick={() => open(g)}>
                  <span className="arcade-title">
                    {g.title}
                    {hasSession(g.id) && <span className="arcade-resume"> · paused</span>}
                  </span>
                  <span className="arcade-blurb">{g.blurb}</span>
                  <span className="arcade-best">Best {a.best[g.id] ?? 0}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="arcade-row">
            {onBack && (
              <button type="button" className="crt-btn" onClick={onBack}>
                {backLabel}
              </button>
            )}
            <button type="button" className="crt-btn crt-quiet" onClick={a.resetBest} disabled={!Object.values(a.best).some(Boolean)}>
              Reset best scores
            </button>
          </div>
        </div>
      ) : (
        <div className="arcade-game">
          <div className="arcade-bar">
            <span className="arcade-name">{game.title}</span>
            <span className="meta">Best {a.best[game.id] ?? 0}</span>
          </div>
          <canvas ref={canvas} className="arcade-canvas" width={game.W} height={game.H} aria-label={`${game.title} playfield. ${game.help}`} {...a.canvasPointer} />
          <p className="arcade-status" role="status">
            {message}
          </p>
          {/* the way out is always the first button, in the same place, whatever the game is doing */}
          <div className="arcade-row">
            <button type="button" className="crt-btn" onClick={toMenu}>
              Back to arcade
            </button>
            {status === "ready" && (
              <button type="button" className="crt-btn crt-solid" onClick={start}>
                Start
              </button>
            )}
            {(status === "playing" || status === "paused") && (
              <button type="button" className="crt-btn" onClick={a.toggle}>
                {status === "playing" ? "Pause" : "Resume"}
              </button>
            )}
            {status !== "ready" && (
              <button type="button" className="crt-btn" onClick={start}>
                Restart
              </button>
            )}
          </div>
          <div className={`arcade-pad pad-${game.touch.join("-")}`} role="group" aria-label="Touch controls">
            {game.touch.map((name) => (
              <button key={name} type="button" className={`pad pad-${name}`} aria-label={`Hold ${padName(game, name).toLowerCase()}`} {...a.hold(name)}>
                {padGlyph(game, name)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
