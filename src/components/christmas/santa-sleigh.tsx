type ReindeerProps = {
  x: number;
  y: number;
  scale: number;
  rudolph?: boolean;
  position: "rear" | "middle" | "lead";
};

function Reindeer({ x, y, scale, rudolph = false, position }: ReindeerProps) {
  return (
    <g className={"cf-intro__deer cf-intro__deer--" + position} transform={"translate(" + x + " " + y + ") scale(" + scale + ")"}>
      <g className="cf-intro__deer-bob">
        <path d="M76 19 72 4 81 14 85 0 90 15 101 6 96 22" fill="none" stroke="#725032" strokeWidth="4" strokeLinecap="round" />
        <path d="M78 22 66 12 72 28M92 20 104 9 99 27" fill="none" stroke="#725032" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M24 64c-6-5-13-8-18-4 7 2 9 7 12 12" fill="none" stroke="#805333" strokeWidth="5" strokeLinecap="round" />
        <ellipse cx="45" cy="69" rx="37" ry="18" fill="#98613b" />
        <path d="M62 69c9-19 12-33 11-43l14-8 14 14-7 16-8 28-17 4z" fill="#a66d43" />
        <ellipse cx="90" cy="28" rx="17" ry="13" fill="#a66d43" />
        <path d="M77 17 68 7 82 12M89 16 99 5 97 19" fill="#98613b" />
        <ellipse cx="102" cy="32" rx="8" ry="6" fill="#d6b18a" />
        <circle cx="94" cy="25" r="2.3" fill="#241a13" />
        {rudolph ? (
          <circle className="cf-intro__rudolph-nose" cx="109" cy="33" r="5.5" fill="#dc3945" />
        ) : (
          <circle cx="109" cy="33" r="3.5" fill="#5c3827" />
        )}
        <path d="M84 40c7 6 13 7 19 4" fill="none" stroke="#f0dec2" strokeWidth="3" strokeLinecap="round" />
        <g className="cf-intro__reindeer-legs" fill="none" stroke="#725032" strokeWidth="5" strokeLinecap="round">
          <path d="M27 80 23 101 13 109M43 82 48 101 42 109M67 80 72 100 82 108M82 72 91 94 88 106" />
          <path d="M9 109h8M38 109h8M78 108h8M84 106h8" stroke="#39281c" strokeWidth="4" />
        </g>
        <path d="M57 59c8 4 12 11 12 18" fill="none" stroke="#d2a66d" strokeWidth="5" strokeLinecap="round" opacity=".55" />
      </g>
    </g>
  );
}

export function SantaSleigh() {
  return (
    <div className="cf-intro__sleigh-wrap" aria-hidden="true">
      <svg viewBox="0 0 790 220" role="presentation" focusable="false">
        <defs>
          <linearGradient id="cf-sleigh-red" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#db4d51" />
            <stop offset="1" stopColor="#842b3e" />
          </linearGradient>
          <linearGradient id="cf-sleigh-gold" x1="0" x2="1">
            <stop offset="0" stopColor="#a77732" />
            <stop offset=".5" stopColor="#f1d58e" />
            <stop offset="1" stopColor="#9a6e35" />
          </linearGradient>
        </defs>
        <g className="cf-intro__sleigh-sparkles" fill="#d9b969">
          <circle cx="28" cy="42" r="3" /><circle cx="10" cy="87" r="2" />
          <circle cx="320" cy="26" r="2.5" /><circle cx="342" cy="61" r="2" />
          <path d="m305 91 3 7 7 3-7 3-3 7-3-7-7-3 7-3z" />
        </g>
        <path d="M267 129c40 9 64 19 94 15l20-4" fill="none" stroke="#b78d4c" strokeWidth="2.4" strokeDasharray="5 5" />
        <path d="M276 138c38 7 66 18 94 14l19-4" fill="none" stroke="#b78d4c" strokeWidth="2" strokeDasharray="4 5" />
        <Reindeer x={355} y={63} scale={0.94} position="rear" />
        <Reindeer x={468} y={46} scale={0.88} position="middle" />
        <Reindeer x={574} y={31} scale={0.82} rudolph position="lead" />
        <g className="cf-intro__sleigh-body">
          <path d="M47 157c-26-2-30 13-18 26 17 18 64 23 132 22 61-1 112-11 138-29" fill="none" stroke="url(#cf-sleigh-gold)" strokeWidth="8" strokeLinecap="round" />
          <path d="M63 128c58 20 151 27 214 10 12 7 18 19 18 29-75 29-182 23-234-8-11-7-13-19 2-31z" fill="url(#cf-sleigh-red)" stroke="#772b3a" strokeWidth="2" />
          <path d="M57 128c68 22 149 24 224 8" fill="none" stroke="#f0d48b" strokeWidth="6" strokeLinecap="round" />
          <path d="M54 126c-10-13-6-28 8-35 17-9 40-4 48 8" fill="none" stroke="#a2773a" strokeWidth="8" strokeLinecap="round" />
          <path d="M78 154c64 16 137 18 197 3" fill="none" stroke="#f1d58e" strokeWidth="2.4" opacity=".82" />
        </g>
        <g className="cf-intro__gift-stack">
          <rect x="77" y="93" width="31" height="27" rx="3" fill="#4c266a" stroke="#e3c77c" strokeWidth="2" />
          <path d="M92 93v27M77 101h31M92 93c-13-2-13-12-5-11 5 1 5 5 5 11zm0 0c13-2 13-12 5-11-5 1-5 5-5 11z" fill="#e3c77c" />
        </g>
        <g className="cf-intro__santa">
          <path d="M158 125c-5-20 4-38 24-43l34 2c17 9 23 26 20 45z" fill="#8e2e40" />
          <path d="M162 91c8-19 22-26 39-21 15 4 24 18 25 33l-13 5-10-19-19 3-10 16-13-4z" fill="#c83d49" />
          <circle cx="198" cy="48" r="23" fill="#efc39d" />
          <path d="M179 59c8 9 12 13 20 14 10 0 18-7 22-15 4 12-2 29-17 33-18 4-30-12-25-32z" fill="#fff" />
          <path d="M176 39c3-21 20-33 41-22 8 5 12 12 12 21-16-5-29-8-53 1z" fill="#c93e49" />
          <path d="M172 40c12-3 28-5 56-1l-1 8c-19-3-37-2-55 2z" fill="#fff" />
          <circle cx="217" cy="13" r="8" fill="#fff" />
          <path d="M190 51c2-2 5-2 7 0M204 51c2-2 5-2 7 0" stroke="#533326" strokeWidth="2" strokeLinecap="round" />
          <path d="M193 64c5 3 10 3 14 0" fill="none" stroke="#8c3e37" strokeWidth="2" strokeLinecap="round" />
          <g className="cf-intro__santa-wave">
            <path d="M221 87c11-12 18-21 19-31" fill="none" stroke="#c83d49" strokeWidth="13" strokeLinecap="round" />
            <path d="M235 55c5-11 11-15 15-12 4 3 0 9-4 13 8-8 15-6 16-1 1 5-7 9-15 13" fill="none" stroke="#efc39d" strokeWidth="9" strokeLinecap="round" />
            <circle cx="247" cy="44" r="5" fill="#fff" />
          </g>
          <path d="M174 86c-12 7-17 19-15 34" fill="none" stroke="#c83d49" strokeWidth="12" strokeLinecap="round" />
          <path d="M162 113h-1" stroke="#fff" strokeWidth="10" strokeLinecap="round" />
          <path d="M175 123c13 7 36 7 51 0" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
        </g>
      </svg>
    </div>
  );
}
