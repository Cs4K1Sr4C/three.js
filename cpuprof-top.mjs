// usage: node cpuprof-top.mjs <file.cpuprofile> [topN=30]
import fs from 'node:fs';
const p = JSON.parse( fs.readFileSync( process.argv[ 2 ], 'utf8' ) );
const topN = Number( process.argv[ 3 ] || 30 );
const nodes = new Map( p.nodes.map( n => [ n.id, n ] ) );
const self = new Map(); let total = 0;
for ( let i = 0; i < p.samples.length; i ++ ) { const dt = p.timeDeltas[ i ] / 1000; self.set( p.samples[ i ], ( self.get( p.samples[ i ] ) || 0 ) + dt ); total += dt; }
const byFn = new Map(), byFile = new Map();
for ( const [ id, t ] of self ) { const cf = nodes.get( id ).callFrame; const file = ( cf.url || '' ).replace( /^file:\/\/.*\/(src|examples)\//, '/$1/' ) || '(native)'; const key = ( cf.functionName || '(anon)' ) + ' ' + file + ':' + ( cf.lineNumber + 1 ); byFn.set( key, ( byFn.get( key ) || 0 ) + t ); byFile.set( file, ( byFile.get( file ) || 0 ) + t ); }
const top = ( m, k ) => [ ...m ].sort( ( a, b ) => b[ 1 ] - a[ 1 ] ).slice( 0, k );
console.log( 'total', total.toFixed( 1 ), 'ms' );
for ( const [ k, v ] of top( byFn, topN ) ) console.log( String( v.toFixed( 2 ) ).padStart( 9 ), k );
console.log( '-- by file' );
for ( const [ k, v ] of top( byFile, 12 ) ) console.log( String( v.toFixed( 2 ) ).padStart( 9 ), k );
