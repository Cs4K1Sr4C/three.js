// R21 equivalence check on real assets: load every GLB with the GLTFLoader of the code root, export it again in binary mode with the
// GLTFExporter of the same code root and print the SHA-256 of the produced file ( and of its JSON chunk ).
//   node export-equiv.cjs <codeRoot> <out.json> <assets comma | all> [exportRounds=3] [label] [textures=real|none]
// The images of an export are encoded in parallel and land in the buffer in the order in which the encoders finish: the files of two
// runs of the SAME code differ for assets with several textures. canonSha is independent of that order ( bufferViews are replaced by
// the hash of their bytes ); with textures=none the files themselves are deterministic.
const fs = require( 'fs' );
const path = require( 'path' );
const { withPage } = require( '/tmp/claude-0/s/109114456749/scratchpad/harness/harness.cjs' );

const [ , , codeRoot, outFile, assetArg = 'all', roundsArg = '3', label = '', texturesArg = 'real' ] = process.argv;
const modelDir = '/home/user/three.js/examples/models/gltf';
const assets = assetArg === 'all' ? fs.readdirSync( modelDir ).filter( n => n.endsWith( '.glb' ) ).sort() : assetArg.split( ',' );

( async () => {

	await withPage( { codeRoot, noInstrument: true }, async ( page ) => {

		const results = await page.evaluate( async ( { assets, rounds, textures } ) => {

			const THREE = await import( 'three' );
			const { GLTFLoader } = await import( 'three/addons/loaders/GLTFLoader.js' );
			const { DRACOLoader } = await import( 'three/addons/loaders/DRACOLoader.js' );
			const { MeshoptDecoder } = await import( 'three/addons/libs/meshopt_decoder.module.js' );
			const { GLTFExporter } = await import( 'three/addons/exporters/GLTFExporter.js' );

			const draco = new DRACOLoader().setDecoderPath( '/examples/jsm/libs/draco/gltf/' );
			const hex = async ( buffer ) => Array.from( new Uint8Array( await crypto.subtle.digest( 'SHA-256', buffer ) ) ).map( b => b.toString( 16 ).padStart( 2, '0' ) ).join( '' );
			const out = [];

			// the content of the file independent of the order of the bufferViews
			const canonical = async ( glb ) => {

				const view = new DataView( glb );
				const jl = view.getUint32( 12, true );
				const json = JSON.parse( new TextDecoder().decode( new Uint8Array( glb, 20, jl ) ) );
				const bin = new Uint8Array( glb, 20 + jl + 8, view.getUint32( 20 + jl, true ) );
				const hashes = [];

				for ( const bv of json.bufferViews || [] ) {

					const o = bv.byteOffset || 0;
					hashes.push( ( await hex( bin.slice( o, o + bv.byteLength ) ) ) + ':' + bv.byteLength + ':' + ( bv.target || '' ) + ':' + ( bv.byteStride || '' ) );

				}

				for ( const a of json.accessors || [] ) if ( a.bufferView !== undefined ) a.bufferView = hashes[ a.bufferView ];
				for ( const i of json.images || [] ) if ( i.bufferView !== undefined ) i.bufferView = hashes[ i.bufferView ];
				delete json.bufferViews; delete json.buffers;

				return await hex( new TextEncoder().encode( JSON.stringify( json ) + '|' + hashes.slice().sort().join( ',' ) ) );

			};

			for ( const asset of assets ) {

				const row = { asset };

				try {

					const loader = new GLTFLoader().setDRACOLoader( draco ).setMeshoptDecoder( MeshoptDecoder );
					const gltf = await loader.loadAsync( '/examples/models/gltf/' + asset );

					if ( textures === 'none' ) gltf.scene.traverse( o => { if ( o.material ) for ( const m of Array.isArray( o.material ) ? o.material : [ o.material ] ) for ( const k of Object.keys( m ) ) if ( m[ k ] && m[ k ].isTexture ) m[ k ] = null; } );

					let verts = 0, tris = 0, attrs = 0;
					gltf.scene.traverse( o => { if ( o.isMesh || o.isPoints || o.isLine ) { const g = o.geometry; verts += g.attributes.position.count; tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3; attrs += Object.keys( g.attributes ).length; } } );
					row.verts = verts; row.tris = Math.round( tris ); row.attrs = attrs; row.animations = gltf.animations.length;

					const times = [];
					let glb = null;

					for ( let r = 0; r < rounds; r ++ ) {

						const t0 = performance.now();
						glb = await new GLTFExporter().parseAsync( gltf.scene, { binary: true, animations: gltf.animations } );
						times.push( performance.now() - t0 );

					}

					times.sort( ( a, b ) => a - b );
					row.ms = +times[ times.length >> 1 ].toFixed( 1 );
					row.min = +times[ 0 ].toFixed( 1 );
					row.bytes = glb.byteLength;
					row.sha = await hex( glb );
					row.canonSha = await canonical( glb );

					const jsonLength = new DataView( glb ).getUint32( 12, true );
					row.jsonSha = await hex( glb.slice( 20, 20 + jsonLength ) );
					row.binSha = await hex( glb.slice( 20 + jsonLength + 8 ) );

					// the .gltf JSON mode as well ( embedded base64 buffers )
					const json = await new GLTFExporter().parseAsync( gltf.scene, { binary: false, animations: gltf.animations } );
					row.jsonModeSha = await hex( new TextEncoder().encode( JSON.stringify( json ) ) );

					gltf.scene.traverse( o => { if ( o.geometry ) o.geometry.dispose(); } );

				} catch ( e ) {

					row.error = String( e && e.message || e ).slice( 0, 200 );

				}

				out.push( row );

			}

			draco.dispose();
			return out;

		}, { assets, rounds: Number( roundsArg ), textures: texturesArg } );

		fs.writeFileSync( outFile, JSON.stringify( { codeRoot, label, results }, null, 1 ) );
		console.log( 'wrote', outFile, results.length, 'assets;', results.filter( r => r.error ).length, 'errors' );

	} );

} )();
