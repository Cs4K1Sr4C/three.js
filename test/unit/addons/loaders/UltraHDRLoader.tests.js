import { DataUtils, FloatType, HalfFloatType, RGBAFormat } from 'three';
import { UltraHDRLoader } from '../../../../examples/jsm/loaders/UltraHDRLoader.js';

// A pseudo random number generator with a fixed seed: 0 <= value < 1
function createRandom( seed ) {

	let state = seed;

	return function () {

		state = ( Math.imul( state, 1664525 ) + 1013904223 ) >>> 0;

		return state / 4294967296;

	};

}

// A JPEG file of noise on a ramp that goes through the whole range of the 8 bit values
async function encodeJPEG( width, height, seed, vertical ) {

	const random = createRandom( seed );

	const canvas = document.createElement( 'canvas' );
	canvas.width = width;
	canvas.height = height;

	const imageData = canvas.getContext( '2d' ).createImageData( width, height );
	const data = imageData.data;

	for ( let y = 0; y < height; y ++ ) {

		for ( let x = 0; x < width; x ++ ) {

			const i = ( y * width + x ) * 4;
			const ramp = vertical ? y / ( height - 1 ) : x / ( width - 1 );

			for ( let c = 0; c < 3; c ++ ) {

				data[ i + c ] = 255 * ( ( ramp + c / 3 ) % 1 ) + 80 * ( random() - 0.5 );

			}

			data[ i + 3 ] = 255;

		}

	}

	canvas.getContext( '2d' ).putImageData( imageData, 0, 0 );

	const blob = await new Promise( ( resolve ) => canvas.toBlob( resolve, 'image/jpeg', 0.95 ) );

	return new Uint8Array( await blob.arrayBuffer() );

}

// The 8 bit values of a JPEG file, decoded the way the loader decodes it
async function decodeJPEG( jpeg, width, height ) {

	const image = await createImageBitmap( new Blob( [ jpeg ], { type: 'image/jpeg' } ) );

	const canvas = document.createElement( 'canvas' );
	canvas.width = width;
	canvas.height = height;

	const context = canvas.getContext( '2d', { willReadFrequently: true, colorSpace: 'srgb' } );
	context.drawImage( image, 0, 0 );

	return context.getImageData( 0, 0, width, height, { colorSpace: 'srgb' } ).data;

}

function createSegment( marker, payload ) {

	const segment = new Uint8Array( 4 + payload.length );

	segment[ 0 ] = 0xff;
	segment[ 1 ] = marker;
	segment[ 2 ] = ( payload.length + 2 ) >> 8;
	segment[ 3 ] = ( payload.length + 2 ) & 0xff;
	segment.set( payload, 4 );

	return segment;

}

// The bytes of an Ultra HDR file: the SDR image with the XMP and the MPF segments, followed by the gainmap image
function createUltraHDR( sdr, gainmap, metadata ) {

	const xmp = new TextEncoder().encode(
		'http://ns.adobe.com/xap/1.0/\0' +
		'<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
		'<rdf:Description xmlns:hdrgm="http://ns.adobe.com/hdr-gain-map/1.0/" hdrgm:Version="1.0"' +
		` hdrgm:GainMapMin="${ metadata.gainMapMin }" hdrgm:GainMapMax="${ metadata.gainMapMax }" hdrgm:Gamma="${ metadata.gamma }"` +
		` hdrgm:OffsetSDR="${ metadata.offsetSDR / 64 }" hdrgm:OffsetHDR="${ metadata.offsetHDR / 64 }"` +
		` hdrgm:HDRCapacityMin="${ metadata.hdrCapacityMin }" hdrgm:HDRCapacityMax="${ metadata.hdrCapacityMax }"` +
		' hdrgm:BaseRenditionIsHDR="False"/></rdf:RDF></x:xmpmeta>'
	);

	const xmpSegment = createSegment( 0xe1, xmp );
	const sdrImage = sdr.subarray( 2 ); // without the start of image marker
	const mpfSegmentLength = 4 + 86;

	const sdrSize = 2 + xmpSegment.length + mpfSegmentLength + sdrImage.length;
	const mpfOffset = 2 + xmpSegment.length + 8; // the offsets of the images start at the byte order mark

	// The MPF segment: the header, the index IFD with 3 tags and the entries of the 2 images, in little endian
	const mpf = new Uint8Array( 86 );
	const view = new DataView( mpf.buffer );

	mpf.set( [ 0x4d, 0x50, 0x46, 0x00, 0x49, 0x49, 0x2a, 0x00 ] ); // 'MPF\0', 'II*\0'
	view.setUint32( 8, 8, true ); // offset of the index IFD
	view.setUint16( 12, 3, true ); // number of tags

	view.setUint16( 14, 0xb000, true ); // MPFVersion
	view.setUint16( 16, 7, true );
	view.setUint32( 18, 4, true );
	mpf.set( [ 0x30, 0x31, 0x30, 0x30 ], 22 ); // '0100'

	view.setUint16( 26, 0xb001, true ); // NumberOfImages
	view.setUint16( 28, 4, true );
	view.setUint32( 30, 1, true );
	view.setUint32( 34, 2, true );

	view.setUint16( 38, 0xb002, true ); // MPEntry
	view.setUint16( 40, 7, true );
	view.setUint32( 42, 32, true );
	view.setUint32( 46, 50, true ); // offset of the entries

	view.setUint32( 50, 0, true ); // no next IFD

	view.setUint32( 54, 0x20030000, true ); // the SDR image: its size and offset, 0 for the first image
	view.setUint32( 58, sdrSize, true );
	view.setUint32( 62, 0, true );

	view.setUint32( 70, 0, true ); // the gainmap image
	view.setUint32( 74, gainmap.length, true );
	view.setUint32( 78, sdrSize - mpfOffset, true );

	const file = new Uint8Array( sdrSize + gainmap.length );
	let offset = 0;

	for ( const part of [[ 0xff, 0xd8 ], xmpSegment, createSegment( 0xe2, mpf ), sdrImage, gainmap ] ) {

		file.set( part, offset );
		offset += part.length;

	}

	return file;

}

// The HDR value of a channel from the value of the SDR image and the one of the gainmap, calculated one at a time
function createRecover( loader, metadata ) {

	const maxDisplayBoost = 1.8 ** ( metadata.hdrCapacityMax * 0.5 );
	const weightFactor = Math.min( Math.max(
		( Math.log2( maxDisplayBoost ) - metadata.hdrCapacityMin ) / ( metadata.hdrCapacityMax - metadata.hdrCapacityMin ), 0 ), 1 );

	return function ( sdrValue, gainmapByte ) {

		const gainmapValue = gainmapByte * 0.00392156862745098; // 1/255
		const logRecovery = metadata.gamma === 1 ? gainmapValue : Math.pow( gainmapValue, 1 / metadata.gamma );
		const logBoost = metadata.gainMapMin + ( metadata.gainMapMax - metadata.gainMapMin ) * logRecovery;

		const hdrValue = ( sdrValue + metadata.offsetSDR ) * ( logBoost * weightFactor === 0 ? 1 : Math.pow( 2, logBoost * weightFactor ) ) - metadata.offsetHDR;

		return Math.min( Math.max( loader._srgbToLinear( hdrValue ), 0 ), 65504 );

	};

}

// The index of the first value that is not equal in two arrays, - 1 for equal arrays
function firstDifference( a, b ) {

	if ( a.length !== b.length ) return 0;

	for ( let i = 0; i < a.length; i ++ ) {

		if ( a[ i ] !== b[ i ] ) return i;

	}

	return - 1;

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'UltraHDRLoader', () => {

			// The values are written to the XMP metadata of the files: the offsets in units of 1/64
			const variants = [
				{
					name: 'gamma 1',
					gainMapMin: 0, gainMapMax: 2.5, gamma: 1, offsetSDR: 1, offsetHDR: 1, hdrCapacityMin: 0, hdrCapacityMax: 2.5
				},
				{
					name: 'gamma 2 and the results clamped to 0',
					gainMapMin: - 1, gainMapMax: 8, gamma: 2, offsetSDR: 0, offsetHDR: 4, hdrCapacityMin: 0, hdrCapacityMax: 8
				},
				{
					name: 'a large boost and the results clamped to 65504',
					gainMapMin: 0, gainMapMax: 12, gamma: 1, offsetSDR: 1, offsetHDR: 1, hdrCapacityMin: - 10, hdrCapacityMax: 2
				},
				{
					name: 'a weight of 0',
					gainMapMin: 0, gainMapMax: 3, gamma: 1.5, offsetSDR: 2, offsetHDR: 1, hdrCapacityMin: 1, hdrCapacityMax: 2
				}
			];

			// 4,608 channels are less than the 65,536 pairs of values, 90,000 channels are more
			const sizes = [[ 48, 32 ], [ 200, 150 ]];

			for ( const metadata of variants ) {

				for ( const [ width, height ] of sizes ) {

					QUnit.test( `parse() recovers each channel of ${ width } x ${ height } pixels with ${ metadata.name }`, async ( assert ) => {

						const sdr = await encodeJPEG( width, height, 1, false );
						const gainmap = await encodeJPEG( width, height, 2, true );

						const file = createUltraHDR( sdr, gainmap, metadata );

						// The values of the two images as the loader decodes them: the SDR image is the start of the file, the gainmap image is the end of it
						const sdrData = await decodeJPEG( file.subarray( 0, file.length - gainmap.length ), width, height );
						const gainmapData = await decodeJPEG( gainmap, width, height );

						for ( const type of [ HalfFloatType, FloatType ] ) {

							const loader = new UltraHDRLoader().setDataType( type );
							const recover = createRecover( loader, metadata );

							const expected = type === HalfFloatType ? new Uint16Array( width * height * 4 ) : new Float32Array( width * height * 4 );

							for ( let i = 0; i < expected.length; i += 4 ) {

								for ( let c = 0; c < 3; c ++ ) {

									const value = recover( sdrData[ i + c ], gainmapData[ i + c ] );

									expected[ i + c ] = type === HalfFloatType ? DataUtils.toHalfFloat( value ) : value;

								}

								expected[ i + 3 ] = type === HalfFloatType ? 15360 : 1;

							}

							const result = await new Promise( ( resolve ) => loader.parse( file.buffer, resolve ) );

							assert.strictEqual( result.width, width, 'width' );
							assert.strictEqual( result.height, height, 'height' );
							assert.strictEqual( result.format, RGBAFormat, 'format' );
							assert.strictEqual( result.type, type, 'type' );
							assert.strictEqual( result.data.constructor, expected.constructor, 'class of the data' );
							assert.strictEqual( firstDifference( result.data, expected ), - 1, 'every value of the data is the expected one' );

						}

					} );

				}

			}

		} );

	} );

} );
