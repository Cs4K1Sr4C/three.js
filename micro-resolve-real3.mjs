// R21 micro benchmark: LoaderUtils.resolveURL() on data URIs of growing size, the real source tree that the variant names.
//   ROOT_ORIG=<root> ROOT_CAND3=<root> node --expose-gc micro-resolve-real3.mjs x <variant: orig|cand|cand3> <size bytes> [samples=21] [kind=b64|b64-nl]
// The code is the real src/loaders/LoaderUtils.js of the root in ROOT_<VARIANT> ( the first argument is not used ); resolveURLCandidate() below is an inline variant of an earlier run that nothing calls.
import { pathToFileURL } from 'node:url';

const [ , , root, variant, sizeArg, samplesArg = '21', kind = 'b64' ] = process.argv;
const size = Number( sizeArg );
const samples = Number( samplesArg );
const { LoaderUtils } = await import( pathToFileURL( process.env[ "ROOT_" + variant.toUpperCase() ] + '/src/loaders/LoaderUtils.js' ).href );

const _LS = String.fromCharCode( 0x2028 );
const _PS = String.fromCharCode( 0x2029 );

function resolveURLCandidate( url, path ) {

	// Invalid URL
	if ( typeof url !== 'string' || url === '' ) return '';

	// Host Relative URL
	if ( /^https?:\/\//i.test( path ) && /^\//.test( url ) ) {

		path = path.replace( /(^https?:\/\/[^\/]+).*/i, '$1' );

	}

	// Absolute URL http://,https://,//
	if ( /^(https?:)?\/\//i.test( url ) ) return url;

	// Data URI ( the same set of strings as /^data:.*,.*$/i, without scanning the payload with a backtracking pattern )
	if ( /^data:/i.test( url ) && url.indexOf( ',', 5 ) !== - 1 && url.indexOf( '\n', 5 ) === - 1 && url.indexOf( '\r', 5 ) === - 1 && url.indexOf( _LS, 5 ) === - 1 && url.indexOf( _PS, 5 ) === - 1 ) return url;

	// Blob URL
	if ( /^blob:.*$/i.test( url ) ) return url;

	// Relative URL
	return path + url;

}

const fn = LoaderUtils.resolveURL.bind( LoaderUtils );

// payload: base64 of random bytes ( built from a pool so that creating 64 MB is quick ); a fresh flat string per sample
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
let seed = 99;
const rnd = () => ( seed = ( seed * 1664525 + 1013904223 ) >>> 0 ) / 4294967296;
let chunk = '';
for ( let i = 0; i < 4096; i ++ ) chunk += alphabet[ ( rnd() * 64 ) | 0 ];
const make = () => {

	const parts = [ 'data:application/octet-stream;base64,' ];
	let n = 0;
	while ( n < size ) { parts.push( chunk ); n += chunk.length; if ( kind === 'b64-nl' && n % 65536 < 4096 ) parts.push( '\n' ); }
	const s = parts.join( '' );
	return s;

};

const uris = [];
for ( let i = 0; i < samples + 3; i ++ ) { const u = make(); uris.push( u ); }
// flatten ropes
for ( const u of uris ) u.charCodeAt( u.length - 1 );

const times = [];
let result = 0;
for ( let s = 0; s < samples + 3; s ++ ) {

	global.gc();
	const t0 = process.hrtime.bigint();
	const r = fn( uris[ s ], 'http://localhost/models/' );
	const t1 = process.hrtime.bigint();
	result += r === uris[ s ] ? 1 : 2;
	if ( s >= 3 ) times.push( Number( t1 - t0 ) / 1e6 );

}

times.sort( ( a, b ) => a - b );
console.log( JSON.stringify( { variant, kind, size, median: +times[ times.length >> 1 ].toFixed( 4 ), min: +times[ 0 ].toFixed( 4 ), identity: result } ) );
