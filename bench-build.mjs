// node --expose-gc bench-build.mjs <root> <variant=bvh> <geom> <tris> <mode> <outfile> [samples=7]
//   cold build ( first build in the process ), warm builds ( median of the next ones ), memory of the builds, geometry of bench-bvh.mjs
//   variant : mesh ( core Mesh ), bvh ( BVHMesh with the hierarchy ), unbuilt ( BVHMesh without ), array ( BVHMesh with a list of materials: not supported, raycast like a Mesh )
//   geom    : sphere, knot, terrain, soup ( small random triangles ), soupbig ( large random triangles, everything overlaps )
//   mode    : clean ( only this code ran before ) or polluted ( the shared call sites have seen other geometries, attribute types and object types )
console.error = console.warn = () => {};
const [ , , root, variant, geom, trisArg, mode, outfile, samplesArg = '7' ] = process.argv;
const T = await import( root + '/src/Three.Core.js' );
import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from 'node:fs';
const S = '/tmp/claude-0/s/109114456749/scratchpad';
mkdirSync( S + '/work/r20/p5/gen', { recursive: true } );
const genFile = S + '/work/r20/p5/gen/BVHMesh-bench-' + process.pid + '.mjs';
writeFileSync( genFile, readFileSync( process.env.BVH_FILE || root + '/examples/jsm/objects/BVHMesh.js', 'utf8' ).replace( "from 'three'", `from '${root}/src/Three.Core.js'` ) );
const { BVHMesh } = await import( genFile );
const { Mesh, BufferGeometry, Float32BufferAttribute, BufferAttribute, Int16BufferAttribute, Uint8BufferAttribute, Uint16BufferAttribute, Uint32BufferAttribute, InterleavedBuffer, InterleavedBufferAttribute, Vector3, Raycaster, MeshBasicMaterial, DoubleSide, Line, Points, Sprite, LineSegments, InstancedMesh, Matrix4 } = T;

function lcg( seed ) { let s = seed >>> 0; return () => { s = ( s * 1664525 + 1013904223 ) >>> 0; return s / 4294967296; }; }
const tris = parseInt( trisArg ), samples = parseInt( samplesArg );
const r = lcg( 12345 );

function pollute() {

	const rc = new Raycaster( new Vector3( 0, 0, 5 ), new Vector3( 0, 0, - 1 ) );
	const make = ( pos, idx, normalized ) => { const g = new BufferGeometry(); g.setAttribute( 'position', pos ); if ( idx ) g.setIndex( idx ); return g; };
	const p32 = [ - 1, - 1, 0, 1, - 1, 0, 0, 1, 0, 1, 1, 0 ];
	const geos = [
		make( new Float32BufferAttribute( p32.slice( 0, 9 ), 3 ) ),
		make( new Float32BufferAttribute( p32, 3 ), new Uint16BufferAttribute( [ 0, 1, 2, 2, 1, 3 ], 1 ) ),
		make( new Float32BufferAttribute( p32, 3 ), new Uint32BufferAttribute( [ 0, 1, 2, 2, 1, 3 ], 1 ) ),
		make( new Float32BufferAttribute( p32, 3 ), new Uint8BufferAttribute( [ 0, 1, 2, 2, 1, 3 ], 1 ) ),
		make( new BufferAttribute( new Float64Array( p32 ), 3 ), new Uint16BufferAttribute( [ 0, 1, 2, 2, 1, 3 ], 1 ) ),
		make( new Int16BufferAttribute( [ - 32767, - 32767, 0, 32767, - 32767, 0, 0, 32767, 0, 32767, 32767, 0 ], 3, true ), new Uint16BufferAttribute( [ 0, 1, 2, 2, 1, 3 ], 1 ) ),
		make( new InterleavedBufferAttribute( new InterleavedBuffer( new Float32Array( [ - 1, - 1, 0, 0, 0, 1, - 1, 0, 1, 0, 0, 1, 0, 0.5, 1, 1, 1, 0, 1, 1 ] ), 5 ), 3, 0 ), new Uint16BufferAttribute( [ 0, 1, 2, 2, 1, 3 ], 1 ) ),
		make( new Float32BufferAttribute( p32, 3 ), new Uint16BufferAttribute( [ 0, 1, 2, 2, 1, 3 ], 1 ) )
	];
	geos[ 1 ].setAttribute( 'uv', new Float32BufferAttribute( [ 0, 0, 1, 0, 0, 1, 1, 1 ], 2 ) );
	geos[ 2 ].setAttribute( 'uv', new Int16BufferAttribute( [ 0, 0, 100, 0, 0, 100, 100, 100 ], 2, true ) );
	geos[ 2 ].setAttribute( 'normal', new Float32BufferAttribute( [ 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1 ], 3 ) );
	geos[ 4 ].setAttribute( 'normal', new Int16BufferAttribute( [ 0, 0, 32767, 0, 0, 32767, 0, 0, 32767, 0, 0, 32767 ], 3, true ) );
	geos[ 7 ].setAttribute( 'uv1', new BufferAttribute( new Float64Array( [ 0, 0, 1, 0, 0, 1, 1, 1 ] ), 2 ) );
	const material = new MeshBasicMaterial( { side: DoubleSide } );
	const objects = [];
	for ( const g of geos ) { const m = new Mesh( g, material ); m.updateMatrixWorld( true ); objects.push( m ); }
	const lg = new BufferGeometry().setFromPoints( [ new Vector3( - 1, 0, 0 ), new Vector3( 1, 0, 0 ), new Vector3( 1, 1, 0 ) ] );
	objects.push( new Line( lg ), new LineSegments( lg ), new Points( lg ), new Sprite() );
	const im = new InstancedMesh( geos[ 1 ], material, 3 ); im.updateMatrixWorld( true ); objects.push( im );
	for ( const o of objects ) o.updateMatrixWorld( true );
	for ( let i = 0; i < 400; i ++ ) for ( const o of objects ) { rc.ray.origin.set( ( i % 7 ) * 0.1 - 0.3, ( i % 5 ) * 0.1 - 0.2, 5 ); rc.intersectObject( o ); }

}

if ( mode === 'polluted' ) pollute();

// geometry
function build() {

	let g;
	if ( geom === 'sphere' ) { const h = Math.max( 2, Math.round( Math.sqrt( tris / 4 ) ) ); g = new T.SphereGeometry( 1, 2 * h, h ); }
	else if ( geom === 'knot' ) { const radial = 12; g = new T.TorusKnotGeometry( 1, 0.35, Math.max( 3, Math.round( tris / ( 2 * radial ) ) ), radial ); }
	else if ( geom === 'terrain' ) {
		const n = Math.max( 1, Math.round( Math.sqrt( tris / 2 ) ) );
		g = new T.PlaneGeometry( 10, 10, n, n ); g.rotateX( - Math.PI / 2 );
		const p = g.attributes.position;
		for ( let i = 0; i < p.count; i ++ ) { const x = p.getX( i ), z = p.getZ( i ); p.setY( i, Math.sin( x * 0.9 ) * Math.cos( z * 0.7 ) + 0.4 * Math.sin( x * 3.1 + z * 2.3 ) + 0.1 * Math.sin( x * 11 ) * Math.cos( z * 13 ) ); }
		g.computeVertexNormals();
	}
	else if ( geom === 'soup' || geom === 'soupbig' ) {
		const size = geom === 'soup' ? 2 * Math.cbrt( 1 / tris ) * 2 : 1.2;
		const p = new Float32Array( tris * 9 );
		for ( let i = 0; i < tris; i ++ ) { const cx = r() * 2 - 1, cy = r() * 2 - 1, cz = r() * 2 - 1; for ( let k = 0; k < 9; k += 3 ) { p[ i * 9 + k ] = cx + ( r() - 0.5 ) * size; p[ i * 9 + k + 1 ] = cy + ( r() - 0.5 ) * size; p[ i * 9 + k + 2 ] = cz + ( r() - 0.5 ) * size; } }
		g = new BufferGeometry(); g.setAttribute( 'position', new Float32BufferAttribute( p, 3 ) );
	}
	else throw new Error( 'geom ' + geom );
	return g;

}

const geometry = build();
const material = new MeshBasicMaterial( { side: DoubleSide } );
const mesh = new BVHMesh( geometry, material );
geometry.computeBoundingSphere();
const actualTris = ( geometry.index ? geometry.index.count : geometry.attributes.position.count ) / 3;
const leaf = parseInt( process.env.BVH_LEAF || '4' );

if ( typeof gc === 'function' ) gc();
const m0 = process.memoryUsage();
const t0 = performance.now();
mesh.buildBVH( { minTriangles: 1, maxLeafSize: leaf } );
const coldMs = performance.now() - t0;
if ( mesh.bvh === null ) throw new Error( 'not built' );
const m1 = process.memoryUsage(); // no gc: the buffers of the build that are garbage are counted too
const peakArrayBuffers = m1.arrayBuffers - m0.arrayBuffers;
const bvhBytes = mesh.bvh.byteLength, nodeCount = mesh.bvh.nodeCount, maxDepth = mesh.bvh.maxDepth;
if ( typeof gc === 'function' ) gc();
const m2 = process.memoryUsage();
const retainedArrayBuffers = m2.arrayBuffers - m0.arrayBuffers;

const warm = [];
for ( let s = 0; s < samples; s ++ ) { mesh.disposeBVH(); if ( typeof gc === 'function' ) gc(); const a = performance.now(); mesh.buildBVH( { minTriangles: 1, maxLeafSize: leaf } ); warm.push( performance.now() - a ); }
warm.sort( ( a, b ) => a - b );

// the cost of a raycast that is the time that a build is worth ( rays that the Mesh raycast needs while the build takes )
const out = { variant: 'build', geom, mode, tris: actualTris, leaf, coldMs, warmMedianMs: warm[ samples >> 1 ], warmMinMs: warm[ 0 ], warmMaxMs: warm[ samples - 1 ], bvhBytes, nodeCount, maxDepth, peakArrayBuffers, retainedArrayBuffers, bytesPerTri: bvhBytes / actualTris, peakBytesPerTri: peakArrayBuffers / actualTris, node: process.version };
appendFileSync( outfile, JSON.stringify( out ) + '\n' );
