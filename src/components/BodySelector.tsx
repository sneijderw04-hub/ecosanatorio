import { useState } from "react";

type Zone = "neck" | "abdomen" | "flanks" | "pelvic";

type Study = { id: string; name: string };

interface Props {
  studies: Study[];
  selectedStudyId: string;
  onSelectStudy: (id: string) => void;
}

const ZONE_KEYWORDS: Record<Exclude<Zone, "pelvic">, RegExp> = {
  neck: /tiroide/i,
  abdomen: /abdomin/i,
  flanks: /renal(?!\s*vesical)|^renal$/i,
};

function findStudy(studies: Study[], regex: RegExp) {
  return studies.find((s) => regex.test(s.name));
}

export function BodySelector({ studies, selectedStudyId, onSelectStudy }: Props) {
  const [hover, setHover] = useState<Zone | null>(null);
  const [pelvicOpen, setPelvicOpen] = useState(false);

  const renalVesical = studies.find((s) => /renal\s*vesical(?!.*prost)/i.test(s.name));
  const renoVesicalProst = studies.find((s) => /(reno|renal)\s*vesical.*prost/i.test(s.name));

  const selectedName = studies.find((s) => s.id === selectedStudyId)?.name ?? "";
  const activeZone: Zone | null =
    /tiroide/i.test(selectedName)
      ? "neck"
      : /abdomin/i.test(selectedName)
      ? "abdomen"
      : /renal\s*vesical|prost/i.test(selectedName)
      ? "pelvic"
      : /renal/i.test(selectedName)
      ? "flanks"
      : null;

  const handleZone = (zone: Zone) => {
    if (zone === "pelvic") {
      setPelvicOpen((v) => !v);
      return;
    }
    const study = findStudy(studies, ZONE_KEYWORDS[zone]);
    if (study) onSelectStudy(study.id);
  };

  const zoneFill = (zone: Zone) => {
    const isActive = activeZone === zone || hover === zone;
    return isActive ? "var(--mint)" : "transparent";
  };

  const zoneStroke = (zone: Zone) => {
    const isActive = activeZone === zone || hover === zone;
    return isActive ? "var(--primary)" : "transparent";
  };

  const labels: Record<Zone, string> = {
    neck: "Tiroides",
    abdomen: "Abdomen",
    flanks: "Renal",
    pelvic: "Pélvica",
  };

  const currentLabel = hover ? labels[hover] : activeZone ? labels[activeZone] : "Tocá una zona";

  return (
    <div className="rounded-xl bg-white border border-border p-3 flex items-center gap-3">
      <div className="relative shrink-0">
        <svg
          viewBox="0 0 80 160"
          className="h-32 w-auto"
          style={{ filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.04))" }}
        >
          {/* Body silhouette - minimalist */}
          <g fill="#f4f3ef" stroke="#d9d7d1" strokeWidth="1" strokeLinejoin="round">
            {/* Head */}
            <circle cx="40" cy="14" r="9" />
            {/* Neck */}
            <rect x="36" y="22" width="8" height="6" />
            {/* Torso */}
            <path d="M22 32 Q22 28 28 28 L52 28 Q58 28 58 32 L60 70 Q60 78 54 80 L26 80 Q20 78 20 70 Z" />
            {/* Hips/pelvis */}
            <path d="M24 80 L56 80 L58 100 Q58 105 52 105 L28 105 Q22 105 22 100 Z" />
            {/* Arms */}
            <path d="M22 32 Q16 34 14 50 L13 72 Q13 76 16 76 Q19 76 19 72 L20 50 Z" />
            <path d="M58 32 Q64 34 66 50 L67 72 Q67 76 64 76 Q61 76 61 72 L60 50 Z" />
            {/* Legs */}
            <path d="M28 105 L27 150 Q27 154 31 154 Q35 154 35 150 L37 105 Z" />
            <path d="M52 105 L53 150 Q53 154 49 154 Q45 154 45 150 L43 105 Z" />
          </g>

          {/* Interactive zones */}
          {/* Neck */}
          <rect
            x="34" y="22" width="12" height="8" rx="2"
            fill={zoneFill("neck")} stroke={zoneStroke("neck")} strokeWidth="1.2"
            opacity="0.75"
            role="button"
            aria-label="Seleccionar estudio de tiroides"
            className="cursor-pointer transition-all"
            onMouseEnter={() => setHover("neck")}
            onMouseLeave={() => setHover(null)}
            onClick={() => handleZone("neck")}
          />
          {/* Abdomen */}
          <ellipse
            cx="40" cy="60" rx="14" ry="10"
            fill={zoneFill("abdomen")} stroke={zoneStroke("abdomen")} strokeWidth="1.2"
            opacity="0.75"
            role="button"
            aria-label="Seleccionar estudio de abdomen"
            className="cursor-pointer transition-all"
            onMouseEnter={() => setHover("abdomen")}
            onMouseLeave={() => setHover(null)}
            onClick={() => handleZone("abdomen")}
          />
          {/* Flanks (kidneys) - two small ovals on the sides */}
          <g
            role="button"
            aria-label="Seleccionar estudio renal"
            className="cursor-pointer transition-all"
            onMouseEnter={() => setHover("flanks")}
            onMouseLeave={() => setHover(null)}
            onClick={() => handleZone("flanks")}
            opacity="0.75"
          >
            <ellipse cx="25" cy="62" rx="3.5" ry="6"
              fill={zoneFill("flanks")} stroke={zoneStroke("flanks")} strokeWidth="1.2" />
            <ellipse cx="55" cy="62" rx="3.5" ry="6"
              fill={zoneFill("flanks")} stroke={zoneStroke("flanks")} strokeWidth="1.2" />
          </g>
          {/* Pelvic */}
          <ellipse
            cx="40" cy="92" rx="13" ry="8"
            fill={zoneFill("pelvic")} stroke={zoneStroke("pelvic")} strokeWidth="1.2"
            opacity="0.75"
            role="button"
            aria-label="Seleccionar estudio pélvico"
            className="cursor-pointer transition-all"
            onMouseEnter={() => setHover("pelvic")}
            onMouseLeave={() => setHover(null)}
            onClick={() => handleZone("pelvic")}
          />
        </svg>
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground font-medium">
          Selector visual
        </p>
        <p className="text-sm font-medium text-foreground mt-0.5 truncate">
          {currentLabel}
        </p>
        <p className="text-[11px] text-muted-foreground mt-1 leading-snug">
          Tocá la zona del cuerpo para elegir el estudio.
        </p>

        {pelvicOpen && (renalVesical || renoVesicalProst) && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {renalVesical && (
              <button
                type="button"
                onClick={() => {
                  onSelectStudy(renalVesical.id);
                  setPelvicOpen(false);
                }}
                className={`text-[11px] rounded-full px-2.5 py-1 border transition ${
                  selectedStudyId === renalVesical.id
                    ? "bg-mint/60 border-mint text-foreground"
                    : "bg-white border-border hover:bg-mint/30"
                }`}
              >
                Renal vesical
              </button>
            )}
            {renoVesicalProst && (
              <button
                type="button"
                onClick={() => {
                  onSelectStudy(renoVesicalProst.id);
                  setPelvicOpen(false);
                }}
                className={`text-[11px] rounded-full px-2.5 py-1 border transition ${
                  selectedStudyId === renoVesicalProst.id
                    ? "bg-mint/60 border-mint text-foreground"
                    : "bg-white border-border hover:bg-mint/30"
                }`}
              >
                Reno vesical prostática
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
