// node --expose-gc kinds-step-mesh.mjs <codeRoot> <kinds seen before the measurement: 1..7>
// ns per triangle of Mesh.raycast() ( through Raycaster.intersectObject() ) on an indexed mesh with 180000 triangles, Float32 positions and a Uint32 index,
// after the accessors have seen the first K of these kinds of typed arrays ( Float32 is the first ): Float32, Uint16, Uint32, Uint8, Int16, Int8, Float64
const root = process.argv[ 2 ], K = + process.argv[ 3 ];
const { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, Raycaster, Vector3, Matrix4 } = await import( root + '/src/Three.Core.js' );
const order = [ Float32Array, Uint16Array, Uint32Array, Uint8Array, Int16Array, Int8Array, Float64Array ];
for ( let r = 0; r < 120; r ++ ) {

	for ( let k = 0; k < K; k ++ ) {

		const norm = k !== 0 && k !== 6 && k % 2 === 0;
		const a = new BufferAttribute( new order[ k ]( 3000 ), 3, norm );
		a.getX( 5 ); a.getY( 5 ); a.getZ( 5 ); a.setXY( 5, 1, 2 ); a.setXYZ( 5, 1, 2, 3 );
		const v = new Vector3(); for ( let i = 0; i < 1000; i ++ ) v.fromBufferAttribute( a, i );
		const ix = new BufferAttribute( new order[ k ]( 3000 ), 1, norm );
		for ( let i = 0; i < 1000; i ++ ) ix.getX( i );

	}

}

// 300 x 300 quads, two triangles each, a little noise in z
const w = 300, h = 300, nx = w + 1, ny = h + 1, n = nx * ny;
const p = new Float32Array( n * 3 ); let s = 9;
const rnd = () => ( ( s = ( s * 1664525 + 1013904223 ) >>> 0 ) / 4294967296 );
for ( let y = 0; y < ny; y ++ ) for ( let x = 0; x < nx; x ++ ) { const i = y * nx + x; p[ i * 3 ] = x; p[ i * 3 + 1 ] = y; p[ i * 3 + 2 ] = rnd() * 0.5; }
const idx = new Uint32Array( w * h * 6 ); let q = 0;
for ( let y = 0; y < h; y ++ ) for ( let x = 0; x < w; x ++ ) { const a = y * nx + x, b = a + 1, c = a + nx, d = c + 1; idx[ q ++ ] = a; idx[ q ++ ] = c; idx[ q ++ ] = b; idx[ q ++ ] = b; idx[ q ++ ] = c; idx[ q ++ ] = d; }
const g = new BufferGeometry();
g.setAttribute( 'position', new BufferAttribute( p, 3 ) );
g.setIndex( new BufferAttribute( idx, 1 ) );
g.computeBoundingSphere(); g.computeBoundingBox();
const mesh = new Mesh( g, new MeshBasicMaterial() ); mesh.updateMatrixWorld( true );
const rc = new Raycaster( new Vector3( w / 2 + 0.25, h / 2 + 0.25, 100 ), new Vector3( 0, 0, - 1 ) );

const tris = w * h * 2, t = []; let hits = 0;
for ( let r = 0; r < 25; r ++ ) {

	const t0 = process.hrtime.bigint();
	hits += rc.intersectObject( mesh, false ).length;
	const t1 = process.hrtime.bigint();
	if ( r >= 5 ) t.push( Number( t1 - t0 ) / tris );

}

t.sort( ( a, b ) => a - b );
console.log( JSON.stringify( { K, nsPerTriangle: + t[ t.length >> 1 ].toFixed( 2 ), hits } ) );
