// Retained and transient ArrayBuffer memory of one build, with the lazy sweeping of the backing stores awaited.
import * as T from '../../../wt-merge-sf82/src/Three.js';
import { BVHMesh } from '../../../wt-merge-sf82/examples/jsm/objects/BVHMesh.js';

const sleep = ms => new Promise( r => setTimeout( r, ms ) );
async function settle() { for ( let i = 0; i < 4; i ++ ) { gc(); await sleep( 120 ); } }

for ( const [ name, make ] of [
	[ 'sphere 65024', () => new T.SphereGeometry( 1, 256, 128 ) ],
	[ 'sphere 522728', () => new T.SphereGeometry( 1, 722, 362 ) ],
	[ 'terrain 65522', () => { const g = new T.PlaneGeometry( 10, 10, 181, 181 ); return g; } ]
] ) {

	const geometry = make();
	const mesh = new BVHMesh( geometry, new T.MeshBasicMaterial() );
	await settle();
	const m0 = process.memoryUsage().arrayBuffers;
	mesh.buildBVH( { minTriangles: 1 } );
	const m1 = process.memoryUsage().arrayBuffers;
	await settle();
	const m2 = process.memoryUsage().arrayBuffers;
	const tris = geometry.index.count / 3;
	const bvh = mesh.bvh;
	console.log( name, 'tris', tris, 'byteLength', bvh.byteLength, ( bvh.byteLength / tris ).toFixed( 1 ), 'B/tri | right after build +', ( ( m1 - m0 ) / tris ).toFixed( 1 ), 'B/tri | after gc and settling +', ( ( m2 - m0 ) / tris ).toFixed( 1 ), 'B/tri' );

}
