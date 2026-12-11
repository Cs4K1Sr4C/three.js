// R21 load side equivalence on real assets: load every glTF of examples/models/gltf with the GLTFLoader of the code root ( which calls
// SkinnedMesh.normalizeSkinWeights() and LoaderUtils.resolveURL() ) and hash the geometry data of the result.
//   node parse-equiv.cjs <codeRoot> <out.json> [label]
const fs = require( 'fs' );
const path = require( 'path' );
const { withPage } = require( '/tmp/claude-0/s/109114456749/scratchpad/harness/harness.cjs' );

const [ , , codeRoot, outFile, label = '' ] = process.argv;
const modelDir = '/home/user/three.js/examples/models/gltf';
const assets = [];

( function walk( dir, rel ) {

	for ( const name of fs.readdirSync( dir ).sort() ) {

		const full = path.join( dir, name );
		if ( fs.statSync( full ).isDirectory() ) walk( full, rel + name + '/' );
		else if ( name.endsWith( '.glb' ) || name.endsWith( '.gltf' ) ) assets.push( rel + name );

	}

} )( modelDir, '' );

( async () => {

	await withPage( { codeRoot, noInstrument: true }, async ( page ) => {

		const results = await page.evaluate( async ( { assets } ) => {

			const { GLTFLoader } = await import( 'three/addons/loaders/GLTFLoader.js' );
			const { DRACOLoader } = await import( 'three/addons/loaders/DRACOLoader.js' );
			const { MeshoptDecoder } = await import( 'three/addons/libs/meshopt_decoder.module.js' );

			const draco = new DRACOLoader().setDecoderPath( '/examples/jsm/libs/draco/gltf/' );
			const hex = async ( bytes ) => Array.from( new Uint8Array( await crypto.subtle.digest( 'SHA-256', bytes ) ) ).map( b => b.toString( 16 ).padStart( 2, '0' ) ).join( '' );
			const bytesOf = ( attribute ) => {

				const array = attribute.isInterleavedBufferAttribute === true ? attribute.data.array : attribute.array;
				return new Uint8Array( array.buffer, array.byteOffset, array.byteLength );

			};

			const out = [];

			for ( const asset of assets ) {

				const row = { asset };

				try {

					const loader = new GLTFLoader().setDRACOLoader( draco ).setMeshoptDecoder( MeshoptDecoder );
					const gltf = await loader.loadAsync( '/examples/models/gltf/' + asset );

					let meshes = 0, skinned = 0, verts = 0;
					const parts = [];
					const weights = [];

					const objects = [];
					gltf.scene.traverse( o => { if ( o.geometry ) objects.push( o ); } );

					for ( const o of objects ) {

						const g = o.geometry;
						meshes ++;
						if ( o.isSkinnedMesh ) skinned ++;
						verts += g.attributes.position ? g.attributes.position.count : 0;

						for ( const name of Object.keys( g.attributes ).sort() ) {

							const a = g.attributes[ name ];
							const h = await hex( bytesOf( a ) );
							parts.push( name + ':' + a.itemSize + ':' + a.normalized + ':' + a.count + ':' + ( a.isInterleavedBufferAttribute ? a.data.array.constructor.name : a.array.constructor.name ) + ':' + h );
							if ( name === 'skinWeight' ) weights.push( h );

						}

						if ( g.index ) parts.push( 'index:' + g.index.count + ':' + g.index.array.constructor.name + ':' + await hex( bytesOf( g.index ) ) );

					}

					row.meshes = meshes; row.skinned = skinned; row.verts = verts;
					row.animations = gltf.animations.length;
					row.geometrySha = await hex( new TextEncoder().encode( parts.join( '|' ) ) );
					row.skinWeightSha = weights.length ? await hex( new TextEncoder().encode( weights.join( '|' ) ) ) : null;

					for ( const o of objects ) o.geometry.dispose();

				} catch ( e ) {

					row.error = String( e && e.message || e ).slice( 0, 200 );

				}

				out.push( row );

			}

			draco.dispose();
			return out;

		}, { assets } );

		fs.writeFileSync( outFile, JSON.stringify( { codeRoot, label, results }, null, 1 ) );
		console.log( 'wrote', outFile, results.length, 'assets;', results.filter( r => r.error ).length, 'errors;', results.reduce( ( s, r ) => s + ( r.skinned || 0 ), 0 ), 'skinned meshes' );

	} );

} )();
