// node equiv-uuid.mjs <baselineRoot> <candidateRoot>: the same Math.random sequence must give the same ids
const [ , , rootA, rootB ] = process.argv;
const A = await import( rootA + '/src/math/MathUtils.js' );
const B = await import( rootB + '/src/math/MathUtils.js' );

const realRandom = Math.random;
function seeded( seed, specials ) { let s = seed >>> 0, k = 0; return () => { if ( k < specials.length ) return specials[ k ++ ]; s = ( s * 1664525 + 1013904223 ) >>> 0; return s / 4294967296; }; }

const specials = [ 0, 0, 0, 0, 1 - Number.EPSILON / 2, 1 - Number.EPSILON / 2, 1 - Number.EPSILON / 2, 1 - Number.EPSILON / 2, 0.5, 0.5, 0.5, 0.5, 1 / 256, 255 / 256, 1 / 65536, 15 / 16, 0.0625, 0.999, 0.001, 0.75 ];
for ( let v = 0; v < 256; v ++ ) specials.push( v / 256, ( v + 0.5 ) / 256, ( v + 1 ) / 256 - 1e-12 );

let n = 0, bad = 0, first = null;
const re = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

for ( const count of [ 5 ] ) {

	for ( let seed = 1; seed <= 5; seed ++ ) {

		Math.random = seeded( seed, seed === 1 ? specials : [] );
		const seqA = []; for ( let i = 0; i < 400000; i ++ ) seqA.push( A.generateUUID() );
		Math.random = seeded( seed, seed === 1 ? specials : [] );
		for ( let i = 0; i < 400000; i ++ ) {

			const b = B.generateUUID(); n ++;
			if ( b !== seqA[ i ] || ! re.test( b ) || typeof b !== 'string' ) { bad ++; if ( first === null ) first = { i, a: seqA[ i ], b }; }

		}

	}

}

Math.random = realRandom;
console.log( `${n} ids compared, ${bad} different`, first ? JSON.stringify( first ) : '' );
process.exit( bad ? 1 : 0 );
