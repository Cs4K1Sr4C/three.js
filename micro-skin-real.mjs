// R21 micro benchmark ( real sources ): SkinnedMesh.normalizeSkinWeights() of ROOT_ORIG ( variant orig ) or of ROOT_CAND ( any other variant ). The earlier two-variant version of micro-skin-real3.mjs, which the scripts of this branch run.
//   ROOT_ORIG=<root> ROOT_CAND=<root> node --expose-gc micro-skin-real.mjs x <variant: orig|cand> <mode: clean|polluted> <N vertices> [samples=15] [kind=f32|u8|u16|f32-degenerate]
// One variant per process ( the first argument is not used ); no source tree is modified, and normalizeSkinWeightsCandidate() below is an inline variant of an earlier run that nothing calls.
import { pathToFileURL } from 'node:url';

const [ , , root, variant, mode, nArg, samplesArg = '15', kind = 'f32' ] = process.argv;
const N = Number( nArg );
const samples = Number( samplesArg );

const T = await import( pathToFileURL( ( variant === 'cand' ? process.env.ROOT_CAND : process.env.ROOT_ORIG ) + '/src/Three.js' ).href );
const { SkinnedMesh, BufferGeometry, BufferAttribute, Float32BufferAttribute, Vector4, MeshBasicMaterial, InterleavedBuffer, InterleavedBufferAttribute } = T;

// ---- candidate ----
function normalizeSkinWeightsCandidate() {

	const skinWeight = this.geometry.attributes.skinWeight;
	const array = skinWeight.array;

	if ( skinWeight.isBufferAttribute === true && skinWeight.normalized === false && skinWeight.itemSize === 4 && array instanceof Float32Array ) {

		for ( let i = 0, l = skinWeight.count * 4; i < l; i += 4 ) {

			const x = array[ i ], y = array[ i + 1 ], z = array[ i + 2 ], w = array[ i + 3 ];
			const scale = 1.0 / ( Math.abs( x ) + Math.abs( y ) + Math.abs( z ) + Math.abs( w ) );

			if ( scale !== Infinity ) {

				array[ i ] = x * scale;
				array[ i + 1 ] = y * scale;
				array[ i + 2 ] = z * scale;
				array[ i + 3 ] = w * scale;

			} else {

				array[ i ] = 1;
				array[ i + 1 ] = 0;
				array[ i + 2 ] = 0;
				array[ i + 3 ] = 0;

			}

		}

		return;

	}

	const vector = new Vector4();

	for ( let i = 0, l = skinWeight.count; i < l; i ++ ) {

		vector.fromBufferAttribute( skinWeight, i );
		const scale = 1.0 / vector.manhattanLength();
		if ( scale !== Infinity ) vector.multiplyScalar( scale ); else vector.set( 1, 0, 0, 0 );
		skinWeight.setXYZW( i, vector.x, vector.y, vector.z, vector.w );

	}

}

// real source: nothing is installed, the variant selects the code root

// ---- data ----
let seed = 12345;
const rnd = () => ( seed = ( seed * 1664525 + 1013904223 ) >>> 0 ) / 4294967296;

function makeWeights( n ) {

	const a = new Float32Array( n * 4 );
	for ( let i = 0; i < n; i ++ ) {

		const k = 1 + ( ( rnd() * 4 ) | 0 ); // 1..4 influences
		let sum = 0;
		for ( let j = 0; j < k; j ++ ) { const v = rnd() + 0.01; a[ i * 4 + j ] = v; sum += v; }
		const jitter = 0.97 + rnd() * 0.06; // slightly off-normal, like exported data
		for ( let j = 0; j < k; j ++ ) a[ i * 4 + j ] = a[ i * 4 + j ] / sum * jitter;

	}

	if ( kind === 'f32-degenerate' ) {

		for ( let i = 0; i < n; i += 97 ) a[ i * 4 ] = a[ i * 4 + 1 ] = a[ i * 4 + 2 ] = a[ i * 4 + 3 ] = 0; // zero sums
		for ( let i = 5; i < n; i += 1009 ) a[ i * 4 + 2 ] = NaN;
		for ( let i = 11; i < n; i += 2003 ) a[ i * 4 + 1 ] = - 0.25;

	}

	return a;

}

function makeMesh( n ) {

	const g = new BufferGeometry();
	g.setAttribute( 'position', new Float32BufferAttribute( new Float32Array( n * 3 ), 3 ) );
	const w = makeWeights( n );
	let attr;
	if ( kind === 'u8' ) { const u = new Uint8Array( n * 4 ); for ( let i = 0; i < u.length; i ++ ) u[ i ] = Math.round( w[ i ] * 255 ); attr = new BufferAttribute( u, 4, true ); }
	else if ( kind === 'u16' ) { const u = new Uint16Array( n * 4 ); for ( let i = 0; i < u.length; i ++ ) u[ i ] = Math.round( w[ i ] * 65535 ); attr = new BufferAttribute( u, 4, true ); }
	else attr = new BufferAttribute( w, 4 );
	g.setAttribute( 'skinWeight', attr );
	g.setAttribute( 'skinIndex', new BufferAttribute( new Uint16Array( n * 4 ), 4 ) );
	return new SkinnedMesh( g, new MeshBasicMaterial() );

}

// ---- pollution: make Vector4 / BufferAttribute accessors megamorphic like a real app ----
if ( mode === 'polluted' ) {

	const arrays = [ new Float32Array( 64 ), new Float64Array( 64 ), new Int16Array( 64 ), new Uint16Array( 64 ), new Uint8Array( 64 ), new Int8Array( 64 ), new Int32Array( 64 ), new Uint32Array( 64 ) ];
	const attrs = [];
	for ( const a of arrays ) { attrs.push( new BufferAttribute( a, 4, false ) ); if ( ! ( a instanceof Float32Array || a instanceof Float64Array ) ) attrs.push( new BufferAttribute( a, 4, true ) ); }
	attrs.push( new InterleavedBufferAttribute( new InterleavedBuffer( new Float32Array( 64 ), 8 ), 4, 2 ) );
	const v = new Vector4();
	for ( let r = 0; r < 4000; r ++ ) for ( const at of attrs ) { v.fromBufferAttribute( at, r & 7 ); at.setXYZW( r & 7, v.x, v.y, v.z, v.w ); at.getX( 1 ); at.getW( 2 ); at.setX( 1, 3 ); }

}

// ---- measure ----
const meshes = [];
for ( let s = 0; s < samples + 3; s ++ ) { seed = 12345; meshes.push( makeMesh( N ) ); }

const times = [];
for ( let s = 0; s < samples + 3; s ++ ) {

	global.gc();
	const m = meshes[ s ];
	const t0 = process.hrtime.bigint();
	m.normalizeSkinWeights();
	const t1 = process.hrtime.bigint();
	if ( s >= 3 ) times.push( Number( t1 - t0 ) / 1e6 ); // 3 warm-up calls are dropped

}

// checksum of the result (FNV over the bits of the first and last mesh)
const f = new Float64Array( 1 ); const u = new Uint32Array( f.buffer );
let h = 2166136261;
const arr = meshes[ 0 ].geometry.attributes.skinWeight.array;
const view = new Uint8Array( arr.buffer, arr.byteOffset, arr.byteLength );
for ( let i = 0; i < view.length; i ++ ) h = Math.imul( h ^ view[ i ], 16777619 ) >>> 0;
times.sort( ( a, b ) => a - b );
console.log( JSON.stringify( { variant, mode, kind, N, median: +times[ times.length >> 1 ].toFixed( 4 ), min: +times[ 0 ].toFixed( 4 ), nsPerVertexMedian: +( times[ times.length >> 1 ] * 1e6 / N ).toFixed( 2 ), checksum: h } ) );
