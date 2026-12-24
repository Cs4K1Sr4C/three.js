import { Color, ColorManagement, Float32BufferAttribute, LinearSRGBColorSpace, SRGBColorSpace } from 'three';
import { XYZLoader } from '../../../../examples/jsm/loaders/XYZLoader.js';
import { DisplayP3ColorSpace, DisplayP3ColorSpaceImpl, LinearDisplayP3ColorSpace, LinearDisplayP3ColorSpaceImpl } from '../../../../examples/jsm/math/ColorSpaces.js';

function createRandom( seed ) {

	let a = seed;

	return function () {

		a = a + 0x6D2B79F5 | 0;
		let t = Math.imul( a ^ a >>> 15, 1 | a );
		t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// The parse() of the loader as it was before the scanner: lines, trim(), split() and parseFloat(). It is the specification of the format
// for the texts that the tests below do not calculate by hand.

function reference( text ) {

	const vertices = [];
	const colors = [];
	const color = new Color();

	for ( let line of text.split( '\n' ) ) {

		line = line.trim();

		if ( line.charAt( 0 ) === '#' ) continue;

		const values = line.split( /\s+/ );

		if ( values.length === 3 ) {

			vertices.push( parseFloat( values[ 0 ] ), parseFloat( values[ 1 ] ), parseFloat( values[ 2 ] ) );

		}

		if ( values.length === 6 ) {

			vertices.push( parseFloat( values[ 0 ] ), parseFloat( values[ 1 ] ), parseFloat( values[ 2 ] ) );

			color.setRGB( parseFloat( values[ 3 ] ) / 255, parseFloat( values[ 4 ] ) / 255, parseFloat( values[ 5 ] ) / 255, SRGBColorSpace );

			colors.push( color.r, color.g, color.b );

		}

	}

	return { position: new Float32Array( vertices ), color: new Float32Array( colors ) };

}

// the linear value of a channel of a color of an sRGB value, from Color.setRGB()

function toLinear( value ) {

	return new Color().setRGB( value / 255, value / 255, value / 255, SRGBColorSpace ).r;

}

function firstDifference( actual, wanted ) {

	if ( actual.length !== wanted.length ) return Math.min( actual.length, wanted.length );

	for ( let i = 0; i < wanted.length; i ++ ) {

		if ( ! Object.is( actual[ i ], wanted[ i ] ) ) return i;

	}

	return - 1;

}

// the attributes of the geometry are the wanted ones, as float arrays that have a buffer of their own size

function checkGeometry( assert, geometry, wanted, message ) {

	for ( const name of [ 'position', 'color' ] ) {

		const attribute = geometry.getAttribute( name );

		if ( name === 'color' && wanted.color.length === 0 ) {

			assert.ok( attribute === undefined, message + ': no color' );
			continue;

		}

		assert.ok( attribute !== undefined, message + ': ' + name );

		if ( attribute === undefined ) continue;

		const index = firstDifference( attribute.array, wanted[ name ] );

		assert.ok( index === - 1, message + ': ' + name + ( index === - 1 ? '' : ' differs at ' + index + ': ' + attribute.array[ index ] + ' instead of ' + wanted[ name ][ index ] ) );
		assert.strictEqual( attribute.itemSize, 3, message + ': item size of ' + name );
		assert.strictEqual( attribute.count, wanted[ name ].length / 3, message + ': count of ' + name );
		assert.ok( attribute.constructor === Float32BufferAttribute, message + ': class of ' + name );
		assert.ok( attribute.array.byteOffset === 0 && attribute.array.buffer.byteLength === wanted[ name ].byteLength, message + ': ' + name + ' has a buffer of its own size' );

	}

}

// the geometry of the loader is the one of the reference

function checkReference( assert, text, message, loader = new XYZLoader() ) {

	checkGeometry( assert, loader.parse( text ), reference( text ), message );

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'XYZLoader', () => {

			QUnit.test( 'Instancing', ( assert ) => {

				assert.ok( new XYZLoader() instanceof XYZLoader, 'Can instantiate an XYZLoader.' );

			} );

			QUnit.test( 'reads the positions of the lines with 3 values', ( assert ) => {

				const geometry = new XYZLoader().parse( '1 2 3\n4.5 -5.25 6e2\n-0.5 +7 .25\n' );

				checkGeometry( assert, geometry, { position: new Float32Array( [ 1, 2, 3, 4.5, - 5.25, 600, - 0.5, 7, 0.25 ] ), color: new Float32Array( 0 ) }, 'xyz' );

			} );

			QUnit.test( 'reads the positions and the colors of the lines with 6 values', ( assert ) => {

				const geometry = new XYZLoader().parse( '1 2 3 0 0 0\n4 5 6 255 255 255\n7 8 9 255 128 10\n' );

				const wanted = {
					position: new Float32Array( [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ] ),
					color: new Float32Array( [ 0, 0, 0, 1, 1, 1, 1, toLinear( 128 ), toLinear( 10 ) ] )
				};

				checkGeometry( assert, geometry, wanted, 'xyzrgb' );

				// 1 is the value of the channel for 255, and 0 for 0, in any case

				assert.strictEqual( geometry.getAttribute( 'color' ).array[ 3 ], 1, 'The color 255 is 1.' );

			} );

			QUnit.test( 'reads the lines like the string reader did', ( assert ) => {

				// a comment ( also after spaces ), blank lines, a line with spaces or returns only, a tab, spaces, the end of a line of Windows,
				// a line with 1, 2, 4, 5 and 7 values, spaces before and after, a vertical tab, a form feed, returns between the values ( a
				// return is a space for split() ), a # that is not the first character, and no end of line after the last line

				const text = [
					'# a comment 1 2 3',
					'1 2 3',
					'   # another comment 4 5 6',
					'',
					'  4\t5   6 \r',
					'   ',
					'\r',
					'1',
					'1 2',
					'1 2 3 4',
					'1 2 3 4 5',
					'1 2 3 4 5 6 7',
					'7\v8\f9',
					'10\r11 12',
					'13 14\r15',
					'16\r\r17\r18',
					'19 #20 21',
					'22 23 24 25 26 27',
					'#',
					'28 29 30'
				].join( '\n' );

				const geometry = new XYZLoader().parse( text );

				const position = [
					1, 2, 3,
					4, 5, 6,
					7, 8, 9,
					10, 11, 12,
					13, 14, 15,
					16, 17, 18,
					19, NaN, 21,
					22, 23, 24,
					28, 29, 30
				];

				// the color of the line with 6 values only: 25 26 27 are the channels, as the numbers of an sRGB color 0 to 255

				const color = [ toLinear( 25 ), toLinear( 26 ), toLinear( 27 ) ];

				checkGeometry( assert, geometry, { position: new Float32Array( position ), color: new Float32Array( color ) }, 'lines' );
				assert.strictEqual( geometry.getAttribute( 'position' ).count, 9, 'There are 9 points.' );
				assert.strictEqual( geometry.getAttribute( 'color' ).count, 1, 'And a color for 1 of them.' );

				// the line ends of Windows

				checkReference( assert, text.replace( /\n/g, '\r\n' ), 'lines of Windows' );

				// a file with returns only is a single line

				checkGeometry( assert, new XYZLoader().parse( '1 2 3\r4 5 6\r7 8 9' ), { position: new Float32Array( 0 ), color: new Float32Array( 0 ) }, 'returns only' );

				// the text of a file that ends with spaces, with a space before the line, and files that are empty

				for ( const empty of [ '', '\n', '\n\n\n', '   ', ' \n ', '# comment', '# a\n# b\n', '1 2', '1 2 3 4 5 6 7 8 9 10' ] ) {

					checkGeometry( assert, new XYZLoader().parse( empty ), { position: new Float32Array( 0 ), color: new Float32Array( 0 ) }, 'no points: ' + JSON.stringify( empty ) );

				}

				checkGeometry( assert, new XYZLoader().parse( '1 2 3 ' ), { position: new Float32Array( [ 1, 2, 3 ] ), color: new Float32Array( 0 ) }, 'a space after the last value' );
				checkGeometry( assert, new XYZLoader().parse( ' 1 2 3' ), { position: new Float32Array( [ 1, 2, 3 ] ), color: new Float32Array( 0 ) }, 'a space before the first value' );
				checkGeometry( assert, new XYZLoader().parse( '\t\t1\t\t2\t\t3\t\t' ), { position: new Float32Array( [ 1, 2, 3 ] ), color: new Float32Array( 0 ) }, 'tabs' );
				checkGeometry( assert, new XYZLoader().parse( '1 2 3\n4 5 6' ), { position: new Float32Array( [ 1, 2, 3, 4, 5, 6 ] ), color: new Float32Array( 0 ) }, 'no end of line' );

			} );

			QUnit.test( 'reads the lines with 3 and with 6 values of a file', ( assert ) => {

				// the positions of all the lines, the colors of the lines with 6 values: there are more points than colors

				const text = '1 2 3\n4 5 6 100 150 200\n7 8 9\n10 11 12 1 2 3\n13 14 15\n';
				const geometry = new XYZLoader().parse( text );

				const wanted = {
					position: new Float32Array( [ 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15 ] ),
					color: new Float32Array( [ toLinear( 100 ), toLinear( 150 ), toLinear( 200 ), toLinear( 1 ), toLinear( 2 ), toLinear( 3 ) ] )
				};

				checkGeometry( assert, geometry, wanted, 'mixed lines' );
				assert.strictEqual( geometry.getAttribute( 'position' ).count, 5, 'There are 5 points.' );
				assert.strictEqual( geometry.getAttribute( 'color' ).count, 2, 'And 2 colors.' );

			} );

			QUnit.test( 'reads the numbers like parseFloat()', ( assert ) => {

				const tokens = [
					'0', '-0', '1', '+1', '-1', '0.5', '.5', '-.5', '5.', '-5.', '1e3', '1E3', '1e+3', '1e-3', '1.5e2', '+1.5E-2', '1e0', '10e-1',
					'123456789012345', '1234567890123456', '12345678901234567890', '0.000000000000000123456', '0.123456789012345', '0.1234567890123456',
					'1e22', '1e23', '1e-22', '1e-23', '1e21', '99999999999999e8', '123456789012345e8', '1e308', '1e309', '-1e309', '4.2108e+06', '2.3418052e-38',
					'1.4e-45', '3.4028235e38', '3.5e38', '5e-324', '2e-324', '9007199254740993', '0.1', '0.3', '2.675', '1.005', '123.456e-5', '0.000001', '1e-7',
					'nan', 'NaN', '-nan', 'inf', '-inf', 'Infinity', '-Infinity', '+Infinity', '0x10', '1_000', '5abc', '5.5.5', 'abc', '1e', '1e+', 'e5', '.', '-', '+',
					'1.2.3', '--1', '+-1', '00012', '-00.5', '0e0', '1e0004', '1e00005', '1e-00005', '1e12345', '.e1', '5e.',
					'1:2', '1/2', '1./2', '1e:', '1e/', '1e5:', '1.5:', '1ee5', '1e5e5', '1..5', '1e5.5', '1e-', '1e--5', '1e+-5',
					'1#', '1#2', '\u0663', '1\u0663', '\u00e9', '5\u00e9', '1\u00e9\u00e9', '\u20ac', '\ud83d\ude00', '1\ud83d\ude00'
				];

				// the numbers in the middle between 2 numbers of 32 bits are rounded to the even one, a change in the last bit of the number of
				// 64 bits would round them to the other one

				for ( let j = 0; j <= 14; j ++ ) {

					for ( const odd of [ 16777217, 16777219, 25165825, 33554431, 20000001, 33333333 ] ) tokens.push( String( odd / Math.pow( 2, j ) ) );

				}

				const random = createRandom( 11 );

				// the same for the numbers of 16 and 17 digits that a number of 64 bits needs to be in the middle of 2 neighbors of 32 bits

				const float = new Float32Array( 1 );
				const bits = new Uint32Array( float.buffer );

				for ( let i = 0; i < 3000; i ++ ) {

					bits[ 0 ] = 0x2f000000 + Math.floor( random() * 0x20000000 );

					const low = float[ 0 ];

					bits[ 0 ] ++;

					tokens.push( String( ( low + float[ 0 ] ) / 2 ) );

				}

				for ( let i = 0; i < 1500; i ++ ) {

					let text = random() < 0.4 ? '-' : '';

					for ( let k = 1 + Math.floor( random() * 17 ); k > 0; k -- ) text += Math.floor( random() * 10 );

					if ( random() < 0.7 ) text += '.' + String( Math.floor( random() * 1e9 ) ).padStart( Math.floor( random() * 12 ), '0' );
					if ( random() < 0.3 ) text += ( random() < 0.5 ? 'e' : 'E' ) + ( random() < 0.5 ? '-' : '+' ) + Math.floor( random() * 40 );

					tokens.push( text );

				}

				// the token is the first, the second and the third value of a line, and the last one of a line with 6 values

				const text = tokens.map( ( t ) => t + ' ' + t + ' 7' ).join( '\n' );
				const position = new XYZLoader().parse( text ).getAttribute( 'position' ).array;

				let bad = - 1;

				for ( let i = 0; i < tokens.length && bad === - 1; i ++ ) {

					const value = Math.fround( parseFloat( tokens[ i ] ) );

					if ( ! Object.is( position[ i * 3 ], value ) || ! Object.is( position[ i * 3 + 1 ], value ) || position[ i * 3 + 2 ] !== 7 ) bad = i;

				}

				assert.ok( bad === - 1, 'The numbers are the ones of parseFloat()' + ( bad === - 1 ? '' : ': ' + tokens[ bad ] + ' is ' + position[ bad * 3 ] + ', not ' + Math.fround( parseFloat( tokens[ bad ] ) ) ) );

				// the lines that have a token that is not a number are points of NaN, and the others are the same as for the reference

				assert.strictEqual( position.length, tokens.length * 3, 'There is a point for each line.' );
				checkReference( assert, text, 'the tokens' );
				checkReference( assert, [ ...tokens, '#1', '#' ].map( ( t ) => '1 2 3 ' + t + ' ' + t + ' ' + t ).join( '\n' ), 'the tokens as colors' );
				checkReference( assert, [ ...tokens, '#1', '#' ].map( ( t ) => '4' + t + '\t' + t + '\r' + t ).join( '\n' ), 'the tokens with other spaces' );

			} );

			QUnit.test( 'reads every character that is a space for split() and trim() as a space', ( assert ) => {

				// the 65,536 characters in turn, between the values, before and after them, and after a number

				const lines = [];

				for ( let code = 0; code < 0x10000; code ++ ) {

					const c = String.fromCharCode( code );

					lines.push( '1' + c + '2' + c + '3' );
					lines.push( c + '4' + c + c + '5' + ' 6' + c );
					lines.push( '7' + c + '8' + c + '9' + c + '1' + c + '2' + c + '3' );
					lines.push( c + '#10 11 12' );

					// a number and the character, the number is the whole token when the character is a space

					lines.push( '1' + c + ' 2 3' );
					lines.push( '1' + c + '2 3 4' );
					lines.push( '1.5e2' + c + '2 3' );
					lines.push( '-0' + c + ' 2 3' );

				}

				checkReference( assert, lines.join( '\n' ), 'the characters' );

				// the characters that are spaces for the regular expression of the loader before: 24, and the line feed

				const spaces = [];

				for ( let code = 0; code < 0x10000; code ++ ) {

					if ( /\s/.test( String.fromCharCode( code ) ) && code !== 10 ) spaces.push( code );

				}

				assert.strictEqual( spaces.length, 24, 'There are 24 spaces and a line feed.' );

				// each of them splits the values: a point for the 3 values with them between

				const wanted = new Float32Array( spaces.length * 9 );

				for ( let i = 0; i < spaces.length; i ++ ) wanted.set( [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ], i * 9 );

				const some = spaces.map( ( code ) => {

					const c = String.fromCharCode( code );

					return [ '1' + c + '2' + c + '3', c + '4' + c + c + '5' + ' 6' + c, '7' + c + '8' + c + '9' ].join( '\n' );

				} ).join( '\n' );

				checkGeometry( assert, new XYZLoader().parse( some ), { position: wanted, color: new Float32Array( 0 ) }, 'the spaces' );

				// and a BOM at the start of the text is a space

				checkGeometry( assert, new XYZLoader().parse( '\ufeff1 2 3\n\ufeff# no\n4 5 6' ), { position: new Float32Array( [ 1, 2, 3, 4, 5, 6 ] ), color: new Float32Array( 0 ) }, 'BOM' );

			} );

			QUnit.test( 'reads the colors in the working color space', ( assert ) => {

				ColorManagement.define( {
					[ DisplayP3ColorSpace ]: DisplayP3ColorSpaceImpl,
					[ LinearDisplayP3ColorSpace ]: LinearDisplayP3ColorSpaceImpl
				} );

				// the 256 values of each of the 3 channels, with the others at other values

				const lines = [];

				for ( let i = 0; i < 256; i ++ ) lines.push( [ i, i, i, i, ( i * 7 ) % 256, ( i * 13 + 5 ) % 256 ].join( ' ' ) );

				const text = lines.join( '\n' );

				try {

					for ( const [ name, enabled, space ] of [[ 'sRGB to linear', true, LinearSRGBColorSpace ], [ 'no color management', false, LinearSRGBColorSpace ], [ 'sRGB', true, SRGBColorSpace ], [ 'Display P3', true, LinearDisplayP3ColorSpace ]] ) {

						ColorManagement.enabled = enabled;
						ColorManagement.workingColorSpace = space;

						checkReference( assert, text, name );

						// a color that is not a whole number from 0 to 255 is converted one channel after the other

						checkReference( assert, '1 2 3 127.5 0.5 255.5\n1 2 3 -1 256 1e2\n1 2 3 +5 0x10 abc\n1 2 3 -0 0.0 00\n1 2 3 1e1 1E1 25.5e1\n1 2 3 NaN Infinity -Infinity', name + ', other colors' );

						// one channel that is not a whole number from 0 to 255, the 2 others are

						const odd = [];

						for ( const value of [ '0.5', '-0', '-0.0', '256', '-1', '255.5', '1e3', 'abc', 'NaN', 'Infinity', '-Infinity', '1e-3', '300', '2147483648', '4294967296' ] ) {

							odd.push( value + ' 5 6', '7 ' + value + ' 8', '9 10 ' + value, value + ' ' + value + ' 0', '0 ' + value + ' ' + value, value + ' 0 ' + value );

						}

						checkReference( assert, odd.map( ( c ) => '1 2 3 ' + c ).join( '\n' ), name + ', one channel' );

					}

					// a different color for each of the 3 channels, to tell the channels apart in the P3 conversion

					ColorManagement.enabled = true;
					ColorManagement.workingColorSpace = LinearDisplayP3ColorSpace;

					const color = new XYZLoader().parse( '0 0 0 32 96 192' ).getAttribute( 'color' ).array;

					assert.ok( color[ 0 ] !== color[ 1 ] && color[ 1 ] !== color[ 2 ], 'The 3 channels of a color are not mixed up.' );

				} finally {

					ColorManagement.enabled = true;
					ColorManagement.workingColorSpace = LinearSRGBColorSpace;

				}

			} );

			QUnit.test( 'reads the sign of the zero of a color', ( assert ) => {

				// -0 is not the number 0 of the table of the loader: the conversion of the color gives -0 for it

				const color = new XYZLoader().parse( '1 2 3 -0 0 -0.0' ).getAttribute( 'color' ).array;

				assert.ok( Object.is( color[ 0 ], reference( '1 2 3 -0 0 -0.0' ).color[ 0 ] ), 'The first channel is the one of the reference.' );
				assert.ok( Object.is( color[ 1 ], 0 ), 'The second channel is 0.' );
				assert.ok( Object.is( color[ 2 ], reference( '1 2 3 -0 0 -0.0' ).color[ 2 ] ), 'The third channel is the one of the reference.' );

				checkReference( assert, '-0 -0 -0\n0 0 0\n-0 0 -0.0\n1 2 3 0 0 0\n1 2 3 -0 -0 -0', 'zeros' );

			} );

			QUnit.test( 'reads texts with many lines, the arrays grow', ( assert ) => {

				const random = createRandom( 5 );

				// the lines have 5 characters and a line feed: the arrays are made for a line of 24, so they grow ( more than once )

				const short = [];

				for ( let i = 0; i < 5000; i ++ ) short.push( Math.floor( random() * 10 ) + ' ' + Math.floor( random() * 10 ) + ' ' + Math.floor( random() * 10 ) );

				checkReference( assert, short.join( '\n' ), 'short lines' );
				checkReference( assert, short.join( '\n' ) + '\n', 'short lines and an end of line' );
				checkReference( assert, short.join( '\r\n' ), 'short lines of Windows' );

				// the lines have 15 characters or so with a color: the arrays are made for 2 of 3 of the points, and the colors grow with them

				const colored = short.map( ( line ) => line + ' ' + Math.floor( random() * 256 ) + ' ' + Math.floor( random() * 256 ) + ' ' + Math.floor( random() * 256 ) );

				checkReference( assert, colored.join( '\n' ), 'short lines with colors' );
				checkReference( assert, colored.join( '\n' ) + '\n', 'short lines with colors and an end of line' );
				checkReference( assert, short.map( ( line, i ) => i % 3 === 0 ? colored[ i ] : line ).join( '\n' ), 'every third line has a color' );

				// the first color after a number of points that need an array that has grown, and colors in the end only

				const late = short.map( ( line, i ) => i === 3000 || i === 4999 ? line + ' ' + Math.floor( random() * 256 ) + ' 2 3' : line ).join( '\n' );

				checkReference( assert, late, 'late colors' );

				const colors = short.map( ( line, i ) => i < 4500 ? line : line + ' ' + Math.floor( random() * 256 ) + ' 2 3' ).join( '\n' );

				checkReference( assert, colors, 'colors at the end' );

				// every line has a color, the lines are long, then the arrays do not grow

				const long = [];

				for ( let i = 0; i < 3000; i ++ ) long.push( [ ( random() - 0.5 ) * 100, ( random() - 0.5 ) * 100, ( random() - 0.5 ) * 100, Math.floor( random() * 256 ), Math.floor( random() * 256 ), Math.floor( random() * 256 ) ].join( ' ' ) );

				checkReference( assert, long.join( '\n' ), 'long lines with colors' );

				// lines that are not points do not count for the size of the arrays

				const comments = [];

				for ( let i = 0; i < 2000; i ++ ) comments.push( '# a comment that is long enough to be 40 characters', '', random() < 0.5 ? '1 2 3' : '1 2 3 4 5 6' );

				checkReference( assert, comments.join( '\n' ), 'comments, blank lines and points' );

				// the lines are 6 characters or 5 ( the least possible ), the file is the least possible

				checkReference( assert, '1 2 3', 'one point' );
				checkReference( assert, '1 2 3\n4 5 6', 'two points' );
				checkReference( assert, '1 2 3\n'.repeat( 7 ).trim(), 'the least possible lines' );

			} );

			QUnit.test( 'reads each text on its own', ( assert ) => {

				const loader = new XYZLoader();

				const a = loader.parse( '1 2 3 10 20 30\n4 5 6 40 50 60' );
				const b = loader.parse( '7 8 9' );
				const c = loader.parse( '1 2 3 10 20 30\n4 5 6 40 50 60' );

				checkGeometry( assert, b, { position: new Float32Array( [ 7, 8, 9 ] ), color: new Float32Array( 0 ) }, 'the second text' );
				checkGeometry( assert, c, reference( '1 2 3 10 20 30\n4 5 6 40 50 60' ), 'the third text' );

				assert.ok( a.getAttribute( 'position' ).array.buffer !== c.getAttribute( 'position' ).array.buffer, 'The arrays are not shared.' );
				assert.ok( firstDifference( a.getAttribute( 'color' ).array, c.getAttribute( 'color' ).array ) === - 1, 'The same text gives the same colors.' );

			} );

		} );

	} );

} );
