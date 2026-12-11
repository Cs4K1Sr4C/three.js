import { ImageUtils } from '../../../../src/extras/ImageUtils.js';

export default QUnit.module( 'Extras', () => {

	QUnit.module( 'ImageUtils', () => {

		// PUBLIC
		QUnit.test( 'sRGBToLinear: data with an alpha channel', ( assert ) => {

			// The alpha channel is no color and must not be converted. 128 is 55 as a linear color and 0.5 is 0.214.
			const bytes = new Uint8ClampedArray( [ 128, 128, 128, 128, 255, 0, 64, 255 ] );
			const result = ImageUtils.sRGBToLinear( { data: bytes, width: 2, height: 1 } );

			assert.deepEqual( Array.from( result.data ), [ 55, 55, 55, 128, 255, 0, 13, 255 ], 'Uint8ClampedArray: only the colors are converted.' );
			assert.deepEqual( Array.from( bytes ), [ 128, 128, 128, 128, 255, 0, 64, 255 ], 'The passed data is not changed.' );

			const result2 = ImageUtils.sRGBToLinear( { data: new Uint8Array( [ 128, 128, 128, 128 ] ), width: 1, height: 1 } );

			assert.deepEqual( Array.from( result2.data ), [ 55, 55, 55, 128 ], 'Uint8Array: only the colors are converted.' );

			const result3 = ImageUtils.sRGBToLinear( { data: new Float32Array( [ 0.5, 0.5, 0.5, 0.5 ] ), width: 1, height: 1 } );

			assert.strictEqual( Math.abs( result3.data[ 0 ] - 0.21404114 ) < 1e-6, true, 'Float32Array: the red value is converted.' );
			assert.strictEqual( Math.abs( result3.data[ 2 ] - 0.21404114 ) < 1e-6, true, 'Float32Array: the blue value is converted.' );
			assert.strictEqual( result3.data[ 3 ], 0.5, 'Float32Array: the alpha value is not converted.' );

		} );

		QUnit.test( 'sRGBToLinear: data without an alpha channel', ( assert ) => {

			// two pixels with three values each: every value is a color
			const result = ImageUtils.sRGBToLinear( { data: new Uint8Array( [ 128, 128, 128, 128, 128, 128 ] ), width: 2, height: 1 } );

			assert.deepEqual( Array.from( result.data ), [ 55, 55, 55, 55, 55, 55 ], 'All values are converted.' );

			// one value per pixel
			const result2 = ImageUtils.sRGBToLinear( { data: new Uint8Array( [ 128, 128, 128, 128 ] ), width: 2, height: 2 } );

			assert.deepEqual( Array.from( result2.data ), [ 55, 55, 55, 55 ], 'All values of a data with one value per pixel are converted.' );

		} );

		QUnit.test( 'sRGBToLinear: canvas', ( assert ) => {

			const canvas = document.createElement( 'canvas' );
			canvas.width = 2;
			canvas.height = 1;

			const context = canvas.getContext( '2d' );
			const imageData = context.createImageData( 2, 1 );
			imageData.data.set( [ 200, 200, 200, 128, 60, 120, 240, 255 ] );
			context.putImageData( imageData, 0, 0 );

			const result = ImageUtils.sRGBToLinear( canvas );
			const data = result.getContext( '2d' ).getImageData( 0, 0, 2, 1 ).data;

			assert.strictEqual( data[ 3 ], 128, 'The alpha value of a translucent pixel is not converted.' );
			assert.strictEqual( data[ 7 ], 255, 'The alpha value of an opaque pixel is not converted.' );

			// 60, 120, 240 are 11.5, 47.9, 222.2 as linear colors
			assert.strictEqual( Math.abs( data[ 4 ] - 11.5 ) <= 1 && Math.abs( data[ 5 ] - 48 ) <= 1 && Math.abs( data[ 6 ] - 222 ) <= 1, true, 'The colors of the opaque pixel are converted: ' + data[ 4 ] + ', ' + data[ 5 ] + ', ' + data[ 6 ] );

		} );

	} );

} );
