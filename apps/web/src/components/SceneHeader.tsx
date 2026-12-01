import "./SceneHeader.css";
import { SCENE_PRODUCT_NAME, SCENE_TAGLINE } from "../copy.js";
import { STONE_PATH } from "./stonePath.js";
import {
  GROUND_Y,
  MOON,
  SCENE_HEIGHT,
  SCENE_WIDTH,
  STONES,
  TREE,
  crossPath,
  picketsPath,
  stoneTransform,
} from "./sceneGeometry.js";

// The scene is a decorative SVG. The product name and tagline live in a sibling
// header element, not in the SVG, so they keep the type tokens and stay readable to
// assistive technology. Every colour is set by SceneHeader.css from the tokens.
// The fog is two plain divs over the SVG, drifting in opposite directions.
export function SceneHeader(): JSX.Element {
  return (
    <div className="scene-header">
      <svg
        className="scene-header__svg"
        viewBox={`0 0 ${String(SCENE_WIDTH)} ${String(SCENE_HEIGHT)}`}
        preserveAspectRatio="xMaxYMax slice"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <path id="scene-stone" className="scene-header__stone-outline" d={STONE_PATH} />
          <radialGradient id="scene-moon-halo">
            <stop className="scene-header__halo-inner" offset="0" />
            <stop className="scene-header__halo-outer" offset="1" />
          </radialGradient>
        </defs>

        {/* Moon with a soft halo */}
        <circle
          className="scene-header__halo"
          cx={MOON.cx}
          cy={MOON.cy}
          r={MOON.haloR}
          fill="url(#scene-moon-halo)"
        />
        <circle className="scene-header__moon" cx={MOON.cx} cy={MOON.cy} r={MOON.r} />

        {/* Faint back row of stones */}
        {STONES.filter((s) => s.back === true).map((s) => (
          <use
            key={`back-${String(s.x)}`}
            className="scene-header__stone scene-header__stone--back"
            href="#scene-stone"
            transform={stoneTransform(s)}
          />
        ))}

        {/* Bare tree */}
        <g className="scene-header__tree">
          {TREE.map((limb) => (
            <path key={limb.d} d={limb.d} strokeWidth={limb.width} />
          ))}
        </g>

        {/* Front row of stones, one leaning, one with a cross */}
        {STONES.filter((s) => s.back !== true).map((s) => (
          <g key={`front-${String(s.x)}`}>
            <use
              className="scene-header__stone"
              href="#scene-stone"
              transform={stoneTransform(s)}
            />
            {s.cross === true && <path className="scene-header__cross" d={crossPath(s)} />}
          </g>
        ))}

        {/* Ground, then the fence in front of it */}
        <rect
          className="scene-header__ground"
          x="0"
          y={GROUND_Y}
          width={SCENE_WIDTH}
          height={SCENE_HEIGHT - GROUND_Y}
        />
        <path className="scene-header__ground-line" d={`M0,${String(GROUND_Y)} H${String(SCENE_WIDTH)}`} />
        <path
          className="scene-header__rail"
          d={`M0,158 H${String(SCENE_WIDTH)} M0,168 H${String(SCENE_WIDTH)}`}
        />
        <path className="scene-header__pickets" d={picketsPath()} />
      </svg>

      <div className="scene-header__fog scene-header__fog--low" aria-hidden="true" />
      <div className="scene-header__fog scene-header__fog--high" aria-hidden="true" />

      <header className="scene-header__title-block">
        <h1 className="scene-header__title">{SCENE_PRODUCT_NAME}</h1>
        <p className="scene-header__tagline">{SCENE_TAGLINE}</p>
      </header>
    </div>
  );
}
