// R21: run the DRACOLoader worker code ( the DRACOWorker function body ) in Node on the Draco bufferViews of a GLB, single thread.
//   node --expose-gc draco-node.mjs <codeRoot> <asset.glb> <rounds> [label]
// Prints per round the total worker time for all primitives ( ms ) and a checksum of every decoded array.
// Use --cpu-prof to see JS wrapper time vs WebAssembly time.
import fs from 'node:fs';
import vm from 'node:vm';

const [ , , root, asset, roundsArg = '10', label = '' ] = process.argv;
const rounds = Number( roundsArg );

// ---- GLB ----
const buf = fs.readFileSync( '/home/user/three.js/examples/models/gltf/' + asset );
const jsonLen = buf.readUInt32LE( 12 );
const json = JSON.parse( buf.toString( 'utf8', 20, 20 + jsonLen ) );
const binStart = 20 + jsonLen + 8;
const COMPONENT = { 5120: 'Int8Array', 5121: 'Uint8Array', 5122: 'Int16Array', 5123: 'Uint16Array', 5125: 'Uint32Array', 5126: 'Float32Array' };
const SEMANTIC = { POSITION: 'position', NORMAL: 'normal', COLOR_0: 'color', TEXCOORD_0: 'uv' };

const tasks = [];
for ( const mesh of json.meshes || [] ) for ( const prim of mesh.primitives ) {

	const ext = prim.extensions && prim.extensions.KHR_draco_mesh_compression;
	if ( ! ext ) continue;
	const bv = json.bufferViews[ ext.bufferView ];
	const start = binStart + ( bv.byteOffset || 0 );
	const bytes = buf.subarray( start, start + bv.byteLength );
	// like GLTFLoader.decodePrimitive: attribute ids by semantic name, types from the accessors; the glTF names stay as keys
	const attributeIDs = {}, attributeTypes = {};
	for ( const name in ext.attributes ) {

		const key = name.toLowerCase().replace( /_\d+$/, '' ); // not needed for the benchmark: only the set of ( id, type ) pairs matters
		attributeIDs[ name ] = ext.attributes[ name ];
		attributeTypes[ name ] = COMPONENT[ json.accessors[ prim.attributes[ name ] ].componentType ];

	}

	tasks.push( { bytes, taskConfig: { attributeIDs, attributeTypes, useUniqueIDs: true, vertexColorSpace: 'srgb-linear' } } );

}

if ( tasks.length === 0 ) throw new Error( 'no Draco primitives in ' + asset );

// ---- worker source ( the same text the loader puts into the Blob ) ----
const loaderSrc = fs.readFileSync( root + '/examples/jsm/loaders/DRACOLoader.js', 'utf8' );
const start = loaderSrc.indexOf( 'function DRACOWorker()' );
const end = loaderSrc.indexOf( 'export {', start );
const fnText = loaderSrc.slice( start, end );
const workerBody = fnText.substring( fnText.indexOf( '{' ) + 1, fnText.lastIndexOf( '}' ) );
const glue = fs.readFileSync( '/home/user/three.js/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js', 'utf8' );
const wasm = fs.readFileSync( '/home/user/three.js/examples/jsm/libs/draco/gltf/draco_decoder.wasm' );
const wasmBinary = wasm.buffer.slice( wasm.byteOffset, wasm.byteOffset + wasm.byteLength );

const replies = [];
let resolveReply = null;
// a DedicatedWorkerGlobalScope look-alike: no `process`/`require`, so that the Emscripten glue takes its web-worker path
const sandbox = {
	console, setTimeout, clearTimeout, TextDecoder, TextEncoder, URL,
	importScripts() {}, location: { href: 'file:///draco-worker.js' },
	postMessage( msg ) { replies.push( msg ); if ( resolveReply ) resolveReply( msg ); }
};
const ctx = vm.createContext( sandbox );
vm.runInContext( 'self = globalThis;', ctx );
vm.runInContext( glue + '\n' + workerBody, ctx, { filename: 'draco-worker.js' } );

ctx.onmessage( { data: { type: 'init', decoderConfig: { wasmBinary: wasmBinary.slice( 0 ) } } } );

function decodeOne( task, id ) {

	return new Promise( ( resolve ) => {

		resolveReply = resolve;
		const copy = task.bytes.buffer.slice( task.bytes.byteOffset, task.bytes.byteOffset + task.bytes.byteLength );
		ctx.onmessage( { data: { type: 'decode', id, taskConfig: task.taskConfig, buffer: copy } } );

	} );

}

// wait for the module
await decodeOne( tasks[ 0 ], 0 );

function checksum( msg ) {

	let h = 2166136261;
	const mix = ( arr ) => { const v = new Uint8Array( arr.buffer, arr.byteOffset, arr.byteLength ); for ( let i = 0; i < v.length; i += 3 ) h = Math.imul( h ^ v[ i ], 16777619 ) >>> 0; h = Math.imul( h ^ v.length, 16777619 ) >>> 0; };
	for ( const a of msg.geometry.attributes ) { mix( a.array ); h = Math.imul( h ^ ( a.itemSize * 31 + a.count ), 16777619 ) >>> 0; }
	if ( msg.geometry.index ) { mix( msg.geometry.index.array ); h = Math.imul( h ^ msg.geometry.index.array.constructor.BYTES_PER_ELEMENT, 16777619 ) >>> 0; }
	return h;

}

const times = [];
let sum = 0;
let verts = 0, tris = 0, indexBytes = 0, attrBytes = 0;
for ( let r = 0; r < rounds + 2; r ++ ) {

	global.gc();
	const t0 = process.hrtime.bigint();
	sum = 0;
	for ( let i = 0; i < tasks.length; i ++ ) {

		const msg = await decodeOne( tasks[ i ], i + 1 );
		if ( r === rounds + 1 ) {

			sum = ( sum + checksum( msg ) ) >>> 0;
			if ( i === 0 ) { verts = 0; tris = 0; indexBytes = 0; attrBytes = 0; }
			verts += msg.geometry.attributes[ 0 ].count; if ( msg.geometry.index ) { tris += msg.geometry.index.array.length / 3; indexBytes += msg.geometry.index.array.byteLength; }
			for ( const a of msg.geometry.attributes ) attrBytes += a.array.byteLength;

		}

	}

	const t1 = process.hrtime.bigint();
	if ( r >= 2 ) times.push( Number( t1 - t0 ) / 1e6 );

}

times.sort( ( a, b ) => a - b );
console.log( JSON.stringify( { label, asset, tasks: tasks.length, verts, tris, median: +times[ times.length >> 1 ].toFixed( 2 ), min: +times[ 0 ].toFixed( 2 ), checksum: sum, indexBytes, attrBytes } ) );
