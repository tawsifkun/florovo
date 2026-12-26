import * as THREE from 'three'

// The same light on the same models, without the sums that come to nothing. Three.js works out every light for every pixel,
// also on the side turned away from it and for a light that is out, which the fireworks' own light is most of the evening.
// What reaches the screen is the same: light on a face turned away is multiplied by nought in the end.

const swap = (part: 'lights_fragment_begin' | 'shadowmap_pars_fragment', from: string | RegExp, to: string) => {
  const was = THREE.ShaderChunk[part], now = was.replace(from, to)
  if (now === was && import.meta.env.DEV) console.warn(`shading: nothing to change in ${part}, has Three.js been updated?`)
  THREE.ShaderChunk[part] = now
}

// Only lights that are on, and only where they can reach.
swap(
  'lights_fragment_begin',
  /(getDirectionalLightInfo\( directionalLight, directLight \);)([\s\S]*?)(RE_Direct\( directLight, [^;]*;)/,
  `$1
		if ( dot( geometryNormal, directLight.direction ) > 0.0 && directLight.color.r + directLight.color.g + directLight.color.b > 0.0 ) {
$2$3
		}`,
)

// The five looks at the shadow map stand in a spiral that is turned a little for each pixel. One turn does for all five.
const TURN = 2.399963229728653
const spots = Array.from({ length: 5 }, (_, i) => {
  const r = Math.sqrt((i + 0.5) / 5)
  return [Math.cos(i * TURN) * r, Math.sin(i * TURN) * r].map((v) => v.toFixed(9)).join(', ')
})
swap('shadowmap_pars_fragment', /float phi = interleavedGradientNoise\( gl_FragCoord\.xy \) \* PI2;(\s*shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample)/, `float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				float co = cos( phi ), si = sin( phi );
				mat2 turned = mat2( co, si, - si, co );$1`)
spots.forEach((at, i) => swap('shadowmap_pars_fragment', `vogelDiskSample( ${i}, 5, phi ) * radius, shadowCoord.z`, `turned * vec2( ${at} ) * radius, shadowCoord.z`))
