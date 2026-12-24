import { DataTexture, DataUtils, FloatType, HalfFloatType, RGBAFormat, RGFormat, RedFormat, UnsignedByteType } from 'three';
import { EXRExporter, NO_COMPRESSION, RLE_COMPRESSION, ZIPS_COMPRESSION, ZIP_COMPRESSION, PIZ_COMPRESSION } from '../../../../examples/jsm/exporters/EXRExporter.js';
import { EXRLoader } from '../../../../examples/jsm/loaders/EXRLoader.js';
import { zlibSync } from '../../../../examples/jsm/libs/fflate.module.js';
import { CONSOLE_LEVEL } from '../../utils/console-wrapper.js';

// The same numbers on every run.

function createRandom( seed ) {

	let state = seed >>> 0;

	return function () {

		state = ( Math.imul( state, 1664525 ) + 1013904223 ) >>> 0;

		return state / 4294967296;

	};

}

// Pixels of 4 channels, as 32 bit floats for the files with floats and as 16 bit words for the files with half floats.
// A kind of content is null where it does not apply, and the 'finite' ones can be converted to half floats.

const kinds = {

	// the values change a little from pixel to pixel
	gradient: ( random, width, height, half ) => {

		const floats = new Float32Array( width * height * 4 );

		for ( let i = 0; i < floats.length; i ++ ) {

			const x = ( i >> 2 ) % width;
			const y = Math.floor( i / 4 / width );

			floats[ i ] = ( i & 3 ) === 3 ? 1 : x / width * 4 + y / height;

		}

		return half ? toWords( floats ) : floats;

	},

	// random values, which makes codes of more than 14 bits
	noise: ( random, width, height, half ) => {

		const floats = new Float32Array( width * height * 4 );

		for ( let i = 0; i < floats.length; i ++ ) floats[ i ] = random() * 4;

		return half ? toWords( floats ) : floats;

	},

	// all exponents of the half floats
	wide: ( random, width, height, half ) => {

		const floats = new Float32Array( width * height * 4 );

		for ( let i = 0; i < floats.length; i ++ ) {

			floats[ i ] = ( random() < 0.5 ? 1 : - 1 ) * 2 ** ( Math.floor( random() * 28 ) - 14 ) * ( 1 + random() );

		}

		return half ? toWords( floats ) : floats;

	},

	// mostly zeros
	sparse: ( random, width, height, half ) => {

		const floats = new Float32Array( width * height * 4 );

		for ( let i = 0; i < floats.length; i ++ ) floats[ i ] = random() < 0.03 ? random() * 100 : 0;

		return half ? toWords( floats ) : floats;

	},

	// long runs of the same value
	steps: ( random, width, height, half ) => {

		const floats = new Float32Array( width * height * 4 );
		let value = 0;

		for ( let i = 0; i < floats.length; i ++ ) {

			if ( random() < 0.02 ) value = Math.floor( random() * 50 ) / 4;

			floats[ i ] = value;

		}

		return half ? toWords( floats ) : floats;

	},

	constant: ( random, width, height, half ) => {

		const floats = new Float32Array( width * height * 4 ).fill( 0.375 );

		return half ? toWords( floats ) : floats;

	},

	// nothing but zeros, which the bitmap of the compression PIZ leaves out
	black: ( random, width, height, half ) => {

		return half ? new Uint16Array( width * height * 4 ) : new Float32Array( width * height * 4 );

	},

	// neighbours that differ in the last bit of 32 bit floats, more than 16384 different values
	fine: ( random, width, height, half ) => {

		if ( half ) return null;

		const floats = new Float32Array( width * height * 4 );

		for ( let i = 0; i < floats.length; i ++ ) floats[ i ] = 1 + i * 2 ** - 23;

		return floats;

	},

	// every finite positive half float in turn, more than 16384 different values in 32 lines
	ramp: ( random, width, height, half ) => {

		if ( ! half ) return null;

		const words = new Uint16Array( width * height * 4 );

		for ( let i = 0; i < words.length; i ++ ) words[ i ] = Math.floor( i * 31744 / words.length );

		return words;

	},

	// every 16 bit word that is a number, the exporter writes the others as other numbers
	words: ( random, width, height, half ) => {

		if ( ! half ) return null;

		const words = new Uint16Array( width * height * 4 );

		for ( let i = 0; i < words.length; i ++ ) {

			do {

				words[ i ] = Math.floor( random() * 65536 );

			} while ( ( words[ i ] & 0x7C00 ) === 0x7C00 );

		}

		return words;

	},

	// every 32 bit pattern that is a number, the exporter writes the not a numbers as other not a numbers
	bits: ( random, width, height, half ) => {

		if ( half ) return null;

		const bits = new Uint32Array( width * height * 4 );

		for ( let i = 0; i < bits.length; i ++ ) {

			do {

				bits[ i ] = Math.floor( random() * 4294967296 );

			} while ( ( bits[ i ] & 0x7F800000 ) === 0x7F800000 );

		}

		return new Float32Array( bits.buffer );

	},

	// zeros of both signs, the biggest numbers, the smallest numbers, and for floats the infinities and not a numbers
	special: ( random, width, height, half ) => {

		if ( half ) {

			const specials = [ 0x0000, 0x8000, 0x3C00, 0xBC00, 0x7BFF, 0xFBFF, 0x0001, 0x8001, 0x03FF, 0x0400 ];
			const words = new Uint16Array( width * height * 4 );

			for ( let i = 0; i < words.length; i ++ ) words[ i ] = specials[ Math.floor( random() * specials.length ) ];

			return words;

		}

		const specials = [ 0, - 0, 1, - 1, 65504, - 65504, 6e-8, 1e-5, 0.5, 1e30, - 1e30, 1e-30, Infinity, - Infinity, NaN, 3.14159 ];
		const floats = new Float32Array( width * height * 4 );

		for ( let i = 0; i < floats.length; i ++ ) floats[ i ] = specials[ Math.floor( random() * specials.length ) ];

		return floats;

	}

};

// kinds that make no values that cannot be turned into half floats
const finiteKinds = [ 'gradient', 'noise', 'wide', 'sparse', 'steps', 'constant', 'black', 'fine' ];

function toWords( floats ) {

	const words = new Uint16Array( floats.length );

	for ( let i = 0; i < floats.length; i ++ ) words[ i ] = DataUtils.toHalfFloat( floats[ i ] );

	return words;

}

function toFloats( words ) {

	const floats = new Float32Array( words.length );

	for ( let i = 0; i < words.length; i ++ ) floats[ i ] = DataUtils.fromHalfFloat( words[ i ] );

	return floats;

}

async function createFile( pixels, width, height, compression ) {

	const half = pixels instanceof Uint16Array;
	const texture = new DataTexture( pixels, width, height, RGBAFormat, half ? HalfFloatType : FloatType );
	const exr = await new EXRExporter().parse( texture, { compression, type: half ? HalfFloatType : FloatType } );

	return exr.buffer.slice( exr.byteOffset, exr.byteOffset + exr.byteLength );

}

function decode( buffer, type, format = RGBAFormat ) {

	const loader = new EXRLoader().setDataType( type );

	loader.outputFormat = format;

	return loader.parse( buffer );

}

// the index of the first element that is not the same, with the bits of the floats, or - 1
function firstDifference( actual, expected ) {

	if ( actual.constructor !== expected.constructor || actual.length !== expected.length ) return - 2;

	const a = actual instanceof Float32Array ? new Uint32Array( actual.buffer, actual.byteOffset, actual.length ) : actual;
	const b = expected instanceof Float32Array ? new Uint32Array( expected.buffer, expected.byteOffset, expected.length ) : expected;

	for ( let i = 0; i < a.length; i ++ ) {

		if ( a[ i ] !== b[ i ] ) return i;

	}

	return - 1;

}

// Files that the exporter does not write, put together from chunks.

const encoder = new TextEncoder();

function concat( arrays ) {

	const out = new Uint8Array( arrays.reduce( ( n, array ) => n + array.length, 0 ) );
	let at = 0;

	for ( const array of arrays ) {

		out.set( array, at );
		at += array.length;

	}

	return out;

}

function int32( value ) {

	const out = new Uint8Array( 4 );

	new DataView( out.buffer ).setInt32( 0, value, true );

	return out;

}

function float32( value ) {

	const out = new Uint8Array( 4 );

	new DataView( out.buffer ).setFloat32( 0, value, true );

	return out;

}

function attribute( name, type, value ) {

	return concat( [ encoder.encode( name + '\0' + type + '\0' ), int32( value.length ), value ] );

}

// the attributes of a file with the channels A, B, G and R
function createHeader( width, height, half, compression, more = [] ) {

	const channels = [];

	for ( const name of [ 'A', 'B', 'G', 'R' ] ) {

		// name, type, linear and 3 bytes that are not used, sampling in x and y
		channels.push( encoder.encode( name + '\0' ), int32( half ? 1 : 2 ), new Uint8Array( 4 ), int32( 1 ), int32( 1 ) );

	}

	channels.push( new Uint8Array( 1 ) );

	const window = concat( [ int32( 0 ), int32( 0 ), int32( width - 1 ), int32( height - 1 ) ] );

	return concat( [
		attribute( 'channels', 'chlist', concat( channels ) ),
		attribute( 'compression', 'compression', Uint8Array.of( compression ) ),
		attribute( 'dataWindow', 'box2i', window ),
		attribute( 'displayWindow', 'box2i', window ),
		attribute( 'lineOrder', 'lineOrder', Uint8Array.of( 0 ) ),
		attribute( 'pixelAspectRatio', 'float', float32( 1 ) ),
		attribute( 'screenWindowCenter', 'v2f', concat( [ float32( 0 ), float32( 0 ) ] ) ),
		attribute( 'screenWindowWidth', 'float', float32( 1 ) ),
		...more
	] );

}

// the bytes of a block of the image, the lines one after the other and in each line the channels A, B, G and R,
// where the lines of the file go from the top and those of the pixels from the bottom
function createBlock( pixels, width, height, x, y, columns, lines ) {

	const half = pixels instanceof Uint16Array;
	const out = new Uint8Array( lines * 4 * columns * ( half ? 2 : 4 ) );
	const view = new DataView( out.buffer );
	let at = 0;

	for ( let line = 0; line < lines; line ++ ) {

		for ( const channel of [ 3, 2, 1, 0 ] ) {

			for ( let column = 0; column < columns; column ++ ) {

				const value = pixels[ ( ( height - 1 - ( y + line ) ) * width + x + column ) * 4 + channel ];

				if ( half ) view.setUint16( at, value, true ); else view.setFloat32( at, value, true );

				at += half ? 2 : 4;

			}

		}

	}

	return out;

}

// what the files of the compression ZIP hold: the bytes of the even places and then those of the odd places,
// as the differences to the byte before, deflated
function deflateBlock( raw ) {

	const half = ( raw.length + 1 ) >> 1;
	const reordered = new Uint8Array( raw.length );
	const delta = new Uint8Array( raw.length );

	for ( let i = 0; i < raw.length; i ++ ) reordered[ ( i & 1 ) ? half + ( i >> 1 ) : i >> 1 ] = raw[ i ];
	for ( let t = reordered.length - 1; t > 0; t -- ) delta[ t ] = ( reordered[ t ] - reordered[ t - 1 ] + 128 ) & 255;
	if ( raw.length > 0 ) delta[ 0 ] = reordered[ 0 ];

	return zlibSync( delta );

}

// the file from the header, the chunks and the flags of the version: 2 for tiles, 16 for parts
function assemble( header, chunks, flags = 0, offsets = false ) {

	const preamble = Uint8Array.of( 0x76, 0x2f, 0x31, 0x01, 2, flags, 0, 0 );
	const terminator = new Uint8Array( flags & 16 ? 2 : 1 );
	const table = new Uint8Array( chunks.length * 8 );
	const view = new DataView( table.buffer );

	if ( offsets ) {

		let at = preamble.length + header.length + terminator.length + table.length;

		for ( let i = 0; i < chunks.length; i ++ ) {

			view.setUint32( i * 8, at, true );
			at += chunks[ i ].length;

		}

	}

	const file = concat( [ preamble, header, terminator, table, ...chunks ] );

	return file.buffer;

}

// the chunk of the lines of a file that is not in parts or in tiles
function lineChunk( y, data ) {

	return concat( [ int32( y ), int32( data.length ), data ] );

}

// the chunk of a tile
function tileChunk( tileX, tileY, data ) {

	return concat( [ int32( tileX ), int32( tileY ), int32( 0 ), int32( 0 ), int32( data.length ), data ] );

}

// FNV-1a over the size and the bits of the pixels, where all not a numbers count as the same one
function hashPixels( texture ) {

	const data = texture.data;
	const bits = data instanceof Float32Array ? new Uint32Array( data.buffer, data.byteOffset, data.length ) : data;
	let hash = 0x811c9dc5;

	const mix = ( value ) => {

		hash = Math.imul( hash ^ ( value >>> 0 ), 0x01000193 ) >>> 0;

	};

	mix( texture.width );
	mix( texture.height );

	for ( let i = 0; i < bits.length; i ++ ) mix( data !== bits && data[ i ] !== data[ i ] ? 0x7FC00000 : bits[ i ] );

	return hash;

}

function fromBase64( text ) {

	const binary = atob( text );
	const bytes = new Uint8Array( binary.length );

	for ( let i = 0; i < binary.length; i ++ ) bytes[ i ] = binary.charCodeAt( i );

	return bytes.buffer;

}

function skipString( view, at ) {

	while ( view.getUint8( at ) !== 0 ) at ++;

	return at + 1;

}

// where the data of a block of a file is ( after the line and the size of the block ), from the table of the offsets of the blocks
function findBlock( buffer, index = 0 ) {

	const view = new DataView( buffer );
	let at = 8;

	// the attributes, which end with an empty name
	while ( view.getUint8( at ) !== 0 ) {

		at = skipString( view, skipString( view, at ) );
		at += 4 + view.getInt32( at, true );

	}

	return view.getUint32( at + 1 + index * 8, true ) + 8;

}

// where the number of bits of the Huffman codes is, in the first block of a file of the compression PIZ
function findNumberOfBits( buffer ) {

	const view = new DataView( buffer );
	const block = findBlock( buffer );
	const minimum = view.getUint16( block, true );
	const maximum = view.getUint16( block + 2, true );

	// after the bitmap and its size: the first and the last symbol, the size of the table of the codes, and then the number of bits
	return block + 4 + ( minimum <= maximum ? maximum - minimum + 1 : 0 ) + 4 + 12;

}

// A file of the compression PIZ with 4x4 pixels of 0.375 as half floats, and a few bytes of it that were changed ( the place
// and the new value ). Each set of changes was found by changing bytes at random, and the loader that had the Huffman decoder
// of before this one came to the result that is written here: an error with this message, or pixels with this hash.
// Those that are marked as endless made that decoder loop for ever, which this one ends with an error.

const pizFile = 'di8xAQIAAABjb21wcmVzc2lvbgBjb21wcmVzc2lvbgABAAAABHNjcmVlbldpbmRvd0NlbnRlcgB2MmYACAAAAAAAAAAAAAAAc2NyZWVuV2luZG93V2lkdGgAZmxvYXQABAAAAAAAgD9waXhlbEFzcGVjdFJhdGlvAGZsb2F0AAQAAAAAAIA/bGluZU9yZGVyAGxpbmVPcmRlcgABAAAAAGRhdGFXaW5kb3cAYm94MmkAEAAAAAAAAAAAAAAAAwAAAAMAAABkaXNwbGF5V2luZG93AGJveDJpABAAAAAAAAAAAAAAAAMAAAADAAAAY2hhbm5lbHMAY2hsaXN0AEkAAABBAAEAAAAAAAAAAQAAAAEAAABCAAEAAAAAAAAAAQAAAAEAAABHAAEAAAAAAAAAAQAAAAEAAABSAAEAAAAAAAAAAQAAAAEAAAAAAFMBAAAAAAAAAAAAACcAAADABsAGAR4AAAAAAAAAAgAAAAMAAAA0AAAAAAAAAAQggChxQ4ocUOA=';

const damaged = [
	{ name: 'a code that does not fit into its length', patch: [[ 347, 193 ]], error: 'Invalid table entry' },
	{ name: 'a long code under a prefix that a code has', patch: [[ 356, 1 ], [ 376, 6 ]], error: 'Invalid table entry' },
	{ name: 'short codes that overlap', patch: [[ 356, 1 ], [ 378, 127 ]], error: 'Invalid table entry' },
	{ name: 'a value that does not fit', patch: [[ 355, 247 ], [ 370, 102 ]], hash: 2060517749 },
	{ name: 'a run at the start', patch: [[ 351, 17 ], [ 354, 138 ], [ 379, 93 ]], hash: 3342828917 },
	{ name: 'bits that no code starts with', patch: [[ 360, 0 ], [ 379, 0 ], [ 382, 142 ]], error: 'hufDecode issues' },
	{ name: 'last bits that no code starts with', patch: [[ 360, 0 ], [ 384, 79 ], [ 385, 255 ]], error: 'hufDecode issues' },
	{ name: 'a run at the start ( 2 )', patch: [[ 355, 255 ], [ 372, 255 ], [ 379, 77 ]], error: 'hufDecode issues', endless: true },
	{ name: 'a run that does not fit', patch: [[ 364, 2 ], [ 380, 121 ], [ 382, 154 ]], hash: 2726498677 },
	{ name: 'a value that does not fit ( 2 )', patch: [[ 368, 48 ], [ 378, 160 ]], error: 'hufDecode issues', endless: true },
	{ name: 'bits that end at a byte', patch: [[ 360, 3 ], [ 368, 48 ]], hash: 2159435125 },
	{ name: 'a code that uses the last bits of the data', patch: [[ 347, 255 ], [ 363, 160 ], [ 378, 127 ], [ 385, 0 ]], hash: 2830938485 },
	{ name: 'a value that does not fit ( 3 )', patch: [[ 351, 2 ], [ 354, 1 ], [ 369, 110 ]], hash: 369939893 },
	{ name: 'no bytes for the codes', patch: [[ 352, 20 ], [ 368, 0 ]], error: 'Something wrong with hufUncompress' },
	{ name: 'a first symbol past the last that a table can have', patch: [[ 356, 1 ], [ 358, 1 ]], error: 'Something wrong with HUF_ENCSIZE' },
	{ name: 'a last symbol past the last that a table can have', patch: [[ 360, 1 ], [ 362, 1 ]], error: 'Something wrong with HUF_ENCSIZE' },
	{ name: 'one bit more than the block has', patch: [[ 368, 57 ]], error: 'Something wrong with hufUncompress' },
	{ name: 'as many bits as the block has', patch: [[ 368, 56 ]], error: 'hufDecode issues', endless: true },
	{ name: 'a size of the block that has no room for the codes', patch: [[ 352, 19 ], [ 376, 255 ]], error: 'Something wrong with hufUncompress' },
	{ name: 'a byte of the bits that makes a value not fit', patch: [[ 384, 232 ]], error: 'hufDecode issues', endless: true },
	{ name: 'a range of codes that is too big', patch: [[ 362, 166 ], [ 367, 32 ], [ 380, 112 ]], error: 'Something wrong with HUF_ENCSIZE' },
	{ name: 'a bitmap that is too big', patch: [[ 350, 38 ], [ 372, 64 ]], error: 'Something is wrong with PIZ_COMPRESSION BITMAP_SIZE' },
	{ name: 'a long run of zeros that goes on after the table', patch: [[ 371, 255 ], [ 376, 255 ]], error: 'Something wrong with hufUnpackEncTable' },
	{ name: 'more bits than the block has', patch: [[ 349, 196 ]], error: 'Something wrong with hufUncompress' },
	{ name: 'a short run of zeros that goes on after the table', patch: [[ 376, 5 ], [ 377, 255 ]], error: 'Something wrong with hufUnpackEncTable' }
];

const compressions = { NO_COMPRESSION, RLE_COMPRESSION, ZIPS_COMPRESSION, ZIP_COMPRESSION, PIZ_COMPRESSION };

// partial blocks of 16 lines (ZIP) and of 32 lines (PIZ), and widths and heights that are not powers of 2
const sizes = [[ 1, 1 ], [ 1, 37 ], [ 37, 1 ], [ 2, 3 ], [ 7, 5 ], [ 16, 16 ], [ 31, 33 ], [ 33, 70 ], [ 65, 17 ]];

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'EXRLoader', () => {

			QUnit.test( 'Instancing', ( assert ) => {

				assert.ok( new EXRLoader() instanceof EXRLoader, 'Can instantiate an EXRLoader.' );

			} );

			for ( const name in compressions ) {

				QUnit.test( `decodes ${ name } files of every size and content to both data types`, async ( assert ) => {

					for ( const [ width, height ] of sizes ) {

						for ( const kind in kinds ) {

							for ( const half of [ true, false ] ) {

								const random = createRandom( width * 1000 + height );
								const pixels = kinds[ kind ]( random, width, height, half );

								if ( pixels === null ) continue;

								const buffer = await createFile( pixels, width, height, compressions[ name ] );
								const label = `${ width }x${ height } ${ kind } ${ half ? 'half' : 'float' }`;

								// the data type of the file
								const same = decode( buffer, half ? HalfFloatType : FloatType );

								assert.strictEqual( same.width, width, label + ' width' );
								assert.strictEqual( same.height, height, label + ' height' );
								assert.strictEqual( firstDifference( same.data, pixels ), - 1, label + ' as is' );

								// and the other one
								if ( half ) {

									const other = decode( buffer, FloatType );

									assert.strictEqual( firstDifference( other.data, toFloats( pixels ) ), - 1, label + ' to float' );

								} else if ( finiteKinds.includes( kind ) ) {

									const other = decode( buffer, HalfFloatType );

									assert.strictEqual( firstDifference( other.data, toWords( pixels ) ), - 1, label + ' to half' );

								}

							}

						}

					}

				} );

			}

			QUnit.test( 'decodes PIZ files with more than 16384 different values in a block', async ( assert ) => {

				// the wavelet transform has a variant for 16 bit values, that goes over columns and lines of odd numbers too
				// ( more than one block of this size has the codes of more than 14 bits again, with other values )
				for ( const [ width, height ] of [[ 256, 32 ], [ 201, 31 ], [ 130, 65 ], [ 256, 96 ]] ) {

					for ( const [ kind, half ] of [[ 'ramp', true ], [ 'fine', false ]] ) {

						const pixels = kinds[ kind ]( createRandom( width * 1000 + height ), width, height, half );
						const buffer = await createFile( pixels, width, height, PIZ_COMPRESSION );
						const label = `${ width }x${ height } ${ kind } ${ half ? 'half' : 'float' }`;

						assert.ok( buffer.byteLength < pixels.byteLength, label + ' is compressed' );
						assert.strictEqual( firstDifference( decode( buffer, half ? HalfFloatType : FloatType ).data, pixels ), - 1, label + ' as is' );

						if ( half ) assert.strictEqual( firstDifference( decode( buffer, FloatType ).data, toFloats( pixels ) ), - 1, label + ' to float' );

					}

				}

			} );

			QUnit.test( 'decodes PIZ files with 16383 and 16384 different values in a block', async ( assert ) => {

				// the wavelet transform has a variant for the highest value being under 16384 and one for the others
				for ( const count of [ 16383, 16384 ] ) {

					const words = new Uint16Array( 128 * 32 * 4 );

					for ( let i = 0; i < words.length; i ++ ) words[ i ] = i % count + 1;

					const buffer = await createFile( words, 128, 32, PIZ_COMPRESSION );
					const view = new DataView( buffer );
					const block = findBlock( buffer );

					assert.ok( view.getUint32( block - 4, true ) < words.byteLength, count + ' values are compressed' );
					assert.strictEqual( firstDifference( decode( buffer, HalfFloatType ).data, words ), - 1, count + ' values' );

				}

			} );

			QUnit.test( 'throws where the data of a block of PIZ ends inside a code of more than 14 bits', async ( assert ) => {

				const buffer = await createFile( kinds.fine( createRandom( 0 ), 256, 32, false ), 256, 32, PIZ_COMPRESSION );
				const at = findNumberOfBits( buffer );
				const bits = new DataView( buffer ).getUint32( at, true );

				assert.ok( bits > 71590 && bits <= buffer.byteLength * 8, 'the place of the number of bits' );

				// the numbers of bits that end the data of this file in the middle of one of its codes ( found by trying them all )
				for ( const end of [ 264, 1262, 36052, 71590 ] ) {

					const bytes = new Uint8Array( buffer.slice( 0 ) );

					new DataView( bytes.buffer ).setUint32( at, end, true );

					assert.throws( () => decode( bytes.buffer, FloatType ), /hufDecode issues/, end + ' bits' );

				}

			} );

			QUnit.test( 'decodes a block of PIZ with the bit of the value 0 set in its bitmap', async ( assert ) => {

				// the values 1 to 7 are in the first byte of the bitmap, where the value 0 is not
				const pixels = new Uint16Array( 16 * 16 * 4 );

				for ( let i = 0; i < pixels.length; i ++ ) pixels[ i ] = i % 8;

				const buffer = await createFile( pixels, 16, 16, PIZ_COMPRESSION );
				const block = findBlock( buffer );
				const bytes = new Uint8Array( buffer.slice( 0 ) );

				assert.strictEqual( new DataView( buffer ).getUint16( block, true ), 0, 'the bitmap starts at the first byte' );
				assert.strictEqual( bytes[ block + 4 ], 0xFE, 'the values 1 to 7' );

				bytes[ block + 4 ] |= 1;

				assert.strictEqual( firstDifference( decode( bytes.buffer, HalfFloatType ).data, pixels ), - 1, 'the value 0 is only once in the values' );

			} );

			QUnit.test( 'decodes the values that the bitmap of a block of PIZ does not have as 0', async ( assert ) => {

				// two blocks, of 32 and of 8 lines, where the second one ( the lowest lines of the pixels ) has only one value
				const width = 32, height = 40;
				const pixels = kinds.gradient( createRandom( 3 ), width, height, true );

				pixels.fill( DataUtils.toHalfFloat( 0.375 ), 0, width * 8 * 4 );

				const buffer = await createFile( pixels, width, height, PIZ_COMPRESSION );
				const view = new DataView( buffer );
				const block = findBlock( buffer, 1 );
				const bytes = new Uint8Array( buffer.slice( 0 ) );

				assert.ok( view.getUint32( findBlock( buffer ) - 4, true ) < width * 32 * 4 * 2, 'the first block is compressed' );
				assert.ok( view.getUint32( block - 4, true ) < width * 8 * 4 * 2, 'the second block is compressed' );

				// without the bits of its bitmap, the value of the second block is not in the values, and the first block has others
				bytes.fill( 0, block + 4, block + 4 + view.getUint16( block + 2, true ) - view.getUint16( block, true ) + 1 );

				const expected = pixels.slice( 0 ).fill( 0, 0, width * 8 * 4 );

				assert.strictEqual( firstDifference( decode( bytes.buffer, HalfFloatType ).data, expected ), - 1, 'the 8 lines are 0, the others are the same' );

			} );

			QUnit.test( 'decodes damaged blocks of PIZ like it always did', ( assert ) => {

				const file = new Uint8Array( fromBase64( pizFile ) );

				assert.strictEqual( firstDifference( decode( file.buffer, HalfFloatType ).data, kinds.constant( createRandom( 0 ), 4, 4, true ) ), - 1, 'the file that is damaged' );

				for ( const { name, patch, error, hash, endless } of damaged ) {

					if ( endless ) continue;

					const bytes = file.slice( 0 );

					for ( const [ at, value ] of patch ) bytes[ at ] = value;

					if ( error !== undefined ) {

						assert.throws( () => decode( bytes.buffer, HalfFloatType ), new RegExp( error ), name );

					} else {

						assert.strictEqual( hashPixels( decode( bytes.buffer, HalfFloatType ) ), hash, name );

					}

				}

			} );

			QUnit.test( 'ends with an error where damaged blocks of PIZ made it loop for ever', ( assert ) => {

				const file = new Uint8Array( fromBase64( pizFile ) );

				for ( const { name, patch, error, endless } of damaged ) {

					if ( ! endless ) continue;

					const bytes = file.slice( 0 );

					for ( const [ at, value ] of patch ) bytes[ at ] = value;

					assert.throws( () => decode( bytes.buffer, HalfFloatType ), new RegExp( error ), name );

				}

			} );

			QUnit.test( 'throws a type error for a data type that is not supported', async ( assert ) => {

				for ( const [ width, height ] of [[ 4, 4 ], [ 1, 3 ]] ) {

					const pixels = kinds.gradient( createRandom( 1 ), width, height, true );
					const buffer = await createFile( pixels, width, height, ZIP_COMPRESSION );

					console.level = CONSOLE_LEVEL.OFF;
					assert.throws( () => decode( buffer, UnsignedByteType ), TypeError, `${ width }x${ height } is a type error` );
					console.level = CONSOLE_LEVEL.DEFAULT;

				}

			} );

			QUnit.test( 'decodes the red and green channels', async ( assert ) => {

				for ( const compression of [ NO_COMPRESSION, ZIP_COMPRESSION, PIZ_COMPRESSION ] ) {

					for ( const [ width, height ] of [[ 5, 3 ], [ 33, 40 ]] ) {

						for ( const half of [ true, false ] ) {

							const pixels = kinds.noise( createRandom( 7 ), width, height, half );
							const buffer = await createFile( pixels, width, height, compression );

							const red = decode( buffer, half ? HalfFloatType : FloatType, RedFormat );
							const redExpected = new pixels.constructor( width * height );
							const green = decode( buffer, half ? HalfFloatType : FloatType, RGFormat );
							const greenExpected = new pixels.constructor( width * height * 2 );

							for ( let i = 0; i < width * height; i ++ ) {

								redExpected[ i ] = pixels[ i * 4 ];
								greenExpected[ i * 2 ] = pixels[ i * 4 ];
								greenExpected[ i * 2 + 1 ] = pixels[ i * 4 + 1 ];

							}

							const label = `${ compression } ${ width }x${ height } ${ half ? 'half' : 'float' }`;

							assert.strictEqual( firstDifference( red.data, redExpected ), - 1, label + ' red' );
							assert.strictEqual( firstDifference( green.data, greenExpected ), - 1, label + ' red and green' );

						}

					}

				}

			} );

			QUnit.test( 'decodes the tiles of a file', ( assert ) => {

				// tiles that do not fill the image on the right and on the bottom
				for ( const [ width, height, tileWidth, tileHeight ] of [[ 20, 19, 8, 8 ], [ 5, 3, 2, 2 ], [ 33, 4, 16, 5 ]] ) {

					for ( const half of [ true, false ] ) {

						for ( const compression of [ NO_COMPRESSION, ZIP_COMPRESSION ] ) {

							const pixels = kinds.steps( createRandom( width ), width, height, half );
							const tiles = [];
							const tileDescription = concat( [ int32( tileWidth ), int32( tileHeight ), Uint8Array.of( 0 ) ] );

							for ( let tileY = 0; tileY * tileHeight < height; tileY ++ ) {

								for ( let tileX = 0; tileX * tileWidth < width; tileX ++ ) {

									const x = tileX * tileWidth, y = tileY * tileHeight;
									const raw = createBlock( pixels, width, height, x, y, Math.min( tileWidth, width - x ), Math.min( tileHeight, height - y ) );
									const data = compression === ZIP_COMPRESSION ? deflateBlock( raw ) : raw;

									tiles.push( tileChunk( tileX, tileY, data.length < raw.length ? data : raw ) );

								}

							}

							const header = createHeader( width, height, half, compression, [ attribute( 'tiles', 'tiledesc', tileDescription ) ] );
							const result = decode( assemble( header, tiles, 2 ), half ? HalfFloatType : FloatType );
							const label = `${ width }x${ height } tiles of ${ tileWidth }x${ tileHeight } ${ half ? 'half' : 'float' } ${ compression }`;

							assert.strictEqual( firstDifference( result.data, pixels ), - 1, label );

						}

					}

				}

			} );

			QUnit.test( 'decodes a file in parts', ( assert ) => {

				for ( const half of [ true, false ] ) {

					const width = 7, height = 5;
					const pixels = kinds.gradient( createRandom( 3 ), width, height, half );
					const lines = [];

					for ( let y = 0; y < height; y ++ ) lines.push( [ y, createBlock( pixels, width, height, 0, y, width, 1 ) ] );

					const chunks = lines.map( ( [ y, data ] ) => concat( [ int32( 0 ), lineChunk( y, data ) ] ) );
					const header = createHeader( width, height, half, NO_COMPRESSION, [
						attribute( 'name', 'string', encoder.encode( 'part' ) ),
						attribute( 'type', 'string', encoder.encode( 'scanlineimage' ) ),
						attribute( 'chunkCount', 'int', int32( chunks.length ) )
					] );
					const result = decode( assemble( header, chunks, 16, true ), half ? HalfFloatType : FloatType );

					assert.strictEqual( firstDifference( result.data, pixels ), - 1, half ? 'half' : 'float' );

				}

			} );

			QUnit.test( 'decodes a block of ZIP that has a byte more than the pixels', ( assert ) => {

				// the bytes are put back in order for a number of bytes that is not even too
				for ( const half of [ true, false ] ) {

					const width = 16, height = 2;
					const pixels = kinds.constant( createRandom( 1 ), width, height, half );
					const chunks = [];

					for ( let y = 0; y < height; y ++ ) {

						const raw = concat( [ createBlock( pixels, width, height, 0, y, width, 1 ), Uint8Array.of( 7 ) ] );
						const data = deflateBlock( raw );

						assert.ok( data.length < raw.length - 1, 'is compressed' );

						chunks.push( lineChunk( y, data ) );

					}

					const result = decode( assemble( createHeader( width, height, half, ZIPS_COMPRESSION ), chunks ), half ? HalfFloatType : FloatType );

					assert.strictEqual( firstDifference( result.data, pixels ), - 1, half ? 'half' : 'float' );

				}

			} );

		} );

	} );

} );
