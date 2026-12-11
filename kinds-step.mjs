// node --expose-gc kinds-step.mjs <codeRoot> <kinds seen before the measurement: 1..7>
// ns per vertex of BufferAttribute.applyMatrix3() on a Float32 attribute with three components, after the accessors have
// seen the first K of these kinds of typed arrays ( Float32 is the first ): Float32, Uint16, Uint32, Uint8, Int16, Int8, Float64
const root = process.argv[ 2 ], K = + process.argv[ 3 ];
const { BufferAttribute, Matrix3, Matrix4, Vector3 } = await import( root + '/src/Three.Core.js' );
const order = [ Float32Array, Uint16Array, Uint32Array, Uint8Array, Int16Array, Int8Array, Float64Array ];
const m3 = new Matrix3().getNormalMatrix( new Matrix4().makeRotationAxis( new Vector3( 1, 2, 3 ).normalize(), 0.3 ) );
for ( let r = 0; r < 120; r ++ ) {

	for ( let k = 0; k < K; k ++ ) {

		const norm = k !== 0 && k !== 6 && k % 2 === 0;
		const a = new BufferAttribute( new order[ k ]( 3000 ), 3, norm );
		a.getX( 5 ); a.getY( 5 ); a.getZ( 5 ); a.setXY( 5, 1, 2 ); a.setXYZ( 5, 1, 2, 3 );
		const v = new Vector3(); for ( let i = 0; i < 1000; i ++ ) v.fromBufferAttribute( a, i );
		a.applyMatrix3( m3 );

	}

}

const N = 200000;
const arr = new Float32Array( N * 3 ); for ( let i = 0; i < arr.length; i ++ ) arr[ i ] = Math.sin( i ) * 50;
const attr = new BufferAttribute( arr, 3 );
const t = [];
for ( let r = 0; r < 25; r ++ ) {

	const t0 = process.hrtime.bigint();
	attr.applyMatrix3( m3 );
	const t1 = process.hrtime.bigint();
	if ( r >= 5 ) t.push( Number( t1 - t0 ) / N );

}
t.sort( ( a, b ) => a - b );
console.log( JSON.stringify( { K, nsPerVertex: + t[ t.length >> 1 ].toFixed( 2 ) } ) );
