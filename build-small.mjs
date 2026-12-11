// node --expose-gc build-small.mjs <root> <geom> <tris> : cold build (first of the process), then 150 warm builds in a row (no gc between them)
console.error = console.warn = () => {};
const [ , , root, geom, trisArg, repsArg = '150', gcMode = 'loop' ] = process.argv;
const T = await import( root + '/src/Three.Core.js' );
import { readFileSync, writeFileSync } from 'node:fs';
const gen = '/tmp/claude-0/s/109114456749/scratchpad/work/r20/p5/gen/BVHMesh-small-' + process.pid + '.mjs';
writeFileSync( gen, readFileSync( root + '/examples/jsm/objects/BVHMesh.js', 'utf8' ).replace( "from 'three'", `from '${root}/src/Three.Core.js'` ) );
const { BVHMesh } = await import( gen );
function lcg( seed ) { let s = seed >>> 0; return () => { s = ( s * 1664525 + 1013904223 ) >>> 0; return s / 4294967296; }; }
const tris = parseInt( trisArg ), r = lcg( 12345 );
let g;
if ( geom === 'sphere' ) { const h = Math.max( 2, Math.round( Math.sqrt( tris / 4 ) ) ); g = new T.SphereGeometry( 1, 2 * h, h ); }
else if ( geom === 'terrain' ) {
	const n = Math.max( 1, Math.round( Math.sqrt( tris / 2 ) ) );
	g = new T.PlaneGeometry( 10, 10, n, n ); g.rotateX( - Math.PI / 2 );
	const p = g.attributes.position;
	for ( let i = 0; i < p.count; i ++ ) { const x = p.getX( i ), z = p.getZ( i ); p.setY( i, Math.sin( x * 0.9 ) * Math.cos( z * 0.7 ) + 0.4 * Math.sin( x * 3.1 + z * 2.3 ) + 0.1 * Math.sin( x * 11 ) * Math.cos( z * 13 ) ); }
} else {
	const size = geom === 'soup' ? 2 * Math.cbrt( 1 / tris ) * 2 : 1.2;
	const p = new Float32Array( tris * 9 );
	for ( let i = 0; i < tris; i ++ ) { const cx = r() * 2 - 1, cy = r() * 2 - 1, cz = r() * 2 - 1; for ( let k = 0; k < 9; k += 3 ) { p[ i * 9 + k ] = cx + ( r() - 0.5 ) * size; p[ i * 9 + k + 1 ] = cy + ( r() - 0.5 ) * size; p[ i * 9 + k + 2 ] = cz + ( r() - 0.5 ) * size; } }
	g = new T.BufferGeometry(); g.setAttribute( 'position', new T.Float32BufferAttribute( p, 3 ) );
}
const mesh = new BVHMesh( g, new T.MeshBasicMaterial( { side: T.DoubleSide } ) );
const actual = ( g.index ? g.index.count : g.attributes.position.count ) / 3;
gc();
let t = performance.now();
mesh.buildBVH( { minTriangles: 1 } );
const cold = performance.now() - t;
const warm = [];
const reps = parseInt( repsArg );
for ( let i = 0; i < reps; i ++ ) { mesh.disposeBVH(); if ( gcMode === 'gc' ) gc(); t = performance.now(); mesh.buildBVH( { minTriangles: 1 } ); warm.push( performance.now() - t ); }
warm.sort( ( a, b ) => a - b );
console.log( JSON.stringify( { geom, tris: actual, coldMs: +cold.toFixed( 3 ), gcMode, reps, warmMedianMs: +warm[ reps >> 1 ].toFixed( 3 ), warmMinMs: +warm[ 0 ].toFixed( 3 ), warmP90Ms: +warm[ Math.floor( reps * 0.9 ) ].toFixed( 3 ) } ) );
