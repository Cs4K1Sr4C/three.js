// R21: load glTF files with embedded base64 buffers with the GLTFLoader of the code root ( parse of the text ), time it and hash the geometry.
//   node embedded-load.cjs <codeRoot> <dir> <out.json> <rounds> <label>
const fs = require( 'fs' );
const { withPage } = require( '/tmp/claude-0/s/109114456749/scratchpad/harness/harness.cjs' );

const [ , , codeRoot, dir, outFile, roundsArg = '5', label = '' ] = process.argv;
const files = fs.readdirSync( dir ).filter( n => n.endsWith( '.gltf' ) ).sort();

( async () => {

	await withPage( { codeRoot, noInstrument: true, mounts: { '/embedded/': dir + '/' } }, async ( page ) => {

		const results = await page.evaluate( async ( { files, rounds } ) => {

			const { GLTFLoader } = await import( 'three/addons/loaders/GLTFLoader.js' );
			const { LoaderUtils } = await import( 'three' );

			const hex = async ( bytes ) => Array.from( new Uint8Array( await crypto.subtle.digest( 'SHA-256', bytes ) ) ).map( b => b.toString( 16 ).padStart( 2, '0' ) ).join( '' );
			const out = [];

			for ( const file of files ) {

				const row = { file };

				try {

					const text = await ( await fetch( '/embedded/' + file ) ).text();
					row.chars = text.length;
					const json = JSON.parse( text );
					const uri = json.buffers[ 0 ].uri;

					// resolveURL alone, for the first buffer of the file
					const rs = [];
					for ( let i = 0; i < 9; i ++ ) { const t0 = performance.now(); const r = LoaderUtils.resolveURL( uri, '/embedded/' ); rs.push( performance.now() - t0 ); if ( r !== uri ) throw new Error( 'resolveURL changed the data URI' ); }
					rs.sort( ( a, b ) => a - b );
					row.resolveMs = +rs[ rs.length >> 1 ].toFixed( 3 );
					row.uriChars = uri.length;

					const times = [];
					let gltf = null;

					for ( let r = 0; r < rounds; r ++ ) {

						if ( gltf ) for ( const k of [] ) k;
						const t0 = performance.now();
						gltf = await new GLTFLoader().parseAsync( text, '/embedded/' );
						times.push( performance.now() - t0 );

					}

					times.sort( ( a, b ) => a - b );
					row.ms = +times[ times.length >> 1 ].toFixed( 1 );
					row.min = +times[ 0 ].toFixed( 1 );

					const parts = [];
					const objects = [];
					gltf.scene.traverse( o => { if ( o.geometry ) objects.push( o ); } );

					for ( const o of objects ) {

						const g = o.geometry;

						for ( const name of Object.keys( g.attributes ).sort() ) {

							const a = g.attributes[ name ];
							const array = a.isInterleavedBufferAttribute === true ? a.data.array : a.array;
							parts.push( name + ':' + await hex( new Uint8Array( array.buffer, array.byteOffset, array.byteLength ) ) );

						}

						if ( g.index ) parts.push( 'index:' + await hex( new Uint8Array( g.index.array.buffer, g.index.array.byteOffset, g.index.array.byteLength ) ) );

					}

					row.geometrySha = await hex( new TextEncoder().encode( parts.join( '|' ) ) );
					for ( const o of objects ) o.geometry.dispose();

				} catch ( e ) {

					row.error = String( e && e.message || e ).slice( 0, 200 );

				}

				out.push( row );

			}

			return out;

		}, { files, rounds: Number( roundsArg ) } );

		fs.writeFileSync( outFile, JSON.stringify( { codeRoot, label, results }, null, 1 ) );
		console.log( 'wrote', outFile, results.length, 'files;', results.filter( r => r.error ).length, 'errors' );

	} );

} )();
