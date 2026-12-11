import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
const [ , , root, asset ] = process.argv;
const THREE = await import( pathToFileURL( root + '/src/Three.js' ).href );
const { GLTFLoader } = await import( pathToFileURL( root + '/examples/jsm/loaders/GLTFLoader.js' ).href );
const { MeshoptDecoder } = await import( pathToFileURL( root + '/examples/jsm/libs/meshopt_decoder.module.js' ).href );
const counts = new Map(); let pluginsPerCall = 0, calls = 0; let wrapped = false; let getDep = new Map(); let cacheHit = 0, cacheMiss = 0;
const loader = new GLTFLoader(); loader.setMeshoptDecoder( MeshoptDecoder ); loader.setKTX2Loader( {} );
loader.register( ( parser ) => {
	parser.loadImageSource = () => Promise.resolve( new THREE.Texture() );
	if ( ! wrapped ) {
		wrapped = true;
		const proto = Object.getPrototypeOf( parser );
		for ( const name of [ '_invokeOne', '_invokeAll' ] ) {
			const orig = proto[ name ];
			proto[ name ] = function ( func ) {
				const m = /ext\.(\w+)/.exec( func.toString() ); const key = name + ' ' + ( m ? m[ 1 ] : '?' );
				counts.set( key, ( counts.get( key ) || 0 ) + 1 ); calls ++; pluginsPerCall += Object.keys( this.plugins ).length + 1;
				return orig.call( this, func );
			};
		}
		const gd = proto.getDependency;
		proto.getDependency = function ( type, index ) { getDep.set( type, ( getDep.get( type ) || 0 ) + 1 ); return gd.call( this, type, index ); };
	}
	return { name: 'R21_STUB_IMAGES' };
} );
const bytes = fs.readFileSync( '/home/user/three.js/examples/models/gltf/' + asset );
const ab = bytes.buffer.slice( bytes.byteOffset, bytes.byteOffset + bytes.byteLength );
const g = await new Promise( ( res, rej ) => loader.parse( ab, '', res, rej ) );
console.log( asset, 'invoke calls', calls, 'avg plugins/call', ( pluginsPerCall / calls ).toFixed( 1 ) );
console.log( [ ...counts ].sort( ( a, b ) => b[ 1 ] - a[ 1 ] ).map( ( [ k, v ] ) => k + ' x' + v ).join( '\n' ) );
console.log( 'getDependency by type', JSON.stringify( Object.fromEntries( getDep ) ) );
