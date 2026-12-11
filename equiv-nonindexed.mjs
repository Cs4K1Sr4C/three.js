// node equiv-nonindexed.mjs <baseRoot> <candRoot>
const [ , , baseRoot, candRoot ] = process.argv;
const A = await import( baseRoot + '/src/Three.Core.js' );
const B = await import( candRoot + '/src/Three.Core.js' );

let seed = 99; const rnd = () => { seed = ( seed * 1664525 + 1013904223 ) >>> 0; return seed / 4294967296; };
const kinds = [ Float32Array, Float64Array, Int16Array, Uint16Array, Int8Array, Uint8Array, Int32Array, Uint32Array ];

function fill( arr ) { const u8 = new Uint8Array( arr.buffer, arr.byteOffset, arr.byteLength ); for ( let i = 0; i < u8.length; i ++ ) u8[ i ] = ( rnd() * 256 ) | 0; return arr; }
// floats: avoid NaN payload ambiguity in the baseline (element copies canonicalize some NaNs); use finite random values
function fillTyped( C, n, offsetElems = 0 ) {

	const buf = new ArrayBuffer( ( n + offsetElems ) * C.BYTES_PER_ELEMENT + 8 );
	const a = new C( buf, offsetElems * C.BYTES_PER_ELEMENT, n );
	for ( let i = 0; i < n; i ++ ) a[ i ] = ( C === Float32Array || C === Float64Array ) ? ( rnd() - 0.5 ) * 100 : ( rnd() * 65535 ) | 0;
	return a;

}

function buildGeometry( T, spec ) {

	const g = new T.BufferGeometry();
	for ( const a of spec.attrs ) {

		let attr;
		if ( a.interleaved ) {

			const data = new T.InterleavedBuffer( a.data.slice(), a.stride );
			attr = new T.InterleavedBufferAttribute( data, a.itemSize, a.offset, a.normalized );

		} else attr = new T.BufferAttribute( a.data.slice(), a.itemSize, a.normalized );
		g.setAttribute( a.name, attr );

	}

	if ( spec.morph ) g.morphAttributes.position = [ new T.BufferAttribute( spec.morph.slice(), 3 ) ];
	g.setIndex( new T.BufferAttribute( spec.index.slice(), 1 ) );
	for ( const gr of spec.groups ) g.addGroup( gr[ 0 ], gr[ 1 ], gr[ 2 ] );
	return g;

}

function same( a, b ) {

	if ( a.constructor.name !== b.constructor.name || a.itemSize !== b.itemSize || a.normalized !== b.normalized || a.array.constructor.name !== b.array.constructor.name || a.array.length !== b.array.length ) return false;
	const x = new Uint8Array( a.array.buffer, a.array.byteOffset, a.array.byteLength ), y = new Uint8Array( b.array.buffer, b.array.byteOffset, b.array.byteLength );
	for ( let i = 0; i < x.length; i ++ ) if ( x[ i ] !== y[ i ] ) return false;
	return true;

}

let cases = 0, bad = 0, oob = 0;
for ( let n = 0; n < 12000; n ++ ) {

	const count = 1 + ( rnd() * 40 | 0 );
	const attrs = [];
	const na = 1 + ( rnd() * 3 | 0 );
	for ( let k = 0; k < na; k ++ ) {

		const C = kinds[ rnd() * kinds.length | 0 ], itemSize = 1 + ( rnd() * 4 | 0 ), normalized = C !== Float32Array && C !== Float64Array && rnd() < 0.5;
		if ( rnd() < 0.35 ) {

			const stride = itemSize + ( rnd() * 4 | 0 ), offset = rnd() * ( stride - itemSize + 1 ) | 0;
			const data = fillTyped( C, count * stride, ( rnd() * 3 | 0 ) ); // misaligned views
			attrs.push( { name: 'a' + k, interleaved: true, data, stride, offset, itemSize, normalized } );

		} else attrs.push( { name: 'a' + k, interleaved: false, data: fillTyped( C, count * itemSize, rnd() * 3 | 0 ), itemSize, normalized } );

	}

	const triangles = 1 + ( rnd() * 30 | 0 );
	// index arrays of every type: unsigned ones take the new path, the others (negative or fractional indices included) the loop over the elements
	const types = [ Uint16Array, Uint32Array, Uint8Array, Int8Array, Int16Array, Int32Array, Float32Array, Float64Array ];
	const I = types[ rnd() * types.length | 0 ];
	const index = new I( triangles * 3 );
	const outOfRange = n % 97 === 0;
	const odd = n % 53 === 0; // negative and fractional values, which only the signed and the float arrays can hold
	for ( let i = 0; i < index.length; i ++ ) {

		let v = ( rnd() * ( outOfRange ? count + 3 : count ) ) | 0;
		if ( odd && rnd() < 0.2 ) v = rnd() < 0.5 ? - 1 - ( rnd() * 3 | 0 ) : v + 0.5;
		index[ i ] = v;

	}

	if ( outOfRange ) oob ++;
	const spec = { attrs, index, groups: [ [ 0, triangles * 3, 0 ] ], morph: rnd() < 0.3 ? fillTyped( Float32Array, count * 3 ) : null };
	const a = buildGeometry( A, spec ).toNonIndexed(), b = buildGeometry( B, spec ).toNonIndexed();
	cases ++;
	let ok = Object.keys( a.attributes ).length === Object.keys( b.attributes ).length;
	for ( const k in a.attributes ) ok = ok && same( a.attributes[ k ], b.attributes[ k ] );
	if ( spec.morph ) ok = ok && same( a.morphAttributes.position[ 0 ], b.morphAttributes.position[ 0 ] );
	ok = ok && a.groups.length === b.groups.length && a.index === null && b.index === null;
	if ( ! ok ) { bad ++; if ( bad < 4 ) console.log( 'MISMATCH', n, attrs.map( x => [ x.data.constructor.name, x.itemSize, x.interleaved, x.stride, x.offset, x.data.byteOffset ] ) ); }

}

console.log( JSON.stringify( { cases, outOfRangeCases: oob, mismatches: bad } ) );
