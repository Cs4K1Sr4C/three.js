// usage: node analyse-real-time.cjs <outdir>
// The export with the textures ( PNG encoding by the browser ): ee-real-base and ee-real-base2 are two processes of the old code, ee-real-cand one process of the new code.
// before = mean of the two old processes per file, after = the new process; the totals are sums over the files that load.
const fs = require( 'fs' );
const O = process.argv[ 2 ];
const load = ( n ) => {
	const d = JSON.parse( fs.readFileSync( O + '/' + n + '.json', 'utf8' ) );
	const m = new Map();
	const rs = Array.isArray( d.results ) ? d.results : Object.values( d.results );
	for ( const r of rs ) m.set( r.asset, r );
	return m;
};
const b1 = load( 'ee-real-base' ), b2 = load( 'ee-real-base2' ), c = load( 'ee-real-cand' );
const rows = [];
for ( const [ a, r ] of b1 ) {
	if ( r.error ) continue;
	const before = ( r.ms + b2.get( a ).ms ) / 2, after = c.get( a ).ms;
	rows.push( { a, before, after, x: before / after } );
}
rows.sort( ( p, q ) => q.before - p.before );
for ( const r of rows ) console.log( r.a.padEnd( 34 ), r.before.toFixed( 1 ).padStart( 9 ), r.after.toFixed( 1 ).padStart( 9 ), r.x.toFixed( 2 ).padStart( 7 ) );
const tb = rows.reduce( ( s, r ) => s + r.before, 0 ), ta = rows.reduce( ( s, r ) => s + r.after, 0 );
console.log( 'files', rows.length, ' total before', tb.toFixed( 0 ), 'ms after', ta.toFixed( 0 ), 'ms ratio', ( tb / ta ).toFixed( 2 ), ' per file min', Math.min( ...rows.map( r => r.x ) ).toFixed( 2 ), 'max', Math.max( ...rows.map( r => r.x ) ).toFixed( 2 ) );
