// node equiv-linedist.mjs <baselineRoot> <candidateRoot>
// Builds identical line geometries (same seeded data) in two copies of the library, runs computeLineDistances() and compares
// the resulting lineDistance attribute bit for bit (Uint32 view, so NaN payloads and signed zeros count too).
const [ , , rootA, rootB ] = process.argv;

const A = await import( rootA + '/src/Three.Core.js' );
const B = await import( rootB + '/src/Three.Core.js' );

function lcg( seed ) { let s = seed >>> 0; return () => { s = ( s * 1664525 + 1013904223 ) >>> 0; return s / 4294967296; }; }

function positionAttribute( T, kind, f32, itemSize = 3 ) {

	switch ( kind ) {

		case 'f32': return new T.Float32BufferAttribute( f32.slice(), itemSize );
		case 'f32n': return new T.BufferAttribute( f32.slice(), itemSize, true );
		case 'f64': return new T.BufferAttribute( Float64Array.from( f32 ), itemSize );
		case 'i16n': return new T.BufferAttribute( Int16Array.from( f32, v => Math.round( v * 32767 / 2 ) ), itemSize, true );
		case 'u16n': return new T.BufferAttribute( Uint16Array.from( f32, v => Math.round( ( v / 4 + 0.5 ) * 65535 ) ), itemSize, true );
		case 'i8n': return new T.BufferAttribute( Int8Array.from( f32, v => Math.round( v * 127 / 2 ) ), itemSize, true );
		case 'f16': return new T.Float16BufferAttribute( f32.slice(), itemSize );
		case 'view': {

			// a Float32Array view into a larger buffer, starting at a byte offset
			const buffer = new ArrayBuffer( f32.length * 4 + 16 );
			const view = new Float32Array( buffer, 8, f32.length );
			view.set( f32 );
			return new T.BufferAttribute( view, itemSize );

		}
		case 'itl': {

			const count = Math.floor( f32.length / itemSize ), stride = itemSize + 3, data = new Float32Array( count * stride );
			for ( let i = 0; i < count; i ++ ) for ( let j = 0; j < itemSize; j ++ ) data[ i * stride + 3 + j ] = f32[ i * itemSize + j ];
			return new T.InterleavedBufferAttribute( new T.InterleavedBuffer( data, stride ), itemSize, 3 );

		}
		default: throw new Error( kind );

	}

}

function makeData( count, itemSize, seed, special ) {

	const r = lcg( seed );
	const data = new Float32Array( count * itemSize );
	for ( let i = 0; i < data.length; i ++ ) data[ i ] = ( r() - 0.5 ) * 2 * 100;
	if ( special === 'nan' && data.length > 8 ) { data[ 4 ] = NaN; data[ data.length - 2 ] = Infinity; data[ 7 ] = - 0; }
	return data;

}

function distances( T, Type, kind, f32, itemSize, indexed ) {

	const geometry = new T.BufferGeometry();
	geometry.setAttribute( 'position', positionAttribute( T, kind, f32, itemSize ) );
	if ( indexed ) geometry.setIndex( [ 0, 1, 2 ] );

	const object = new T[ Type ]( geometry );
	const warnings = [];
	const warn = console.warn;
	console.warn = ( ...args ) => warnings.push( args.join( ' ' ) );

	try {

		const result = object.computeLineDistances();
		if ( result !== object ) throw new Error( 'computeLineDistances() does not return the line' );

	} catch ( e ) {

		return { threw: String( e.constructor.name ) };

	} finally {

		console.warn = warn;

	}

	const attribute = geometry.getAttribute( 'lineDistance' );
	if ( attribute === undefined ) return { none: true, warnings };

	return { itemSize: attribute.itemSize, count: attribute.count, normalized: attribute.normalized, bits: Array.from( new Uint32Array( attribute.array.buffer, attribute.array.byteOffset, attribute.array.length ) ), ctor: attribute.array.constructor.name, warnings };

}

let cases = 0, failed = 0, differentValues = 0, nanCases = 0;

function compare( label, a, b ) {

	cases ++;
	const same = JSON.stringify( a ) === JSON.stringify( b );

	if ( ! same ) {

		failed ++;
		if ( failed <= 10 ) console.log( 'MISMATCH', label, JSON.stringify( a ).slice( 0, 200 ), JSON.stringify( b ).slice( 0, 200 ) );

	}

	if ( a.bits !== undefined && a.bits.length > 1 ) differentValues += new Set( a.bits ).size;
	if ( a.bits !== undefined && a.bits.some( v => ( v & 0x7f800000 ) === 0x7f800000 && ( v & 0x7fffff ) !== 0 ) ) nanCases ++;

}

const kinds = [ 'f32', 'f32n', 'f64', 'i16n', 'u16n', 'i8n', 'f16', 'view', 'itl' ];
const types = [ 'Line', 'LineLoop', 'LineSegments' ];
const counts = [ 0, 1, 2, 3, 4, 5, 6, 7, 64, 1001, 20000 ];

for ( const type of types ) {

	for ( const kind of kinds ) {

		for ( const count of counts ) {

			for ( const itemSize of [ 3, 2, 4 ] ) {

				if ( kind === 'f16' && count > 1001 ) continue;

				for ( const special of [ 'none', 'nan' ] ) {

					const f32 = makeData( count, itemSize, 1000 + count * 7 + itemSize, special );
					const a = distances( A, type, kind, f32, itemSize, false );
					const b = distances( B, type, kind, f32, itemSize, false );
					compare( `${type} ${kind} count ${count} itemSize ${itemSize} ${special}`, a, b );

				}

			}

		}

		// indexed geometries only warn
		const f32 = makeData( 6, 3, 99, 'none' );
		compare( `${type} ${kind} indexed`, distances( A, type, kind, f32, 3, true ), distances( B, type, kind, f32, 3, true ) );

	}

}

// arrays whose length is not a multiple of the item size give a fractional count: the result has to match too
for ( const type of types ) {

	for ( const kind of [ 'f32', 'f32n', 'f64', 'i16n', 'u16n', 'i8n', 'view' ] ) {

		for ( const count of [ 0, 1, 2, 3, 4, 5, 64, 1001 ] ) {

			for ( const extra of [ 1, 2 ] ) {

				const f32 = makeData( count + 1, 3, 77 + count, 'none' ).slice( 0, count * 3 + extra );
				compare( `${type} ${kind} fractional count ${count} + ${extra}/3`, distances( A, type, kind, f32, 3, false ), distances( B, type, kind, f32, 3, false ) );

			}

		}

	}

}

// the typed read path must also give the same result when a geometry is reused: the second call replaces the attribute
{

	const f32 = makeData( 500, 3, 5, 'none' );
	const seconds = [];
	for ( const T of [ A, B ] ) {

		const geometry = new T.BufferGeometry();
		geometry.setAttribute( 'position', new T.Float32BufferAttribute( f32.slice(), 3 ) );
		const line = new T.Line( geometry );
		line.computeLineDistances();
		const first = Array.from( geometry.getAttribute( 'lineDistance' ).array );
		geometry.getAttribute( 'position' ).setX( 3, 1000 );
		line.computeLineDistances();
		seconds.push( [ first, Array.from( geometry.getAttribute( 'lineDistance' ).array ) ] );

	}

	cases ++;
	if ( JSON.stringify( seconds[ 0 ] ) !== JSON.stringify( seconds[ 1 ] ) ) { failed ++; console.log( 'MISMATCH recompute' ); }

}

console.log( `cases ${cases}, failed ${failed}, cases with NaN distances ${nanCases}, distinct float32 values compared ${differentValues}` );
process.exit( failed === 0 ? 0 : 1 );
