// usage: node analyse-equiv2.cjs <outdir>
const fs = require( 'fs' );
const O = process.argv[ 2 ];
const load = ( n ) => {
	const d = JSON.parse( fs.readFileSync( O + '/' + n + '.json', 'utf8' ) );
	const m = new Map();
	const rs = Array.isArray( d.results ) ? d.results : Object.values( d.results );
	for ( const r of rs ) m.set( r.asset, r );
	return m;
};
const names = [ 'ee-real-base', 'ee-real-base2', 'ee-real-cand', 'ee-none-base', 'ee-none-cand', 'ee-none-base2', 'ee-none-cand2' ];
const data = {};
for ( const n of names ) data[ n ] = load( n );
const assets = [ ...data[ 'ee-real-base' ].keys() ];

function same( a, b, key ) {
	if ( a.error || b.error ) return ( a.error || '' ) === ( b.error || '' ) ? 'err=' : 'ERR!';
	return a[ key ] === b[ key ] ? '=' : '≠';
}

console.log( 'asset'.padEnd( 34 ), 'real: base/base2 sha | base/cand sha | canon(all3) | json | bin(canon-eq) | jsonMode', '   none: base/cand sha | base/base2 | cand/cand2 | base/cand jsonMode' );
let cnt = { realShaBB: 0, realShaBC: 0, canonAll: 0, noneShaBC: 0, noneShaBB: 0, noneShaCC: 0, realJsonModeBC: 0, noneJsonModeBC: 0, errs: 0 };
for ( const a of assets ) {
	const rb = data[ 'ee-real-base' ].get( a ), rb2 = data[ 'ee-real-base2' ].get( a ), rc = data[ 'ee-real-cand' ].get( a );
	const nb = data[ 'ee-none-base' ].get( a ), nc = data[ 'ee-none-cand' ].get( a ), nb2 = data[ 'ee-none-base2' ].get( a ), nc2 = data[ 'ee-none-cand2' ].get( a );
	if ( rb.error ) {
		cnt.errs ++;
		const e = [ rb, rb2, rc, nb, nc, nb2, nc2 ].map( r => r.error || 'NOERR' );
		const allSame = e.every( x => x === e[ 0 ] );
		console.log( a.padEnd( 34 ), 'ERROR', allSame ? 'identical in all 7 runs' : 'DIFFERENT ERRORS', e[ 0 ].slice( 0, 60 ) );
		continue;
	}
	const canonAll = rb.canonSha === rb2.canonSha && rb.canonSha === rc.canonSha;
	console.log( a.padEnd( 34 ),
		same( rb, rb2, 'sha' ), same( rb, rc, 'sha' ), canonAll ? 'canon=' : 'CANON≠', same( rb, rc, 'jsonSha' ), same( rb, rc, 'binSha' ), same( rb, rc, 'jsonModeSha' ),
		'|', same( nb, nc, 'sha' ), same( nb, nb2, 'sha' ), same( nc, nc2, 'sha' ), same( nb, nc, 'jsonModeSha' ) );
	if ( rb.sha === rb2.sha ) cnt.realShaBB ++;
	if ( rb.sha === rc.sha ) cnt.realShaBC ++;
	if ( canonAll ) cnt.canonAll ++;
	if ( rb.jsonModeSha === rc.jsonModeSha ) cnt.realJsonModeBC ++;
	if ( nb.jsonModeSha === nc.jsonModeSha ) cnt.noneJsonModeBC ++;
	if ( nb.sha === nc.sha ) cnt.noneShaBC ++;
	if ( nb.sha === nb2.sha ) cnt.noneShaBB ++;
	if ( nc.sha === nc2.sha ) cnt.noneShaCC ++;
}
console.log( cnt, 'of', assets.length - cnt.errs, 'non-error assets' );
