// Vector illustrations for each project (sketches of what the app does,
// not screenshots). Pick one with `kind` = content.js `preview`.
// Swap in a real screenshot later by giving the project an `image` field (see Projects.jsx).

const A = "#ff6a1f";
const FG = "#f2efe8";
const P1 = "#1d1d22";
const P2 = "#26262d";
const LN = "#34343d";

const Bar = ({ x, y, w, h = 6, c = LN, o = 1 }) => <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={c} opacity={o} />;

const scenes = {
  store: (
    <>
      <Bar x={24} y={46} w={70} h={8} c={FG} o={0.9} />
      <Bar x={250} y={46} w={30} />
      <Bar x={290} y={46} w={30} />
      <circle cx={364} cy={50} r={9} fill={A} />
      <text x={364} y={53.5} fontSize="9" fontWeight="700" textAnchor="middle" fill="#0b0b0c">2</text>
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${24 + i * 120} 72)`}>
          <rect width="108" height="112" rx="8" fill={P2} />
          <rect x="22" y="16" width="64" height="62" rx="32" fill={i === 1 ? A : LN} opacity={i === 1 ? 0.85 : 1} />
          <Bar x={10} y={88} w={60} c={FG} o={0.7} />
          <Bar x={10} y={99} w={34} c={A} />
          <path d="M92 92 l4 -4 4 4 -4 4z" fill={FG} opacity=".5" />
        </g>
      ))}
      <rect x="24" y="198" width="352" height="34" rx="8" fill={P2} />
      <text x="38" y="219" fontSize="11" fill={FG} opacity=".75" fontFamily="monospace">Google · preza.co.in</text>
      <rect x="300" y="206" width="64" height="18" rx="9" fill={A} />
      <text x="332" y="218.5" fontSize="9" fontWeight="700" textAnchor="middle" fill="#0b0b0c">PAGE 1</text>
    </>
  ),
  editor: (
    <>
      <rect x="18" y="38" width="70" height="206" rx="6" fill={P2} />
      {[0, 1, 2, 3, 4].map((i) => <Bar key={i} x={28} y={52 + i * 16} w={40 + (i % 2) * 10} o={0.9} />)}
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
        <g key={i}>
          <text x="102" y={58 + i * 18} fontSize="9" fill={FG} opacity=".3" fontFamily="monospace">{i + 1}</text>
          <Bar x={118 + (i % 3) * 14} y={52 + i * 18} w={[90, 140, 60, 180, 110, 70, 150, 40, 120, 90][i]} c={i % 4 === 0 ? A : i % 3 === 0 ? "#7aa2ff" : LN} o={i % 4 === 0 ? 0.8 : 1} />
        </g>
      ))}
      <rect x="250" y="84" width="2" height="16" fill="#3ddc84" />
      <rect x="250" y="70" width="40" height="13" rx="3" fill="#3ddc84" />
      <text x="270" y="79.5" fontSize="8" fontWeight="700" textAnchor="middle" fill="#0b0b0c">peer</text>
      <rect x="196" y="156" width="2" height="16" fill={A} />
      <rect x="196" y="142" width="40" height="13" rx="3" fill={A} />
      <text x="216" y="151.5" fontSize="8" fontWeight="700" textAnchor="middle" fill="#0b0b0c">you</text>
      <rect x="300" y="208" width="78" height="26" rx="6" fill={A} />
      <text x="339" y="225" fontSize="10" fontWeight="700" textAnchor="middle" fill="#0b0b0c">▶ Run</text>
    </>
  ),
  shortener: (
    <>
      <rect x="40" y="62" width="320" height="40" rx="20" fill={P2} />
      <text x="60" y="87" fontSize="11" fill={FG} opacity=".55" fontFamily="monospace">https://example.com/a/very/long/path…</text>
      <path d="M200 112 v26 m-8 -8 l8 8 8 -8" stroke={A} strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <rect x="110" y="148" width="180" height="40" rx="20" fill={A} />
      <text x="200" y="173" fontSize="14" fontWeight="700" textAnchor="middle" fill="#0b0b0c" fontFamily="monospace">sho.rt/3fZk9</text>
      {["Base62", "Redis cache", "Rate limit", "Docker"].map((t, i) => (
        <g key={t} transform={`translate(${30 + i * 88} 206)`}>
          <rect width="80" height="24" rx="12" fill="none" stroke={LN} />
          <text x="40" y="16" fontSize="9.5" textAnchor="middle" fill={FG} opacity=".75">{t}</text>
        </g>
      ))}
    </>
  ),
  board: (
    <>
      {["To do", "Doing", "Done"].map((col, c) => (
        <g key={col} transform={`translate(${20 + c * 122} 40)`}>
          <rect width="112" height="200" rx="8" fill={P2} />
          <text x="12" y="20" fontSize="10" fontWeight="700" fill={FG} opacity=".8">{col}</text>
          {[0, 1, 2].slice(0, 3 - (c === 2 ? 1 : 0)).map((i) => (
            <g key={i} transform={`translate(8 ${32 + i * 52})`}>
              <rect width="96" height="44" rx="6" fill={P1} stroke={c === 1 && i === 0 ? A : "none"} strokeWidth="1.5" />
              <Bar x={8} y={10} w={60} c={FG} o={0.6} />
              <Bar x={8} y={22} w={40} />
              <circle cx="84" cy="32" r="5" fill={i % 2 ? "#7aa2ff" : A} opacity=".85" />
            </g>
          ))}
        </g>
      ))}
      <g transform="translate(150 120) rotate(-6)">
        <rect width="100" height="44" rx="6" fill={A} />
        <Bar x={8} y={10} w={60} c="#0b0b0c" o={0.7} />
        <Bar x={8} y={22} w={36} c="#0b0b0c" o={0.4} />
      </g>
    </>
  ),
  jobs: (
    <>
      <rect x="20" y="40" width="250" height="30" rx="15" fill={P2} />
      <circle cx="40" cy="55" r="6" fill="none" stroke={FG} strokeOpacity=".5" strokeWidth="1.6" />
      <Bar x={54} y={52} w={90} o={0.9} />
      <rect x="280" y="40" width="100" height="30" rx="15" fill={A} />
      <text x="330" y="59" fontSize="10" fontWeight="700" textAnchor="middle" fill="#0b0b0c">Upload CV</text>
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(20 ${84 + i * 52})`}>
          <rect width="360" height="44" rx="8" fill={P2} />
          <rect x="10" y="9" width="26" height="26" rx="6" fill={i === 0 ? A : LN} />
          <Bar x={46} y={12} w={120 - i * 20} c={FG} o={0.7} />
          <Bar x={46} y={26} w={80} />
          <rect x="290" y="13" width="58" height="18" rx="9" fill="none" stroke={i === 0 ? A : LN} />
          <text x="319" y="25.5" fontSize="8.5" textAnchor="middle" fill={i === 0 ? A : FG} opacity=".85">Apply</text>
        </g>
      ))}
    </>
  ),
  expenses: (
    <>
      <circle cx="96" cy="128" r="62" fill="none" stroke={LN} strokeWidth="22" />
      <circle cx="96" cy="128" r="62" fill="none" stroke={A} strokeWidth="22" strokeDasharray="160 400" transform="rotate(-90 96 128)" />
      <circle cx="96" cy="128" r="62" fill="none" stroke="#7aa2ff" strokeWidth="22" strokeDasharray="0 160 90 400" transform="rotate(-90 96 128)" />
      <text x="96" y="125" fontSize="16" fontWeight="700" textAnchor="middle" fill={FG}>Monthly</text>
      <text x="96" y="140" fontSize="8.5" textAnchor="middle" fill={FG} opacity=".5">report</text>
      {[60, 92, 48, 120, 80, 104].map((h, i) => (
        <rect key={i} x={196 + i * 30} y={200 - h} width="18" height={h} rx="4" fill={i === 3 ? A : LN} />
      ))}
      <Bar x={196} y={210} w={170} h={2} o={0.8} />
      <rect x="300" y="40" width="76" height="24" rx="12" fill="none" stroke={A} />
      <text x="338" y="56" fontSize="9" fontWeight="700" textAnchor="middle" fill={A}>CSV · PDF</text>
    </>
  ),
  search: (
    <>
      <rect x="40" y="46" width="320" height="38" rx="19" fill={P2} stroke={A} strokeWidth="1.5" />
      <text x="62" y="70" fontSize="12" fill={FG} fontFamily="monospace">algoritm</text>
      <rect x="125" y="58" width="1.5" height="16" fill={A} />
      <text x="40" y="104" fontSize="10" fill={FG} opacity=".6">Did you mean <tspan fill={A} fontWeight="700">algorithm</tspan>?</text>
      <rect x="40" y="114" width="320" height="120" rx="10" fill={P2} />
      {["algorithm", "algorithms in c++", "algorithmic trading"].map((t, i) => (
        <g key={t} transform={`translate(56 ${138 + i * 32})`}>
          <text fontSize="11" fill={FG} opacity={i === 0 ? 1 : 0.6} fontFamily="monospace">{t}</text>
          <Bar x={210} y={-7} w={70 - i * 18} c={A} o={1 - i * 0.25} />
        </g>
      ))}
    </>
  ),
};

export default function ProjectArt({ kind, className = "" }) {
  return (
    <svg className={`project-art ${className}`} viewBox="0 0 400 260" aria-hidden="true" focusable="false">
      <rect width="400" height="260" rx="14" fill="#141418" />
      <circle cx="18" cy="18" r="4" fill="#ff5f57" />
      <circle cx="31" cy="18" r="4" fill="#febc2e" />
      <circle cx="44" cy="18" r="4" fill="#28c840" />
      <rect x="0" y="30" width="400" height="1" fill="#2a2a31" />
      {scenes[kind] ?? scenes.store}
    </svg>
  );
}
