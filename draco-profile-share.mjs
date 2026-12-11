// usage: node draco-profile-share.mjs <file.cpuprofile> ...
// Share of the CPU time of a `node --cpu-prof draco-node.mjs` run by the kind of code: WebAssembly ( the decoder ), the JavaScript of the worker ( draco-worker.js: the DRACOWorker function and the Emscripten glue ),
// the harness itself ( draco-node.mjs: the checksum ), the garbage collector, native code, and the rest ( module loading of Node ). ( idle ) is left out.
import fs from 'node:fs';
const rows = [];
for ( const file of process.argv.slice( 2 ) ) {

	const p = JSON.parse( fs.readFileSync( file, 'utf8' ) );
	const nodes = new Map( p.nodes.map( n => [ n.id, n ] ) );
	const t = { wasm: 0, js: 0, harness: 0, gc: 0, native: 0, rest: 0 };
	let total = 0;
	for ( let i = 0; i < p.samples.length; i ++ ) {

		const cf = nodes.get( p.samples[ i ] ).callFrame, dt = p.timeDeltas[ i ] / 1000, url = cf.url || '', fn = cf.functionName || '';
		if ( fn === '(idle)' ) continue;
		total += dt;
		if ( url.startsWith( 'wasm://' ) ) t.wasm += dt;
		else if ( url.endsWith( 'draco-worker.js' ) ) t.js += dt;
		else if ( url.endsWith( 'draco-node.mjs' ) ) t.harness += dt;
		else if ( fn === '(garbage collector)' ) t.gc += dt;
		else if ( fn === '(program)' || url === '' ) t.native += dt;
		else t.rest += dt;

	}

	const name = file.split( '/' ).pop().replace( /\.cpuprofile$/, '' );
	const pct = ( x ) => ( 100 * x / total ).toFixed( 1 ).padStart( 5 );
	rows.push( { name, total, t, pct } );
	console.log( name.padEnd( 34 ), 'total', total.toFixed( 0 ).padStart( 6 ), 'ms   wasm', pct( t.wasm ), '%   worker js', pct( t.js ), '%   harness', pct( t.harness ), '%   gc', pct( t.gc ), '%   native', pct( t.native ), '%   rest', pct( t.rest ), '%   wasm / ( wasm + worker js )', ( 100 * t.wasm / ( t.wasm + t.js ) ).toFixed( 1 ), '%' );

}
