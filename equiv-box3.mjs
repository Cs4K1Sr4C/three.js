// node equiv-box3.mjs <baseRoot> <candRoot> [cases]
// Box3.applyMatrix4() of the baseline and of the candidate on random and special boxes and matrices, compared with Object.is on all six bounds.
const [ , , baseRoot, candRoot, casesArg = '3000000' ] = process.argv;
const A = await import( baseRoot + '/src/Three.Core.js' );
const B = await import( candRoot + '/src/Three.Core.js' );

let seed = 12345; const rnd = () => { seed = ( seed * 1664525 + 1013904223 ) >>> 0; return seed / 4294967296; };
const special = [ 0, - 0, 1, - 1, 2, 0.5, Infinity, - Infinity, NaN, 1e-300, 1e300, - 1e300, 1e308, Number.MIN_VALUE ];
const pick = () => { const r = rnd(); if ( r < 0.35 ) return ( rnd() - 0.5 ) * 200; if ( r < 0.5 ) return Math.round( ( rnd() - 0.5 ) * 8 ); if ( r < 0.6 ) return 0; return special[ ( rnd() * special.length ) | 0 ]; };

let total = 0, affine = 0, differences = 0, nonFinite = 0, empty = 0, fast = 0, nonEmptyAffine = 0;
const shown = [];

for ( let n = 0, N = Number( casesArg ); n < N; n ++ ) {

	const f = n % 3 === 0 ? pick : () => ( rnd() - 0.5 ) * ( n % 2 ? 200 : 2 ); // a third of the cases contain special values
	const lo = [ f(), f(), f() ], hi = [ f(), f(), f() ];
	if ( n % 4 !== 2 ) for ( let k = 0; k < 3; k ++ ) if ( lo[ k ] > hi[ k ] ) { const t = lo[ k ]; lo[ k ] = hi[ k ]; hi[ k ] = t; } // three quarters of the boxes are not empty
	const el = new Array( 16 );
	for ( let i = 0; i < 16; i ++ ) el[ i ] = f();
	if ( n % 4 !== 0 ) { el[ 3 ] = 0; el[ 7 ] = 0; el[ 11 ] = 0; el[ 15 ] = 1; } // mostly affine
	if ( n % 8 === 1 ) for ( const k of [ 1, 2, 4, 6, 8, 9 ] ) el[ k ] = 0; // axis aligned
	if ( n % 16 === 5 ) el[ [ 3, 7, 11, 15 ][ n % 4 ] ] = el[ 3 ] === 0 ? 0.25 : 2; // an affine matrix with one entry of the last row changed

	const make = T => {

		const m = new T.Matrix4(); m.elements.splice( 0, 16, ...el );
		return [ new T.Box3( new T.Vector3( lo[ 0 ], lo[ 1 ], lo[ 2 ] ), new T.Vector3( hi[ 0 ], hi[ 1 ], hi[ 2 ] ) ), m ];

	};

	const [ a, ma ] = make( A ), [ b, mb ] = make( B );
	const wasEmpty = a.isEmpty();
	if ( wasEmpty ) empty ++;
	a.applyMatrix4( ma ); b.applyMatrix4( mb );
	total ++;
	const isAffine = el[ 3 ] === 0 && el[ 7 ] === 0 && el[ 11 ] === 0 && el[ 15 ] === 1;
	if ( isAffine ) affine ++;
	const finite = [ b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z ].every( Number.isFinite );
	if ( ! finite ) nonFinite ++;
	if ( isAffine && ! wasEmpty ) { nonEmptyAffine ++; if ( finite ) fast ++; } // a finite result of an affine matrix is the result of the nine products

	if ( ! ( Object.is( a.min.x, b.min.x ) && Object.is( a.min.y, b.min.y ) && Object.is( a.min.z, b.min.z ) && Object.is( a.max.x, b.max.x ) && Object.is( a.max.y, b.max.y ) && Object.is( a.max.z, b.max.z ) ) ) {

		differences ++;
		if ( shown.length < 8 ) shown.push( { lo, hi, el, base: [ a.min.x, a.min.y, a.min.z, a.max.x, a.max.y, a.max.z ], cand: [ b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z ] } );

	}

}

console.log( JSON.stringify( { total, notEmptyBoxes: total - empty, affineMatrices: affine, notEmptyWithAffineMatrix: nonEmptyAffine, finiteResultsOfThose: fast, resultsNotFinite: nonFinite, differences } ) );
for ( const s of shown ) console.log( JSON.stringify( s ) );
