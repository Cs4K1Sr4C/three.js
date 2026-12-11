// R21: make glTF files with embedded base64 buffers ( data URIs ) from real assets, with the exporter of the code root ( textures removed ).
//   node embedded-make.cjs <codeRoot> <outDir> <assets comma>
const fs = require( 'fs' );
const { withPage } = require( '/tmp/claude-0/s/109114456749/scratchpad/harness/harness.cjs' );

const [ , , codeRoot, outDir, assetArg ] = process.argv;
const assets = assetArg.split( ',' );
fs.mkdirSync( outDir, { recursive: true } );

( async () => {

	await withPage( { codeRoot, noInstrument: true }, async ( page ) => {

		for ( const asset of assets ) {

			const text = await page.evaluate( async ( asset ) => {

				const { GLTFLoader } = await import( 'three/addons/loaders/GLTFLoader.js' );
				const { DRACOLoader } = await import( 'three/addons/loaders/DRACOLoader.js' );
				const { MeshoptDecoder } = await import( 'three/addons/libs/meshopt_decoder.module.js' );
				const { GLTFExporter } = await import( 'three/addons/exporters/GLTFExporter.js' );

				const draco = new DRACOLoader().setDecoderPath( '/examples/jsm/libs/draco/gltf/' );
				const gltf = await new GLTFLoader().setDRACOLoader( draco ).setMeshoptDecoder( MeshoptDecoder ).loadAsync( '/examples/models/gltf/' + asset );
				gltf.scene.traverse( o => { if ( o.material ) for ( const m of Array.isArray( o.material ) ? o.material : [ o.material ] ) for ( const k of Object.keys( m ) ) if ( m[ k ] && m[ k ].isTexture ) m[ k ] = null; } );
				const json = await new GLTFExporter().parseAsync( gltf.scene, { binary: false, animations: gltf.animations } );
				draco.dispose();
				return JSON.stringify( json );

			}, asset );

			const file = outDir + '/' + asset.replace( /\.glb$/, '' ) + '.gltf';
			fs.writeFileSync( file, text );
			console.log( file, ( text.length / 1048576 ).toFixed( 2 ), 'MB' );

		}

	} );

} )();
