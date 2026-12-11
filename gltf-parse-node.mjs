// R21: GLTFLoader.parse on real GLBs in Node (V8 only, no workers, no network). Images are stubbed, Draco assets are skipped.
//   node --expose-gc gltf-parse-node.mjs <codeRoot> <asset.glb> <rounds> <clean|polluted> [label]
// prints one JSON line: median / min parse time (ms) over <rounds> parses with a fresh GLTFLoader each, plus a structural checksum of the result.
// With --cpu-prof the profile is written by Node itself (see the caller).
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const [ , , root, asset, roundsArg = '15', mode = 'clean', label = '' ] = process.argv;
const rounds = Number( roundsArg );
const MODELS = '/home/user/three.js/examples/models/gltf/';

const THREE = await import( pathToFileURL( root + '/src/Three.js' ).href );
const { GLTFLoader } = await import( pathToFileURL( root + '/examples/jsm/loaders/GLTFLoader.js' ).href );
const { MeshoptDecoder } = await import( pathToFileURL( root + '/examples/jsm/libs/meshopt_decoder.module.js' ).href );

function makeLoader() {

	const loader = new GLTFLoader();
	loader.setMeshoptDecoder( MeshoptDecoder );
	loader.setKTX2Loader( {} );
	loader.register( ( parser ) => {

		parser.loadImageSource = () => Promise.resolve( new THREE.Texture() );
		return { name: 'R21_STUB_IMAGES' };

	} );
	return loader;

}

function parse( bytes ) {

	const ab = bytes.buffer.slice( bytes.byteOffset, bytes.byteOffset + bytes.byteLength ); // GLTFLoader may keep views into it
	return new Promise( ( resolve, reject ) => makeLoader().parse( ab, '', resolve, reject ) );

}

const read = ( name ) => new Uint8Array( fs.readFileSync( MODELS + name ) );

// natural pollution: other models parsed first so that the property accesses of the loader see many shapes
if ( mode === 'polluted' ) {

	for ( const name of [ 'Soldier.glb', 'Xbot.glb', 'steampunk_camera.glb', 'DragonAttenuation.glb', 'space_ship_hallway.glb', 'readyplayer.me.glb', 'RobotExpressive/RobotExpressive.glb', 'coffeemat.glb', 'facecap.glb' ] ) {

		if ( name === asset ) continue;
		const g = await parse( read( name ) );
		g.scene.traverse( o => o.geometry && o.geometry.dispose() );

	}

}

const bytes = read( asset );
const times = [];
let last = null;
for ( let i = 0; i < rounds + 3; i ++ ) {

	global.gc();
	const t0 = process.hrtime.bigint();
	last = await parse( bytes );
	const t1 = process.hrtime.bigint();
	if ( i >= 3 ) times.push( Number( t1 - t0 ) / 1e6 );
	if ( i < rounds + 2 ) last.scene.traverse( o => o.geometry && o.geometry.dispose() );

}

// structural checksum of the last result ( names, types, transforms, geometry bytes, material scalars, skin data, clips )
let h = 2166136261;
const mixStr = ( s ) => { for ( let i = 0; i < s.length; i ++ ) h = Math.imul( h ^ s.charCodeAt( i ), 16777619 ) >>> 0; };
const mixBytes = ( arr ) => { const v = new Uint8Array( arr.buffer, arr.byteOffset, arr.byteLength ); for ( let i = 0; i < v.length; i += 7 ) h = Math.imul( h ^ v[ i ], 16777619 ) >>> 0; };
let nodes = 0;
last.scene.traverse( ( o ) => {

	nodes ++;
	mixStr( o.type + '|' + o.name + '|' + o.visible + '|' + JSON.stringify( o.userData ) );
	mixBytes( new Float64Array( o.matrix.elements ) );
	if ( o.geometry ) { for ( const k of Object.keys( o.geometry.attributes ).sort() ) { mixStr( k ); mixBytes( o.geometry.attributes[ k ].array ); } if ( o.geometry.index ) mixBytes( o.geometry.index.array ); }
	if ( o.material ) { const m = o.material; mixStr( m.type + '|' + m.name + '|' + m.color.getHexString() + '|' + m.roughness + '|' + m.metalness + '|' + m.transparent + '|' + m.opacity ); }

} );
for ( const c of last.animations ) { mixStr( c.name + c.duration ); for ( const t of c.tracks ) { mixStr( t.name ); mixBytes( t.times ); mixBytes( t.values ); } }
times.sort( ( a, b ) => a - b );
console.log( JSON.stringify( { label, asset, mode, nodes, median: +times[ times.length >> 1 ].toFixed( 3 ), min: +times[ 0 ].toFixed( 3 ), checksum: h } ) );
