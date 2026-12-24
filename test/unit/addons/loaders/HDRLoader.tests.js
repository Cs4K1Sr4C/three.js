import { DataUtils, FloatType, HalfFloatType } from 'three';
import { HDRLoader } from '../../../../examples/jsm/loaders/HDRLoader.js';

// An image of fewer than 16384 pixels is converted pixel by pixel, a larger one with tables of the values of the
// exponents. Both must give the same result, so the tests read each image at both sizes: as it is, and repeated
// until it has more than 16384 pixels.

// A file of the RGBE format: the header, then the body, which is the flat pixels (four bytes per pixel: red, green,
// blue and the exponent) or scanlines that are run length encoded.

function createFile( width, height, body ) {

	const header = `#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${ height } +X ${ width }\n`;
	const bytes = new Uint8Array( header.length + body.length );

	for ( let i = 0; i < header.length; i ++ ) bytes[ i ] = header.charCodeAt( i );

	bytes.set( body, header.length );

	return bytes.buffer;

}

// The pixels as run length encoded scanlines: each of the four channels of a scanline as runs of the same byte
// (a count of 129 to 255) and as literal runs (a count of 1 to 128).

function encodeScanlines( pixels, width, height ) {

	const body = [];

	for ( let y = 0; y < height; y ++ ) {

		body.push( 2, 2, width >> 8, width & 255 );

		for ( let c = 0; c < 4; c ++ ) {

			const channel = [];
			for ( let x = 0; x < width; x ++ ) channel.push( pixels[ ( y * width + x ) * 4 + c ] );

			let x = 0;

			while ( x < width ) {

				let run = 1;
				while ( x + run < width && run < 127 && channel[ x + run ] === channel[ x ] ) run ++;

				if ( run >= 3 ) {

					body.push( 128 + run, channel[ x ] );
					x += run;

				} else {

					let end = x + 1;

					while ( end < width && end - x < 128 && ! ( end + 2 < width && channel[ end ] === channel[ end + 1 ] && channel[ end ] === channel[ end + 2 ] ) ) end ++;

					body.push( end - x, ...channel.slice( x, end ) );
					x = end;

				}

			}

		}

	}

	return body;

}

// The rows of an image as often as it takes to have more than 16384 pixels

function enlarge( pixels, width ) {

	const times = Math.ceil( 16385 / ( pixels.length / 4 ) );
	const result = new Uint8Array( pixels.length * times );

	for ( let i = 0; i < times; i ++ ) result.set( pixels, i * pixels.length );

	return { pixels: result, height: result.length / 4 / width };

}

// What the loader has always made of the bytes of the pixels (the bytes after the last whole pixel are read as
// undefined, which gives NaN)

function toFloats( bytes ) {

	const result = new Float32Array( bytes.length );

	for ( let j = 0; j < bytes.length / 4; j ++ ) {

		const scale = Math.pow( 2.0, bytes[ j * 4 + 3 ] - 128.0 ) / 255.0;

		result[ j * 4 ] = bytes[ j * 4 ] * scale;
		result[ j * 4 + 1 ] = bytes[ j * 4 + 1 ] * scale;
		result[ j * 4 + 2 ] = bytes[ j * 4 + 2 ] * scale;
		result[ j * 4 + 3 ] = 1;

	}

	return result;

}

function toHalfs( bytes ) {

	const result = new Uint16Array( bytes.length );

	for ( let j = 0; j < bytes.length / 4; j ++ ) {

		const scale = Math.pow( 2.0, bytes[ j * 4 + 3 ] - 128.0 ) / 255.0;

		result[ j * 4 ] = DataUtils.toHalfFloat( Math.min( bytes[ j * 4 ] * scale, 65504 ) );
		result[ j * 4 + 1 ] = DataUtils.toHalfFloat( Math.min( bytes[ j * 4 + 1 ] * scale, 65504 ) );
		result[ j * 4 + 2 ] = DataUtils.toHalfFloat( Math.min( bytes[ j * 4 + 2 ] * scale, 65504 ) );
		result[ j * 4 + 3 ] = DataUtils.toHalfFloat( 1 );

	}

	return result;

}

function parse( buffer, type ) {

	const loader = new HDRLoader();
	loader.setDataType( type );

	return loader.parse( buffer );

}

// the index of the first value that is not the same (NaN is the same as NaN), or -1

function firstDifference( a, b ) {

	if ( a.length !== b.length ) return 0;

	for ( let i = 0; i < a.length; i ++ ) {

		if ( Object.is( a[ i ], b[ i ] ) === false ) return i;

	}

	return - 1;

}

// the file gives the pixels, as half floats and as floats

function checkPixels( assert, file, pixels, message ) {

	assert.strictEqual( firstDifference( parse( file, HalfFloatType ).data, toHalfs( pixels ) ), - 1, `${ message }: half floats` );
	assert.strictEqual( firstDifference( parse( file, FloatType ).data, toFloats( pixels ) ), - 1, `${ message }: floats` );

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'HDRLoader', () => {

			QUnit.test( 'Instancing', ( assert ) => {

				const loader = new HDRLoader();

				assert.ok( loader instanceof HDRLoader, 'Can instantiate an HDRLoader.' );

			} );

			QUnit.test( 'parses valid HDR with large header (> chunk size)', ( assert ) => {

				// Regression: fgets uses chunkSize=128. When a line (e.g. pcomb) exceeds
				// 128 bytes, chunking can skip the FORMAT line, causing "missing format
				// specifier". This minimal synthetic HDR reproduces the bug.
				const header = [
					'#?RADIANCE',
					'some large header line' + 'x'.repeat( 128 ),
					'FORMAT=32-bit_rle_rgbe',
					'-Y 0 +X 0',
					''
				].join( '\n' );
				const encoder = new TextEncoder();
				const headerBytes = encoder.encode( header );

				const buffer = new Uint8Array( headerBytes.length );
				buffer.set( headerBytes );

				const loader = new HDRLoader();
				const result = loader.parse( buffer.buffer );

				assert.ok( result, 'Parse succeeds' );
				assert.strictEqual( result.width, 0, 'Width' );
				assert.strictEqual( result.height, 0, 'Height' );
				assert.ok( result.data, 'Has texture data' );

			} );

			QUnit.test( 'parse() converts the mantissa and the exponent of a pixel', ( assert ) => {

				// (255, 255, 255, 128) is 1, with the exponent 129 it is 2, with 127 it is 0.5, with 255 it is
				// clamped to 65504, the largest half float, and a mantissa of 0 or an exponent of 0 is 0

				const pixels = new Uint8Array( [
					255, 255, 255, 128,
					255, 255, 255, 129,
					255, 255, 255, 127,
					255, 255, 255, 255,
					0, 0, 0, 200,
					255, 255, 255, 0,
					0, 255, 128, 128,
					1, 128, 255, 136
				] );

				const large = enlarge( pixels, 4 );

				for ( const [ name, width, height, bytes ] of [[ 'small', 4, 2, pixels ], [ 'large', 4, large.height, large.pixels ]] ) {

					const file = createFile( width, height, bytes );
					const half = parse( file, HalfFloatType );

					assert.strictEqual( half.type, HalfFloatType, `${ name }: half float type` );
					assert.strictEqual( half.width, width, `${ name }: width` );
					assert.strictEqual( half.height, height, `${ name }: height` );
					assert.ok( half.data instanceof Uint16Array, `${ name }: half float data` );

					assert.deepEqual( Array.from( half.data.slice( 0, 24 ) ), [
						15360, 15360, 15360, 15360,
						16384, 16384, 16384, 15360,
						14336, 14336, 14336, 15360,
						31743, 31743, 31743, 15360,
						0, 0, 0, 15360,
						0, 0, 0, 15360
					], `${ name }: half floats of the exact values` );

					const float = parse( file, FloatType );

					assert.strictEqual( float.type, FloatType, `${ name }: float type` );
					assert.ok( float.data instanceof Float32Array, `${ name }: float data` );
					assert.strictEqual( float.data[ 0 ], 1, `${ name }: red of 255 with the exponent 128` );
					assert.strictEqual( float.data[ 4 ], 2, `${ name }: red of 255 with the exponent 129` );
					assert.strictEqual( float.data[ 8 ], 0.5, `${ name }: red of 255 with the exponent 127` );
					assert.strictEqual( float.data[ 12 ], Math.fround( 255 * Math.pow( 2, 127 ) / 255 ), `${ name }: red of 255 with the exponent 255` );
					assert.strictEqual( float.data[ 3 ], 1, `${ name }: alpha` );

					checkPixels( assert, file, bytes, name );

				}

			} );

			QUnit.test( 'parse() converts every mantissa at every exponent', ( assert ) => {

				// 256 x 256 flat pixels: the exponent is the row, and each of the three channels takes all the 256 mantissas

				const pixels = new Uint8Array( 256 * 256 * 4 );

				for ( let y = 0; y < 256; y ++ ) {

					for ( let x = 0; x < 256; x ++ ) {

						const i = ( y * 256 + x ) * 4;

						pixels[ i ] = x;
						pixels[ i + 1 ] = ( x + 85 ) & 255;
						pixels[ i + 2 ] = ( x + 170 ) & 255;
						pixels[ i + 3 ] = y;

					}

				}

				checkPixels( assert, createFile( 256, 256, pixels ), pixels, 'all pixels' );

				// the same in 8 pixels wide pieces of 4 rows, which are small

				const piece = pixels.slice( 0, 8 * 4 * 4 );

				checkPixels( assert, createFile( 8, 4, piece ), piece, 'first piece' );

			} );

			QUnit.test( 'parse() reads run length encoded scanlines', ( assert ) => {

				// runs of the same value in some places, other values in others, and an exponent that changes now and then

				const width = 70, height = 9;
				const pixels = new Uint8Array( width * height * 4 );
				let seed = 7;
				const random = () => {

					seed = ( Math.imul( seed, 1664525 ) + 1013904223 ) >>> 0;
					return seed >>> 24;

				};

				for ( let y = 0; y < height; y ++ ) {

					for ( let x = 0; x < width; x ++ ) {

						const i = ( y * width + x ) * 4;
						const flat = x < 25 || ( x >= 40 && x < 52 );

						pixels[ i ] = flat ? 200 : random();
						pixels[ i + 1 ] = flat ? 100 : random();
						pixels[ i + 2 ] = flat ? 50 : random();
						pixels[ i + 3 ] = x < 45 ? 120 + y : 130 + ( x >> 4 );

					}

				}

				const large = enlarge( pixels, width );

				for ( const [ name, h, bytes ] of [[ 'small', height, pixels ], [ 'large', large.height, large.pixels ]] ) {

					const body = encodeScanlines( bytes, width, h );

					assert.ok( body.some( ( value ) => value > 128 ), `${ name }: the scanlines have runs of the same value` );

					checkPixels( assert, createFile( width, h, body ), bytes, `${ name }, run length encoded` );
					checkPixels( assert, createFile( width, h, bytes ), bytes, `${ name }, flat` );

				}

			} );

			QUnit.test( 'parse() reads flat pixels that look like a run length encoded scanline', ( assert ) => {

				// a width of 16 and the bytes 2, 2, and a high bit in the third byte: not run length encoded

				const pixels = new Uint8Array( 16 * 2 * 4 );

				for ( let i = 0; i < pixels.length; i ++ ) pixels[ i ] = ( i * 37 ) & 255;

				pixels[ 0 ] = 2;
				pixels[ 1 ] = 2;
				pixels[ 2 ] = 0x90;
				pixels[ 3 ] = 128;

				const large = enlarge( pixels, 16 );

				checkPixels( assert, createFile( 16, 2, pixels ), pixels, 'small' );
				checkPixels( assert, createFile( 16, large.height, large.pixels ), large.pixels, 'large' );

			} );

			QUnit.test( 'parse() keeps what the previous scanline had where a scanline ends early', ( assert ) => {

				// scanlines of eight pixels, the last one cut off in the middle of the green channel: the red channel
				// is complete, the green one has three bytes, and the rest is what the scanline before it had

				const width = 8;
				const red = [ 1, 2, 3, 4, 5, 6, 7, 8 ];
				const green = [ 11, 12, 13, 14, 15, 16, 17, 18 ];
				const blue = [ 21, 22, 23, 24, 25, 26, 27, 28 ];
				const exponent = [ 120, 121, 122, 123, 124, 125, 126, 127 ];
				const lastRed = [ 101, 102, 103, 104, 105, 106, 107, 108 ];
				const lastGreen = [ 111, 112, 113, 14, 15, 16, 17, 18 ];

				for ( const [ name, height ] of [[ 'small', 3 ], [ 'large', 2050 ]] ) {

					const body = [];
					const pixels = new Uint8Array( width * height * 4 );

					for ( let y = 0; y < height; y ++ ) {

						const last = y === height - 1;

						body.push( 2, 2, 0, width );
						body.push( 8, ...( last ? lastRed : red ) );
						body.push( 8, ...( last ? [ 111, 112, 113 ] : green ) );

						if ( ! last ) body.push( 8, ...blue, 8, ...exponent );

						for ( let x = 0; x < width; x ++ ) {

							const i = ( y * width + x ) * 4;

							pixels[ i ] = last ? lastRed[ x ] : red[ x ];
							pixels[ i + 1 ] = last ? lastGreen[ x ] : green[ x ];
							pixels[ i + 2 ] = blue[ x ];
							pixels[ i + 3 ] = exponent[ x ];

						}

					}

					checkPixels( assert, createFile( width, height, body ), pixels, name );

				}

			} );

			QUnit.test( 'parse() reads data that is not a whole number of pixels', ( assert ) => {

				// the bytes after the last whole pixel give NaN, and the data that stops early gives what it has

				const pixels = new Uint8Array( 16385 * 4 );

				for ( let i = 0; i < pixels.length; i ++ ) pixels[ i ] = ( i * 53 + 11 ) & 255;

				for ( const count of [ 12, 16385 ] ) {

					const length = count * 4;

					for ( const cut of [ 0, 1, 2, 3, - 1, - 2, - 3, - 4 ] ) {

						const part = pixels.slice( 0, length + cut );

						checkPixels( assert, createFile( 4, Math.ceil( part.length / 16 ), part ), part, `${ part.length } bytes` );

					}

				}

			} );

		} );

	} );

} );
