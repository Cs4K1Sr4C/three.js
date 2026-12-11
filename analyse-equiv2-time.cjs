const fs = require( 'fs' );
const O = process.argv[ 2 ];
const load = ( n ) => {
	const d = JSON.parse( fs.readFileSync( O + '/' + n + '.json', 'utf8' ) );
	const m = new Map();
	const rs = Array.isArray( d.results ) ? d.results : Object.values( d.results );
	for ( const r of rs ) m.set( r.asset, r );
	return m;
};
const D = {};
for ( const n of [ 'ee-none-base', 'ee-none-cand', 'ee-none-base2', 'ee-none-cand2' ] ) D[ n ] = load( n );
const rows = [];
for ( const [ a, r ] of D[ 'ee-none-base' ] ) {
	if ( r.error ) continue;
	const b1 = r, c1 = D[ 'ee-none-cand' ].get( a ), b2 = D[ 'ee-none-base2' ].get( a ), c2 = D[ 'ee-none-cand2' ].get( a );
	const med = ( x, y ) => ( x.ms + y.ms ) / 2;
	const mn = ( x, y ) => Math.min( x.min, y.min );
	rows.push( {
		a,
		bytes: r.bytes,
		bMed: med( b1, b2 ), cMed: med( c1, c2 ),
		bMin: mn( b1, b2 ), cMin: mn( c1, c2 ),
		s1: b1.ms / c1.ms, s2: b2.ms / c2.ms
	} );
}
rows.sort( ( x, y ) => y.bMed - x.bMed );
console.log( 'asset'.padEnd( 34 ), 'MB'.padStart( 7 ), 'base med'.padStart( 9 ), 'cand med'.padStart( 9 ), 'x(med)'.padStart( 7 ), 'base min'.padStart( 9 ), 'cand min'.padStart( 9 ), 'x(min)'.padStart( 7 ), ' pair1  pair2' );
for ( const r of rows ) {
	console.log( r.a.padEnd( 34 ), ( r.bytes / 1048576 ).toFixed( 2 ).padStart( 7 ), r.bMed.toFixed( 1 ).padStart( 9 ), r.cMed.toFixed( 1 ).padStart( 9 ), ( r.bMed / r.cMed ).toFixed( 2 ).padStart( 7 ), r.bMin.toFixed( 1 ).padStart( 9 ), r.cMin.toFixed( 1 ).padStart( 9 ), ( r.bMin / r.cMin ).toFixed( 2 ).padStart( 7 ), ' ', r.s1.toFixed( 2 ), ' ', r.s2.toFixed( 2 ) );
}
const geo = ( xs ) => Math.exp( xs.reduce( ( s, x ) => s + Math.log( x ), 0 ) / xs.length );
console.log( 'geomean x(med):', geo( rows.map( r => r.bMed / r.cMed ) ).toFixed( 3 ), ' x(min):', geo( rows.map( r => r.bMin / r.cMin ) ).toFixed( 3 ) );
const tot = ( k ) => rows.reduce( ( s, r ) => s + r[ k ], 0 );
console.log( 'total base med', tot( 'bMed' ).toFixed( 0 ), 'ms; total cand med', tot( 'cMed' ).toFixed( 0 ), 'ms; ratio', ( tot( 'bMed' ) / tot( 'cMed' ) ).toFixed( 2 ) );
const worst = rows.slice().sort( ( x, y ) => ( x.bMed / x.cMed ) - ( y.bMed / y.cMed ) ).slice( 0, 5 );
console.log( 'lowest speedups:', worst.map( r => r.a + ' ' + ( r.bMed / r.cMed ).toFixed( 2 ) ).join( ', ' ) );
