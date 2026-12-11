// R21 micro benchmark: GLTFExporter ( binary GLB ) on synthetic geometry in Chromium; one process per code root.
//   node micro-export.cjs <codeRoot> <out.jsonl> <rounds> <vertexCounts comma> <clean|polluted> [label] [kind=plain|skin|int]
// Timing covers only exporter.parseAsync( mesh, { binary: true } ); the checksum of the produced GLB is computed outside of it.
const fs = require( 'fs' );
const { withPage } = require( '/tmp/claude-0/s/109114456749/scratchpad/harness/harness.cjs' );

const [ , , codeRoot, outFile, roundsArg = '5', sizesArg = '16384,131072,1048576', mode = 'clean', label = '', kind = 'plain' ] = process.argv;
const rounds = Number( roundsArg );

( async () => {

	await withPage( { codeRoot, noInstrument: true }, async ( page ) => {

		let cdp = null, profile = null;
		if ( process.env.PROFILE ) {

			cdp = await page.context().newCDPSession( page );
			await cdp.send( 'Profiler.enable' );
			await cdp.send( 'Profiler.setSamplingInterval', { interval: 100 } );
			await page.exposeFunction( '__startProfile', async () => { await cdp.send( 'Profiler.start' ); } );
			await page.exposeFunction( '__stopProfile', async () => { profile = ( await cdp.send( 'Profiler.stop' ) ).profile; } );

		}

		const rows = await page.evaluate( async ( { sizes, rounds, mode, kind } ) => {

			const THREE = await import( 'three' );
			const { GLTFExporter } = await import( 'three/addons/exporters/GLTFExporter.js' );

			let seed = 12345;
			const rnd = () => ( ( seed = ( Math.imul( seed, 1664525 ) + 1013904223 ) >>> 0 ) / 4294967296 );

			function makeGeometry( n, kind ) {

				const g = new THREE.BufferGeometry();
				const pos = new Float32Array( n * 3 ), nor = new Float32Array( n * 3 ), uv = new Float32Array( n * 2 );
				for ( let i = 0; i < n; i ++ ) {

					pos[ i * 3 ] = rnd() * 100 - 50; pos[ i * 3 + 1 ] = rnd() * 100 - 50; pos[ i * 3 + 2 ] = rnd() * 100 - 50;
					const x = rnd() - 0.5, y = rnd() - 0.5, z = rnd() - 0.5, l = Math.hypot( x, y, z ) || 1;
					nor[ i * 3 ] = x / l; nor[ i * 3 + 1 ] = y / l; nor[ i * 3 + 2 ] = z / l;
					uv[ i * 2 ] = rnd(); uv[ i * 2 + 1 ] = rnd();

				}

				g.setAttribute( 'position', new THREE.BufferAttribute( pos, 3 ) );
				g.setAttribute( 'normal', new THREE.BufferAttribute( nor, 3 ) );
				g.setAttribute( 'uv', new THREE.BufferAttribute( uv, 2 ) );
				const idx = n > 65535 ? new Uint32Array( n * 3 ) : new Uint16Array( n * 3 );
				for ( let i = 0; i < idx.length; i ++ ) idx[ i ] = Math.floor( rnd() * n );
				g.setIndex( new THREE.BufferAttribute( idx, 1 ) );

				if ( kind === 'int' ) {

					// quantised attributes: Int16 normalized positions, Uint8 normalized colours, Uint16 plain ids
					const q = new Int16Array( n * 3 ); for ( let i = 0; i < q.length; i ++ ) q[ i ] = Math.floor( rnd() * 65535 ) - 32768;
					const c = new Uint8Array( n * 3 ); for ( let i = 0; i < c.length; i ++ ) c[ i ] = Math.floor( rnd() * 256 );
					const s = new Uint16Array( n * 4 ); for ( let i = 0; i < s.length; i ++ ) s[ i ] = Math.floor( rnd() * 60 );
					const w = new Uint8Array( n * 4 ); for ( let i = 0; i < w.length; i ++ ) w[ i ] = Math.floor( rnd() * 256 );
					g.setAttribute( 'position', new THREE.BufferAttribute( q, 3, true ) );
					g.setAttribute( 'color', new THREE.BufferAttribute( c, 3, true ) );
					g.setAttribute( 'skinIndex', new THREE.BufferAttribute( s, 4 ) );
					g.setAttribute( 'skinWeight', new THREE.BufferAttribute( w, 4, true ) );

				}

				return g;

			}

			const exporter = new GLTFExporter();

			async function exportOnce( mesh ) {

				return await exporter.parseAsync( mesh, { binary: true } );

			}

			function checksum( ab ) {

				const u8 = new Uint8Array( ab );
				let h = 2166136261;
				for ( let i = 0; i < u8.length; i += 5 ) h = Math.imul( h ^ u8[ i ], 16777619 ) >>> 0;
				return ( h ^ u8.length ) >>> 0;

			}

			if ( mode === 'polluted' ) {

				// make the accessor sites ( getX/getY/..., DataView setters ) see every array type
				for ( const k of [ 'int', 'plain' ] ) {

					for ( let r = 0; r < 3; r ++ ) {

						const g = makeGeometry( 3000, k );
						await exportOnce( new THREE.Mesh( g, new THREE.MeshBasicMaterial() ) );

					}

				}

				const g16 = new THREE.BufferGeometry();
				g16.setAttribute( 'position', new THREE.BufferAttribute( new Int8Array( 300 ), 3 ) );
				g16.setAttribute( 'a', new THREE.BufferAttribute( new Uint8Array( 400 ), 4 ) );
				g16.setAttribute( 'b', new THREE.BufferAttribute( new Int16Array( 400 ), 4 ) );
				await exportOnce( new THREE.Mesh( g16, new THREE.MeshBasicMaterial() ) );

			}

			const out = [];

			for ( const n of sizes ) {

				const mesh = new THREE.Mesh( makeGeometry( n, kind ), new THREE.MeshBasicMaterial() );
				await exportOnce( mesh ); // warm up this size once
				if ( window.__startProfile ) await window.__startProfile();
				for ( let r = 0; r < rounds; r ++ ) {

					window.gc && window.gc();
					const t0 = performance.now();
					const ab = await exportOnce( mesh );
					const ms = performance.now() - t0;
					out.push( { n, round: r, ms: +ms.toFixed( 3 ), bytes: ab.byteLength, checksum: checksum( ab ) } );

				}

				if ( window.__stopProfile ) await window.__stopProfile();

			}

			return out;

		}, { sizes: sizesArg.split( ',' ).map( Number ), rounds, mode, kind } );

		if ( profile ) {

			const nodes = new Map( profile.nodes.map( n => [ n.id, n ] ) );
			const self = new Map(); let total = 0;
			for ( let i = 0; i < profile.samples.length; i ++ ) { const dt = profile.timeDeltas[ i ] / 1000; self.set( profile.samples[ i ], ( self.get( profile.samples[ i ] ) || 0 ) + dt ); total += dt; }
			const byFn = new Map();
			for ( const [ id, t ] of self ) { const cf = nodes.get( id ).callFrame; const file = ( cf.url || '' ).replace( /^http:\/\/[^/]+/, '' ) || '(native)'; const key = ( cf.functionName || '(anon)' ) + ' ' + file + ':' + ( cf.lineNumber + 1 ); byFn.set( key, ( byFn.get( key ) || 0 ) + t ); }
			console.log( 'profile total', total.toFixed( 1 ), 'ms' );
			for ( const [ k, v ] of [ ...byFn ].sort( ( a, b ) => b[ 1 ] - a[ 1 ] ).slice( 0, 16 ) ) console.log( String( v.toFixed( 1 ) ).padStart( 9 ), k );

		}

		for ( const r of rows ) fs.appendFileSync( outFile, JSON.stringify( { label, mode, kind, ...r } ) + '\n' );
		const by = {};
		for ( const r of rows ) ( by[ r.n ] = by[ r.n ] || [] ).push( r );
		const med = a => a.slice().sort( ( x, y ) => x - y )[ a.length >> 1 ];
		console.log( label.padEnd( 6 ), mode.padEnd(8), kind.padEnd(5), Object.entries( by ).map( ( [ n, v ] ) => `${ n }: med ${ med( v.map( x => x.ms ) ).toFixed( 1 ) } min ${ Math.min( ...v.map( x => x.ms ) ).toFixed( 1 ) } ck ${ v[ 0 ].checksum } B ${ v[ 0 ].bytes }` ).join( ' | ' ) );

	} );

} )().catch( e => { console.error( e ); process.exit( 1 ); } );
