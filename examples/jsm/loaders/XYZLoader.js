import {
	BufferGeometry,
	Color,
	ColorManagement,
	FileLoader,
	Float32BufferAttribute,
	LinearSRGBColorSpace,
	Loader,
	SRGBColorSpace
} from 'three';

/**
 * A loader for the XYZ format.
 *
 * XYZ is a very simple format for storing point clouds. The layouts
 * `XYZ` (points) and `XYZRGB` (points + colors) are supported.
 *
 * ```js
 * const loader = new XYZLoader();
 * const geometry = await loader.loadAsync( 'models/xyz/helix_201.xyz' );
 * geometry.center();
 *
 * const vertexColors = ( geometry.hasAttribute( 'color' ) === true );
 * const material = new THREE.PointsMaterial( { size: 0.1, vertexColors: vertexColors } );
 *
 * const points = new THREE.Points( geometry, material );
 * scene.add( points );
 * ```
 *
 * @augments Loader
 * @three_import import { XYZLoader } from 'three/addons/loaders/XYZLoader.js';
 */
class XYZLoader extends Loader {

	/**
	 * Starts loading from the given URL and passes the loaded XYZ asset
	 * to the `onLoad()` callback.
	 *
	 * @param {string} url - The path/URL of the file to be loaded. This can also be a data URI.
	 * @param {function(BufferGeometry)} onLoad - Executed when the loading process has been finished.
	 * @param {onProgressCallback} onProgress - Executed while the loading is in progress.
	 * @param {onErrorCallback} onError - Executed when errors occur.
	 */
	load( url, onLoad, onProgress, onError ) {

		const scope = this;

		const loader = new FileLoader( this.manager );
		loader.setPriority( this.priority );
		loader.setCache( this.cache );
		loader.setPath( this.path );
		loader.setRequestHeader( this.requestHeader );
		loader.setWithCredentials( this.withCredentials );
		loader.load( url, function ( text ) {

			try {

				onLoad( scope.parse( text ) );

			} catch ( e ) {

				if ( onError ) {

					onError( e );

				} else {

					console.error( e );

				}

				scope.manager.itemError( url );

			}

		}, onProgress, onError );

	}

	/**
	 * Parses the given XYZ data and returns the resulting geometry.
	 *
	 * @param {string} text - The raw XYZ data as a string.
	 * @return {BufferGeometry} The geometry representing the point cloud.
	 */
	parse( text ) {

		const length = text.length;

		// A point is a line of 5 characters at least, and its end of line is the 6th. The arrays have the size of the points of a line
		// of 24 characters, and double when the file has more.

		const most = Math.floor( length / 6 ) + 1;

		let capacity = Math.min( Math.ceil( length / 24 ) + 16, most );
		let colorCapacity = 0;

		let vertices = new Float32Array( capacity * 3 );
		let colors = null;
		let table = null;

		let count = 0;
		let colorCount = 0;

		const color = new Color();
		const row = new Float64Array( 6 );

		let at = 0;

		while ( at < length ) {

			// the tokens of a line: the numbers of the first 6 are read

			let tokens = 0;

			while ( at < length ) {

				const c = text.charCodeAt( at );

				if ( c === 10 ) break;

				if ( isSpace( c ) ) {

					at ++;
					continue;

				}

				// skip comments

				if ( c === 35 && tokens === 0 ) break;

				if ( tokens < 6 ) {

					row[ tokens ] = readFloat( text, at, length );
					at = _next;

				} else {

					at = skipToken( text, at, length );

				}

				tokens ++;

			}

			// the rest of the line, and its end

			while ( at < length && text.charCodeAt( at ) !== 10 ) at ++;

			at ++;

			// XYZ ( 3 tokens ) or XYZRGB ( 6 tokens ), no other line is a point

			if ( tokens !== 3 && tokens !== 6 ) continue;

			if ( count === capacity ) {

				capacity *= 2;
				vertices = resize( vertices, capacity * 3 );

			}

			vertices[ count * 3 ] = row[ 0 ];
			vertices[ count * 3 + 1 ] = row[ 1 ];
			vertices[ count * 3 + 2 ] = row[ 2 ];

			count ++;

			if ( tokens === 6 ) {

				if ( colors === null ) {

					colorCapacity = capacity;
					colors = new Float32Array( colorCapacity * 3 );
					table = createColorTable();

				} else if ( colorCount === colorCapacity ) {

					colorCapacity *= 2;
					colors = resize( colors, colorCapacity * 3 );

				}

				setColor( colors, colorCount * 3, row[ 3 ], row[ 4 ], row[ 5 ], table, color );

				colorCount ++;

			}

		}

		const geometry = new BufferGeometry();
		geometry.setAttribute( 'position', createAttribute( vertices, count * 3 ) );

		if ( colorCount > 0 ) {

			geometry.setAttribute( 'color', createAttribute( colors, colorCount * 3 ) );

		}

		return geometry;

	}

}

// The attribute gets the data of a typed array as it is ( the buffer of the array, no copy ), the array is cut to its length.

function createAttribute( array, length ) {

	return new Float32BufferAttribute( ( array.length === length ? array : array.slice( 0, length ) ).buffer, 3 );

}

function resize( array, length ) {

	const resized = new Float32Array( length );
	resized.set( array );

	return resized;

}

// The linear value of each of the 256 values of a channel of an sRGB color, made by Color.setRGB(). It is null when the working
// color space has other primaries ( which mix the channels ), then setColor() converts the colors one by one.

function createColorTable() {

	const space = ColorManagement.workingColorSpace;

	if ( ColorManagement.enabled && space !== LinearSRGBColorSpace && space !== SRGBColorSpace ) return null;

	const table = new Float32Array( 256 );
	const c = new Color();

	for ( let i = 0; i < 256; i ++ ) {

		c.setRGB( i / 255, i / 255, i / 255, SRGBColorSpace );
		table[ i ] = c.r;

	}

	return table;

}

// the whole numbers of 0 to 255 ( not -0 ) are the values that the table has, a negative number is not positive and has no 0 as its inverse

function isByte( value ) {

	return ( value | 0 ) === value && value <= 255 && ( value > 0 || 1 / value > 0 );

}

function setColor( array, at, r, g, b, table, color ) {

	if ( table !== null && isByte( r ) && isByte( g ) && isByte( b ) ) {

		array[ at ] = table[ r ];
		array[ at + 1 ] = table[ g ];
		array[ at + 2 ] = table[ b ];

	} else {

		color.setRGB( r / 255, g / 255, b / 255, SRGBColorSpace );

		array[ at ] = color.r;
		array[ at + 1 ] = color.g;
		array[ at + 2 ] = color.b;

	}

}

// The characters that split() with /\s+/ and trim() take as spaces.

function isSpace( c ) {

	if ( c < 128 ) return c === 32 || ( c >= 9 && c <= 13 );

	return c === 0xa0 || c === 0x1680 || ( c >= 0x2000 && c <= 0x200a ) || c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x3000 || c === 0xfeff;

}

const _powers = [ 1, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15, 1e16, 1e17, 1e18, 1e19, 1e20, 1e21, 1e22 ];

// the character after the token that was read last

let _next = 0;

function skipToken( text, at, end ) {

	while ( at < end && ! isSpace( text.charCodeAt( at ) ) ) at ++;

	return at;

}

// Reads the token from the character at like parseFloat(). Decimal numbers of up to 15 digits and a power of ten that is exact, are
// one multiplication or division of two exact numbers, which is the number that parseFloat() finds. Everything else is read by it.

function readFloat( text, at, end ) {

	const start = at;

	let negative = false;
	let mantissa = 0;
	let exponent = 0;

	let c = text.charCodeAt( at );

	if ( c === 45 || c === 43 ) {

		negative = c === 45;
		c = text.charCodeAt( ++ at );

	}

	const first = at;

	for ( ; c >= 48 && c <= 57; c = text.charCodeAt( ++ at ) ) mantissa = mantissa * 10 + c - 48;

	let any = at > first;

	if ( c === 46 ) {

		const point = ++ at;

		for ( c = text.charCodeAt( at ); c >= 48 && c <= 57; c = text.charCodeAt( ++ at ) ) mantissa = mantissa * 10 + c - 48;

		exponent = point - at;
		any = any || at > point;

	}

	if ( c === 101 || c === 69 ) {

		let p = at + 1;
		let power = 0;
		let negativePower = false;

		c = text.charCodeAt( p );

		if ( c === 45 || c === 43 ) {

			negativePower = c === 45;
			c = text.charCodeAt( ++ p );

		}

		// an exponent without digits is 0, parseFloat() reads 1e as 1

		for ( ; c >= 48 && c <= 57; c = text.charCodeAt( ++ p ) ) power = power * 10 + c - 48;

		exponent += negativePower ? - power : power;
		at = p;

	}

	if ( any && mantissa < 1e15 && exponent >= - 22 && exponent <= 22 && ( at >= end || c === 32 || ( c >= 9 && c <= 13 ) || ( c > 127 && isSpace( c ) ) ) ) {

		_next = at;

		const value = exponent < 0 ? mantissa / _powers[ - exponent ] : mantissa * _powers[ exponent ];

		return negative ? - value : value;

	}

	// the end of the token, from where the number stopped

	while ( at < end && ! isSpace( text.charCodeAt( at ) ) ) at ++;

	_next = at;

	return parseFloat( text.substring( start, at ) );

}

export { XYZLoader };
