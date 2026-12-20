// Rigged vector version of the avatar. Every [data-j] group is a joint that the
// engine (engine.js) rotates each frame. Coordinates: viewBox 0 0 120 160, the
// character faces right, feet on y≈156. Joint pivots are listed in poses.js (RIG).

const Limb = ({ x1, y1, x2, y2, w, cls }) => (
  <line x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={w} className={cls} strokeLinecap="round" />
);

const Shoe = ({ back }) => (
  <g className={back ? "shoe back" : "shoe"}>
    <path d="M54 146.5 q0 -3 3 -3 h6 q3 0 4.5 3 l6 3.5 q3 2 3 4.5 v1.6 h-22.5 z" className="c-shoe" />
    <path d="M58 149 q6 -1 10 2" className="c-shoe-accent" fill="none" strokeWidth="2.2" strokeLinecap="round" />
    <rect x="53.5" y="154" width="23" height="2.6" rx="1.2" className="c-sole" />
  </g>
);

const Arm = ({ side }) => {
  const back = side === "B";
  return (
    <g data-j={`ar${side}`}>
      <Limb x1={60} y1={58} x2={60} y2={78} w={12} cls={back ? "c-jacket-dk" : "c-jacket"} />
      <g data-j={`fo${side}`}>
        <Limb x1={60} y1={78} x2={60} y2={95} w={10.5} cls={back ? "c-jacket-dk" : "c-jacket"} />
        <rect x="55.5" y="91" width="9" height="3.2" rx="1.4" className="c-accent" />
        <circle cx="60" cy="99" r="4.4" className={back ? "c-skin-dk" : "c-skin"} />
      </g>
    </g>
  );
};

const Leg = ({ side }) => {
  const back = side === "B";
  return (
    <g data-j={`th${side}`}>
      <Limb x1={60} y1={92} x2={60} y2={119} w={14} cls={back ? "c-pants-dk" : "c-pants"} />
      <g data-j={`sh${side}`}>
        <Limb x1={60} y1={119} x2={60} y2={143} w={12.5} cls={back ? "c-pants-dk" : "c-pants"} />
        {!back && <rect x="62.5" y="122" width="2.2" height="12" rx="1" className="c-accent" />}
        <Shoe back={back} />
      </g>
    </g>
  );
};

export default function Character() {
  return (
    <svg className="runner-svg" viewBox="0 0 120 160" aria-hidden="true" focusable="false">
      {/* crate he sits on (skills / sleep) */}
      <g data-j="crate" opacity="0">
        <rect x="34" y="121" width="34" height="35" rx="3" className="c-crate" />
        <text x="51" y="143.5" textAnchor="middle" className="c-crate-text">{"{ }"}</text>
      </g>

      <g data-j="root">
        {/* back arm (behind body) */}
        <g data-j="leanA">
          <Arm side="B" />
        </g>
        <Leg side="B" />
        <Leg side="F" />

        {/* torso + head */}
        <g data-j="leanB">
          {/* hood behind neck */}
          <path d="M50 52 q2 -9 11 -9 q8 0 9 8 z" className="c-jacket-dk" />
          {/* jacket */}
          <path d="M47 57 q13 -7 26 0 l2 35 q-15 5.5 -30 0 z" className="c-jacket" />
          <path d="M60 55 v38" className="c-tee" strokeWidth="2.6" />
          <path d="M66 62 v22" className="c-accent-line" strokeWidth="1.6" strokeDasharray="2 2.4" />
          <rect x="46" y="88" width="28" height="5.5" rx="2.4" className="c-jacket-dk" />
          <path d="M49 64 l3 22" className="c-accent-red" strokeWidth="2" strokeLinecap="round" />
          {/* neck */}
          <rect x="57" y="45" width="7" height="10" rx="3" className="c-skin-dk" />
          {/* head */}
          <g data-j="head">
            <g transform="translate(60 50) scale(1.28) translate(-60 -50)">
            <g className="c-hair">
              <circle cx="50" cy="27" r="7" />
              <circle cx="49" cy="35" r="5.5" />
            </g>
            <ellipse cx="62" cy="33" rx="13" ry="14" className="c-skin" />
            <circle cx="53.5" cy="35" r="3.6" className="c-skin-dk" />
            <g className="c-hair">
              <circle cx="54" cy="21" r="7.5" />
              <circle cx="62" cy="18.5" r="7.5" />
              <circle cx="70" cy="21" r="6.5" />
              <circle cx="74.5" cy="25.5" r="4.2" />
              <circle cx="49.5" cy="25.5" r="6" />
              <circle cx="66" cy="23.5" r="5" />
            </g>
            <circle cx="61" cy="17" r="2.2" className="c-hair-hi" />
            {/* glasses */}
            <path d="M56 31.5 h8" className="c-frame" strokeWidth="1.4" fill="none" />
            <rect x="64" y="28.5" width="10" height="7.5" rx="2.4" className="c-lens" />
            <g data-j="eyes">
              <circle cx="70.2" cy="32.4" r="1.45" className="c-eye" />
            </g>
            <path data-j="eyesShut" d="M67.6 32.8 q2.6 1.6 5 0" className="c-frame" strokeWidth="1.2" fill="none" opacity="0" />
            <path d="M74 31.5 l1.8 1.6" className="c-frame" strokeWidth="1.2" />
            <path d="M68 41 q3.2 2.4 6.4 -0.6" className="c-mouth" strokeWidth="1.5" fill="none" strokeLinecap="round" />
            </g>
          </g>
        </g>

        {/* laptop on lap (skills) */}
        <g data-j="laptop" opacity="0">
          <path d="M84 91 l7 -24" className="c-laptop-screen" strokeWidth="3" strokeLinecap="round" />
          <path d="M86 88 l5.4 -18.5" className="c-laptop-glow" strokeWidth="1.4" strokeLinecap="round" />
          <rect x="62" y="89.5" width="25" height="3.4" rx="1.4" className="c-laptop" />
          <circle cx="90" cy="76" r="10" className="c-glow" />
        </g>

        {/* front arm */}
        <g data-j="leanC">
          <Arm side="F" />
        </g>
      </g>
    </svg>
  );
}
