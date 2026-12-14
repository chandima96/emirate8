/**
 * Decorative Dubai streetscape along the bottom of the mega-menu panel: shaded apartment blocks with
 * twinkling windows, iconic landmarks, palms, children playing and traffic driving by. Light falls from
 * the upper left, so buildings show a darker right face and cast soft shadows onto the pavement.
 * It lives in the panel's bottom padding (below the links) and is purely decorative.
 */

const G = 82; // ground line (top of the pavement)
const DEPTH = 7; // oblique depth of building side faces
const stop = (v: string, o = 1) => ({ stopColor: `var(${v})`, stopOpacity: o });

/** Apartment blocks: [x, width, height]. */
const BLOCKS: [number, number, number][] = [
  [160, 46, 44], [210, 34, 58], [250, 52, 36],
  [410, 40, 50], [454, 30, 38],
  [836, 44, 40], [884, 36, 56],
  [1022, 40, 46], [1066, 30, 60],
  [1194, 44, 50], [1242, 26, 38], [1276, 26, 44],
  [1362, 40, 48], [1408, 30, 36],
];

/** Faint distant skyline for depth (atmospheric perspective). */
const FAR = Array.from({ length: 62 }, (_, i) => ({ x: i * 23.5, w: 12 + ((i * 7) % 10), h: 16 + ((i * 13) % 26) }));

/** Soft shadow a shape of height h casts to the right onto the pavement. */
function CastShadow({ x, w, h, k = 0.42 }: { x: number; w: number; h: number; k?: number }) {
  const len = h * k;
  return (
    <path
      d={`M${x + 1} ${G} L${x + w + len} ${G} L${x + w + len - 5} ${G + 3.6} L${x + 3} ${G + 3.6}Z`}
      className="hs-cast"
      filter="url(#hsBlur)"
    />
  );
}

function Block({ x, w, h }: { x: number; w: number; h: number }) {
  const top = G - h;
  const cols = Math.max(1, Math.floor((w - 4) / 6));
  const floors = Math.max(1, Math.floor((h - 6) / 8));
  const padX = (w - cols * 6) / 2 + 1.4;
  const seedBase = x * 7;
  const windows = [];
  for (let f = 0; f < floors; f++) {
    const wy = top + 5 + f * 8;
    windows.push(<rect key={'b' + f} x={x} y={wy + 5} width={w} height="0.9" className="hs-balcony" />);
    for (let c = 0; c < cols; c++) {
      const seed = (seedBase + f * 13 + c * 5) % 11;
      const lit = seed === 0 || seed === 4 || seed === 7;
      windows.push(
        <rect
          key={f + '-' + c}
          x={x + padX + c * 6}
          y={wy}
          width="3.2"
          height="4.2"
          rx="0.4"
          className={lit ? 'hs-win hs-win-on' : 'hs-win'}
          style={lit ? { animationDelay: `${-((x + f * 3 + c) % 9)}s` } : undefined}
        />,
      );
    }
  }
  return (
    <g>
      {/* roof and right side face (in shade) */}
      <path d={`M${x} ${top} L${x + DEPTH} ${top - 3} L${x + w + DEPTH} ${top - 3} L${x + w} ${top}Z`} className="hs-roof" />
      <path d={`M${x + w} ${top} L${x + w + DEPTH} ${top - 3} L${x + w + DEPTH} ${G - 3} L${x + w} ${G}Z`} fill="url(#hsSide)" />
      {/* sunlit front face */}
      <rect x={x} y={top} width={w} height={h} fill="url(#hsFace)" />
      {windows}
      <rect x={x + w / 2 - 3} y={G - 6} width="6" height="6" className="hs-door" />
      {x % 3 === 0 && <rect x={x + 6} y={top - 6} width="6" height="4" rx="1" className="hs-roof" />}
      {x % 2 === 0 && <path d={`M${x + w - 6} ${top - 2} L${x + w - 6} ${top - 10}`} className="hs-antenna" />}
    </g>
  );
}

function Palm({ x, s = 1 }: { x: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${G}) scale(${s})`}>
      <ellipse cx="9" cy="1.6" rx="12" ry="1.8" className="hs-cast" filter="url(#hsBlur)" />
      <path d="M0 0 Q-3 -18 3 -36" className="hs-trunk" />
      <path d="M0 0 Q-3 -18 3 -36" className="hs-trunk-rings" />
      <g className="hs-fronds" style={{ animationDelay: `${-(x % 5)}s` }}>
        <path d="M3 -36 Q-8 -42 -16 -31 Q-7 -37 3 -36Z" className="hs-leaf-dark" />
        <path d="M3 -36 Q14 -43 22 -32 Q12 -38 3 -36Z" className="hs-leaf-dark" />
        <path d="M3 -36 Q-4 -48 -14 -45 Q-4 -42 3 -36Z" className="hs-leaf" />
        <path d="M3 -36 Q9 -49 19 -45 Q9 -42 3 -36Z" className="hs-leaf" />
        <path d="M3 -36 Q2 -50 6 -52 Q5 -44 3 -36Z" className="hs-leaf" />
        <circle cx="1.6" cy="-34.4" r="1.4" className="hs-coconut" />
        <circle cx="4.4" cy="-34" r="1.4" className="hs-coconut" />
      </g>
    </g>
  );
}

/** A child standing on the ground at (0,0); `arm` raises the right arm (for the kite flyer). */
function Child({ shirt, hair, arm = false }: { shirt: string; hair: string; arm?: boolean }) {
  return (
    <>
      <path d="M-1.4 -7.5 L-2.2 -0.4 M1.4 -7.5 L2.2 -0.4" className="hs-legs" />
      <rect x="-3" y="-10" width="6" height="3.4" rx="1" className="hs-shorts" />
      <path d="M-3.4 -9.6 L-3.4 -15 Q-3.4 -16.4 -2 -16.4 L2 -16.4 Q3.4 -16.4 3.4 -15 L3.4 -9.6Z" className={shirt} />
      <path d={arm ? 'M-3.2 -15 L-5 -10.4 M3.2 -15 L5.6 -19.6' : 'M-3.2 -15 L-5 -10.4 M3.2 -15 L5 -10.4'} className="hs-arms" />
      <circle cx="0" cy="-19.4" r="3" className="hs-skin" />
      <path d="M-3 -19.6 Q-3 -23 0 -23 Q3 -23 3 -19.6 Q1.5 -21 -3 -19.6Z" className={hair} />
    </>
  );
}

function Kid({ x, shirt, hair, delay = 0, arm = false }) {
  return (
    <g transform={`translate(${x} ${G})`}>
      <ellipse cx="2" cy="0.6" rx="5" ry="1.2" className="hs-cast hs-kid-shadow" filter="url(#hsBlur)" style={{ animationDelay: `${delay}s` }} />
      <g className="hs-kid" style={{ animationDelay: `${delay}s` }}>
        <Child shirt={shirt} hair={hair} arm={arm} />
      </g>
    </g>
  );
}

function Car({ cls, lane, dir, dur, delay, bus = false }) {
  const y = lane === 0 ? 91.4 : 99;
  return (
    <g className={'hs-car ' + (dir === 'rtl' ? 'hs-rtl' : 'hs-ltr')} style={{ animationDuration: dur + 's', animationDelay: delay + 's' }}>
      <g transform={`translate(0 ${y})${dir === 'rtl' ? ' scale(-1 1)' : ''}`}>
        <ellipse cx="3" cy="-0.4" rx={bus ? 25 : 15} ry="1.8" className="hs-cast hs-cast-strong" filter="url(#hsBlur)" />
        {bus ? (
          <>
            <rect x="-22" y="-16" width="44" height="13.6" rx="2.4" className={cls} />
            <rect x="-22" y="-16" width="44" height="13.6" rx="2.4" fill="url(#hsGloss)" />
            {[-19, -11.6, -4.2, 3.2].map((wx) => (
              <rect key={wx} x={wx} y="-13.8" width="6" height="5" rx="0.8" className="hs-glass" />
            ))}
            <rect x="11" y="-13.8" width="4" height="10.6" rx="0.6" className="hs-glass" />
            <rect x="16.6" y="-13.8" width="4.4" height="5" rx="0.8" className="hs-glass" />
            <rect x="-22" y="-6.6" width="44" height="1" className="hs-trim" />
            <rect x="20.6" y="-5.6" width="1.4" height="1.6" className="hs-headlight" />
            <rect x="-22" y="-5.6" width="1.2" height="1.6" className="hs-taillight" />
            {[-14, 14].map((wx) => (
              <g key={wx}>
                <circle cx={wx} cy="-2.6" r="2.8" className="hs-tyre" />
                <circle cx={wx} cy="-2.6" r="1.1" className="hs-hub" />
              </g>
            ))}
          </>
        ) : (
          <>
            <path
              d="M-13 -3 L-13 -6 Q-13 -7.2 -11.5 -7.4 L-7 -7.8 L-3.5 -11.4 Q-3 -11.8 -2 -11.8 L4.5 -11.8 Q5.4 -11.8 6 -11.2 L9 -7.8 L11.8 -7.4 Q13 -7.2 13 -6 L13 -3 Q13 -2 12 -2 L-12 -2 Q-13 -2 -13 -3Z"
              className={cls}
            />
            <path
              d="M-13 -3 L-13 -6 Q-13 -7.2 -11.5 -7.4 L-7 -7.8 L-3.5 -11.4 Q-3 -11.8 -2 -11.8 L4.5 -11.8 Q5.4 -11.8 6 -11.2 L9 -7.8 L11.8 -7.4 Q13 -7.2 13 -6 L13 -3 Q13 -2 12 -2 L-12 -2 Q-13 -2 -13 -3Z"
              fill="url(#hsGloss)"
            />
            <path d="M-2.8 -10.8 L1 -10.8 L1 -8 L-5.6 -8Z M2 -10.8 L4.6 -10.8 L7.2 -8 L2 -8Z" className="hs-glass" />
            <rect x="11.6" y="-7" width="1.4" height="1.4" rx="0.3" className="hs-headlight" />
            <rect x="-13" y="-7" width="1.2" height="1.6" rx="0.3" className="hs-taillight" />
            {[-7.5, 7.5].map((wx) => (
              <g key={wx}>
                <circle cx={wx} cy="-2.4" r="2.6" className="hs-tyre" />
                <circle cx={wx} cy="-2.4" r="1" className="hs-hub" />
              </g>
            ))}
          </>
        )}
      </g>
    </g>
  );
}

export function HeaderScene() {
  return (
    <div className="hdr-scene" aria-hidden="true">
      <svg viewBox="0 0 1440 100" preserveAspectRatio="xMidYMax slice" focusable="false">
        <defs>
          <linearGradient id="hsSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={stop('--hs-haze', 0)} />
            <stop offset="1" style={stop('--hs-haze', 1)} />
          </linearGradient>
          <linearGradient id="hsFace" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={stop('--hs-face-top')} />
            <stop offset="1" style={stop('--hs-face-bot')} />
          </linearGradient>
          <linearGradient id="hsSide" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={stop('--hs-side-top')} />
            <stop offset="1" style={stop('--hs-side-bot')} />
          </linearGradient>
          <linearGradient id="hsLit" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" style={stop('--hs-face-top')} />
            <stop offset="1" style={stop('--hs-face-bot')} />
          </linearGradient>
          <linearGradient id="hsShade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" style={stop('--hs-side-top')} />
            <stop offset="1" style={stop('--hs-side-bot')} />
          </linearGradient>
          <linearGradient id="hsGold" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" style={stop('--hs-gold-lit')} />
            <stop offset="1" style={stop('--hs-gold-shade')} />
          </linearGradient>
          <linearGradient id="hsGloss" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
            <stop offset="0.45" stopColor="#fff" stopOpacity="0.08" />
            <stop offset="1" stopColor="#000" stopOpacity="0.12" />
          </linearGradient>
          <linearGradient id="hsRoad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={stop('--hs-road-top')} />
            <stop offset="1" style={stop('--hs-road-bot')} />
          </linearGradient>
          <filter id="hsBlur" x="-30%" y="-200%" width="160%" height="500%">
            <feGaussianBlur stdDeviation="1.4" />
          </filter>
        </defs>

        {/* sky haze + distant skyline */}
        <rect x="0" y="0" width="1440" height={G} fill="url(#hsSky)" />
        {FAR.map((b) => (
          <rect key={b.x} x={b.x} y={G - b.h - 8} width={b.w} height={b.h + 8} className="hs-far" />
        ))}

        {/* cast shadows go down first so they sit under everything */}
        {BLOCKS.map(([x, w, h]) => (
          <CastShadow key={'s' + x} x={x} w={w + DEPTH} h={h} />
        ))}
        <CastShadow x={342} w={52} h={68} k={0.3} />
        <CastShadow x={950} w={44} h={60} k={0.3} />
        <CastShadow x={1130} w={40} h={76} k={0.28} />
        <CastShadow x={1323} w={18} h={64} k={0.35} />

        {/* Ain Dubai — slowly turning observation wheel */}
        <g transform="translate(90 42)">
          <path d="M-22 40 L0 0 L22 40 M-14 40 L0 0 L14 40" className="hs-leg" />
          <g className="hs-wheel-spin">
            <circle r="34" className="hs-ring" />
            <circle r="30.5" className="hs-ring hs-ring-thin" />
            {Array.from({ length: 16 }, (_, i) => {
              const a = (i * Math.PI) / 8;
              const cx = (34 * Math.cos(a)).toFixed(2);
              const cy = (34 * Math.sin(a)).toFixed(2);
              return (
                <g key={i}>
                  <line x1="0" y1="0" x2={cx} y2={cy} className="hs-spoke" />
                  <ellipse cx={cx} cy={cy} rx="2.4" ry="1.6" className="hs-cabin" />
                </g>
              );
            })}
            <circle r="3.4" className="hs-hubcap" />
          </g>
        </g>

        {/* Burj Al Arab — the sail */}
        <g>
          <path d={`M342 ${G} L342 16 Q384 32 396 ${G}Z`} fill="url(#hsLit)" />
          <path d={`M368 25 Q388 44 396 ${G} L372 ${G} Q372 48 368 25Z`} className="hs-sail-shade" />
          <path d={`M346 22 Q372 40 382 ${G - 6} M346 40 Q366 52 372 ${G}`} className="hs-sail-rib" />
          <path d={`M340 10 L340 ${G} M344 14 L344 ${G}`} className="hs-mast" />
          <ellipse cx="353" cy="34" rx="7" ry="1.6" className="hs-roof" />
        </g>

        {/* Museum of the Future */}
        <path d={`M516 ${G} Q560 64 604 ${G}Z`} className="hs-grass" />
        <g>
          <ellipse cx="560" cy="48" rx="23" ry="26" className="hs-torus-back" />
          <ellipse cx="560" cy="48" rx="23" ry="26" className="hs-torus" />
          <path d="M546 36 Q552 40 556 34 M564 30 Q570 36 574 32 M544 56 Q552 60 558 54 M566 58 Q572 62 576 56" className="hs-calligraphy" />
        </g>

        {/* Park: palms, swing set, children playing ball and flying a kite */}
        <path d={`M606 ${G} Q718 70 832 ${G}Z`} className="hs-grass" />
        <path d={`M606 ${G} Q718 76 832 ${G}Z`} className="hs-grass-lit" />

        <Kid x={650} shirt="hs-shirt-a" hair="hs-hair-a" />
        <Kid x={712} shirt="hs-shirt-b" hair="hs-hair-b" delay={-0.4} />
        <g transform={`translate(655 ${G})`}>
          <g className="hs-ball-x">
            <ellipse cx="1" cy="0.6" rx="2.6" ry="0.8" className="hs-cast hs-ball-shadow" filter="url(#hsBlur)" />
          </g>
        </g>
        <g transform={`translate(655 ${G - 2.4})`}>
          <g className="hs-ball-x">
            <g className="hs-ball-y">
              <circle r="2.4" className="hs-ball" />
              <path d="M-2.4 0 Q0 -1 2.4 0 M0 -2.4 Q1 0 0 2.4" className="hs-ball-seam" />
            </g>
          </g>
        </g>

        {/* swing set */}
        <ellipse cx="766" cy={G + 0.8} rx="9" ry="1.2" className="hs-cast hs-swing-shadow" filter="url(#hsBlur)" />
        <path d={`M744 ${G} L753 50 L758 ${G} M788 ${G} L779 50 L774 ${G} M750 50 L782 50`} className="hs-swing-frame" />
        <g transform="translate(766 50)">
          <g className="hs-swing">
            <path d="M-4 0 L-4 22 M4 0 L4 22" className="hs-rope" />
            <rect x="-5.4" y="21.4" width="10.8" height="1.6" rx="0.6" className="hs-seat" />
            <g transform="translate(0 22)">
              <path d="M-1 0 L4 0.6 L4.8 6 M0.6 0 L5.2 -0.2 L6.4 5" className="hs-legs" />
              <path d="M-3 0 L-3 -6 Q-3 -7.4 -1.6 -7.4 L1.6 -7.4 Q3 -7.4 3 -6 L3 0Z" className="hs-shirt-c" />
              <path d="M-2 -6 L-4 -14 M2 -6 L4 -14" className="hs-arms" />
              <circle cx="0" cy="-10.4" r="2.8" className="hs-skin" />
              <path d="M-2.8 -10.6 Q-2.8 -13.8 0 -13.8 Q2.8 -13.8 2.8 -10.6 Q1 -12 -2.8 -10.6Z" className="hs-hair-c" />
            </g>
          </g>
        </g>

        {/* kite flyer */}
        <Kid x={808} shirt="hs-shirt-d" hair="hs-hair-a" delay={-0.2} arm />
        <g transform={`translate(813.6 ${G - 19.6})`}>
          <g className="hs-kite">
            <path d="M0 0 Q-10 -10 -24 -32" className="hs-string" />
            <path d="M-24 -40 L-18 -32 L-24 -22 L-30 -32Z" className="hs-kite-body" />
            <path d="M-24 -40 L-24 -22 M-30 -32 L-18 -32" className="hs-kite-spar" />
            <path d="M-24 -22 Q-28 -17 -24 -13 Q-20 -9 -24 -5" className="hs-kite-tail" />
          </g>
        </g>

        <Palm x={616} s={0.95} />
        <Palm x={826} s={0.8} />

        {/* Dubai Frame */}
        <g>
          <rect x="950" y="22" width="9" height={G - 22} fill="url(#hsGold)" />
          <rect x="985" y="22" width="9" height={G - 22} fill="url(#hsGold)" />
          <rect x="950" y="22" width="44" height="8" fill="url(#hsGold)" />
          <path d={`M994 22 L998 20 L998 ${G - 2} L994 ${G}Z M950 22 L954 20 L998 20 L994 22Z`} className="hs-gold-side" />
          <path d="M953 24 L991 24 M953 28 L991 28" className="hs-frame-line" />
          {[30, 40, 50, 60, 70].map((y) => (
            <path key={y} d={`M951.5 ${y} L957.5 ${y} M986.5 ${y} L992.5 ${y}`} className="hs-frame-line" />
          ))}
        </g>

        {/* Burj Khalifa: sunlit left half, shaded right half */}
        <g>
          <path d={`M1130 ${G} L1130 66 L1136 66 L1136 50 L1140 50 L1140 36 L1144 36 L1144 24 L1147 24 L1147 14 L1149 14 L1150 2 L1150 ${G}Z`} fill="url(#hsFace)" />
          <path d={`M1150 ${G} L1150 2 L1151 14 L1153 14 L1153 28 L1156 28 L1156 42 L1160 42 L1160 56 L1164 56 L1164 70 L1170 70 L1170 ${G}Z`} fill="url(#hsSide)" />
          <path d="M1138 66 L1138 52 M1142 50 L1142 38 M1145.5 36 L1145.5 26 M1158 56 L1158 44 M1162 70 L1162 58" className="hs-frame-line" />
          <circle cx="1150" cy="2.4" r="1.3" className="hs-beacon" />
        </g>

        {/* Cayan Tower — twisting */}
        <g>
          <path d={`M1324 ${G} C1318 62 1334 42 1326 18 L1334 18 C1342 42 1326 62 1334 ${G}Z`} fill="url(#hsFace)" />
          <path d={`M1334 ${G} C1326 62 1342 42 1334 18 L1340 18 C1348 42 1332 62 1341 ${G}Z`} fill="url(#hsSide)" />
          {[26, 34, 42, 50, 58, 66, 74].map((y) => (
            <path key={y} d={`M1325 ${y} L1340 ${y}`} className="hs-frame-line" />
          ))}
        </g>

        {BLOCKS.map(([x, w, h]) => (
          <Block key={x} x={x} w={w} h={h} />
        ))}

        <Palm x={140} s={0.8} />
        <Palm x={402} s={0.85} />
        <Palm x={505} s={0.9} />
        <Palm x={1010} s={0.75} />
        <Palm x={1182} s={0.8} />
        <Palm x={1352} s={0.75} />

        {/* pavement, kerb and road */}
        <rect x="0" y={G} width="1440" height="3.4" className="hs-pavement" />
        <rect x="0" y={G + 3.4} width="1440" height="1" className="hs-kerb" />
        <rect x="0" y={G + 4.4} width="1440" height={100 - G - 4.4} fill="url(#hsRoad)" />
        <line x1="0" y1="93" x2="1440" y2="93" className="hs-lane" />

        <Car cls="hs-car-a" lane={0} dir="ltr" dur={22} delay={-3} />
        <Car cls="hs-car-b" lane={0} dir="ltr" dur={28} delay={-17} />
        <Car cls="hs-car-e" lane={0} dir="ltr" dur={36} delay={-26} bus />
        <Car cls="hs-car-c" lane={1} dir="rtl" dur={25} delay={-8} />
        <Car cls="hs-car-d" lane={1} dir="rtl" dur={40} delay={-30} bus />
        <Car cls="hs-car-f" lane={1} dir="rtl" dur={31} delay={-20} />
      </svg>
    </div>
  );
}
