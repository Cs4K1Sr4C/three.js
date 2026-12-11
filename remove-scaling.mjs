// node --expose-gc remove-scaling.mjs <codeRoot> <N> [repeats]
// time to remove all N children of one parent, newest first, with parent.remove( child ); median of the repeats, in ms
const root = process.argv[ 2 ], N = + process.argv[ 3 ], R = + ( process.argv[ 4 ] || 5 );
const { Object3D } = await import( root + '/src/Three.Core.js' );
const t = [];
for ( let r = 0; r < R + 1; r ++ ) {

	const parent = new Object3D();
	const kids = [];
	for ( let i = 0; i < N; i ++ ) { const c = new Object3D(); kids.push( c ); parent.add( c ); }
	globalThis.gc();
	const t0 = process.hrtime.bigint();
	for ( let i = N - 1; i >= 0; i -- ) parent.remove( kids[ i ] );
	const t1 = process.hrtime.bigint();
	if ( parent.children.length !== 0 ) throw new Error( 'children left' );
	if ( r > 0 ) t.push( Number( t1 - t0 ) / 1e6 ); // the first round warms the code up

}
t.sort( ( a, b ) => a - b );
console.log( JSON.stringify( { N, ms: t[ t.length >> 1 ], min: t[ 0 ], max: t[ t.length - 1 ] } ) );
