import {
	BufferGeometry,
	Color,
	ColorManagement,
	FileLoader,
	Float32BufferAttribute,
	Int32BufferAttribute,
	LinearSRGBColorSpace,
	Loader,
	Points,
	PointsMaterial,
	SRGBColorSpace
} from 'three';

/**
 * A loader for the Point Cloud Data (PCD) format.
 *
 * PCDLoader supports ASCII and (compressed) binary files as well as the following PCD fields:
 * - x y z
 * - rgb
 * - normal_x normal_y normal_z
 * - intensity
 * - label
 *
 * ```js
 * const loader = new PCDLoader();
 *
 * const points = await loader.loadAsync( './models/pcd/binary/Zaghetto.pcd' );
 * points.geometry.center(); // optional
 * points.geometry.rotateX( Math.PI ); // optional
 * scene.add( points );
 * ```
 *
 * @augments Loader
 * @three_import import { PCDLoader } from 'three/addons/loaders/PCDLoader.js';
 */
class PCDLoader extends Loader {

	/**
	 * Constructs a new PCD loader.
	 *
	 * @param {LoadingManager} [manager] - The loading manager.
	 */
	constructor( manager ) {

		super( manager );

		/**
		 * Whether to use little Endian or not.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.littleEndian = true;

	}

	/**
	 * Starts loading from the given URL and passes the loaded PCD asset
	 * to the `onLoad()` callback.
	 *
	 * @param {string} url - The path/URL of the file to be loaded. This can also be a data URI.
	 * @param {function(Points)} onLoad - Executed when the loading process has been finished.
	 * @param {onProgressCallback} onProgress - Executed while the loading is in progress.
	 * @param {onErrorCallback} onError - Executed when errors occur.
	 */
	load( url, onLoad, onProgress, onError ) {

		const scope = this;

		const loader = new FileLoader( scope.manager );
		loader.setPriority( scope.priority );
		loader.setCache( scope.cache );
		loader.setPath( scope.path );
		loader.setResponseType( 'arraybuffer' );
		loader.setRequestHeader( scope.requestHeader );
		loader.setWithCredentials( scope.withCredentials );
		loader.load( url, function ( data ) {

			try {

				onLoad( scope.parse( data ) );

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
	 * Get dataview value by field type and size.
	 *
	 * @private
	 * @param {DataView} dataview - The DataView to read from.
	 * @param {number} offset - The offset to start reading from.
	 * @param {'F' | 'U' | 'I'} type - Field type.
	 * @param {number} size - Field size.
	 * @returns {number} Field value.
	 */
	_getDataView( dataview, offset, type, size ) {

		switch ( type ) {

			case 'F': {

				if ( size === 8 ) {

					return dataview.getFloat64( offset, this.littleEndian );

				}

				return dataview.getFloat32( offset, this.littleEndian );

			}

			case 'I': {

				if ( size === 1 ) {

					return dataview.getInt8( offset );

				}

				if ( size === 2 ) {

					return dataview.getInt16( offset, this.littleEndian );

				}

				return dataview.getInt32( offset, this.littleEndian );

			}

			case 'U': {

				if ( size === 1 ) {

					return dataview.getUint8( offset );

				}

				if ( size === 2 ) {

					return dataview.getUint16( offset, this.littleEndian );

				}

				return dataview.getUint32( offset, this.littleEndian );

			}

		}

	}

	/**
	 * Parses the given PCD data and returns a point cloud.
	 *
	 * @param {ArrayBuffer} data - The raw PCD data as an array buffer.
	 * @return {Points} The parsed point cloud.
	 */
	parse( data ) {

		// from https://gitlab.com/taketwo/three-pcd-loader/blob/master/decompress-lzf.js

		function decompressLZF( inData, outLength ) {

			const inLength = inData.length;
			const outData = new Uint8Array( outLength );
			let inPtr = 0;
			let outPtr = 0;
			let ctrl;
			let len;
			let ref;
			do {

				ctrl = inData[ inPtr ++ ];
				if ( ctrl < ( 1 << 5 ) ) {

					ctrl ++;
					if ( outPtr + ctrl > outLength ) throw new Error( 'THREE.PCDLoader: Output buffer is not large enough' );
					if ( inPtr + ctrl > inLength ) throw new Error( 'THREE.PCDLoader: Invalid compressed data' );
					do {

						outData[ outPtr ++ ] = inData[ inPtr ++ ];

					} while ( -- ctrl );

				} else {

					len = ctrl >> 5;
					ref = outPtr - ( ( ctrl & 0x1f ) << 8 ) - 1;
					if ( inPtr >= inLength ) throw new Error( 'THREE.PCDLoader: Invalid compressed data' );
					if ( len === 7 ) {

						len += inData[ inPtr ++ ];
						if ( inPtr >= inLength ) throw new Error( 'THREE.PCDLoader: Invalid compressed data' );

					}

					ref -= inData[ inPtr ++ ];
					if ( outPtr + len + 2 > outLength ) throw new Error( 'THREE.PCDLoader: Output buffer is not large enough' );
					if ( ref < 0 ) throw new Error( 'THREE.PCDLoader: Invalid compressed data' );
					if ( ref >= outPtr ) throw new Error( 'THREE.PCDLoader: Invalid compressed data' );
					do {

						outData[ outPtr ++ ] = outData[ ref ++ ];

					} while ( -- len + 2 );

				}

			} while ( inPtr < inLength );

			return outData;

		}

		function parseHeader( binaryData ) {

			const PCDheader = {};

			const buffer = new Uint8Array( binaryData );

			let data = '', line = '', i = 0, end = false;

			const max = buffer.length;

			while ( i < max && end === false ) {

				const char = String.fromCharCode( buffer[ i ++ ] );

				if ( char === '\n' || char === '\r' ) {

					if ( line.trim().toLowerCase().startsWith( 'data' ) ) {

						end = true;

					}

					line = '';

				} else {

					line += char;

				}

				data += char;

			}

			const result1 = data.search( /[\r\n]DATA\s(\S*)\s/i );
			const result2 = /[\r\n]DATA\s(\S*)\s/i.exec( data.slice( result1 - 1 ) );

			PCDheader.data = result2[ 1 ];
			PCDheader.headerLen = result2[ 0 ].length + result1;
			PCDheader.str = data.slice( 0, PCDheader.headerLen );

			// remove comments

			PCDheader.str = PCDheader.str.replace( /^#.*/gm, '' );

			// parse

			PCDheader.version = /^VERSION (.*)/im.exec( PCDheader.str );
			PCDheader.fields = /^FIELDS (.*)/im.exec( PCDheader.str );
			PCDheader.size = /^SIZE (.*)/im.exec( PCDheader.str );
			PCDheader.type = /^TYPE (.*)/im.exec( PCDheader.str );
			PCDheader.count = /^COUNT (.*)/im.exec( PCDheader.str );
			PCDheader.width = /^WIDTH (.*)/im.exec( PCDheader.str );
			PCDheader.height = /^HEIGHT (.*)/im.exec( PCDheader.str );
			PCDheader.viewpoint = /^VIEWPOINT (.*)/im.exec( PCDheader.str );
			PCDheader.points = /^POINTS (.*)/im.exec( PCDheader.str );

			// evaluate

			if ( PCDheader.version !== null )
				PCDheader.version = parseFloat( PCDheader.version[ 1 ] );

			PCDheader.fields = ( PCDheader.fields !== null ) ? PCDheader.fields[ 1 ].split( ' ' ) : [];

			if ( PCDheader.type !== null )
				PCDheader.type = PCDheader.type[ 1 ].split( ' ' );

			if ( PCDheader.width !== null )
				PCDheader.width = parseInt( PCDheader.width[ 1 ] );

			if ( PCDheader.height !== null )
				PCDheader.height = parseInt( PCDheader.height[ 1 ] );

			if ( PCDheader.viewpoint !== null )
				PCDheader.viewpoint = PCDheader.viewpoint[ 1 ];

			if ( PCDheader.points !== null )
				PCDheader.points = parseInt( PCDheader.points[ 1 ], 10 );

			if ( PCDheader.points === null )
				PCDheader.points = PCDheader.width * PCDheader.height;

			if ( PCDheader.size !== null ) {

				PCDheader.size = PCDheader.size[ 1 ].split( ' ' ).map( function ( x ) {

					return parseInt( x, 10 );

				} );

			}

			if ( PCDheader.count !== null ) {

				PCDheader.count = PCDheader.count[ 1 ].split( ' ' ).map( function ( x ) {

					return parseInt( x, 10 );

				} );

			} else {

				PCDheader.count = [];

				for ( let i = 0, l = PCDheader.fields.length; i < l; i ++ ) {

					PCDheader.count.push( 1 );

				}

			}

			PCDheader.offset = {};

			let sizeSum = 0;
			let countSum = 0;

			for ( let i = 0, l = PCDheader.fields.length; i < l; i ++ ) {

				if ( PCDheader.data === 'ascii' ) {

					PCDheader.offset[ PCDheader.fields[ i ] ] = countSum;
					countSum += PCDheader.count[ i ];

				} else {

					PCDheader.offset[ PCDheader.fields[ i ] ] = sizeSum;
					sizeSum += PCDheader.size[ i ] * PCDheader.count[ i ];

				}

			}

			// for binary only

			PCDheader.rowSize = sizeSum;

			return PCDheader;

		}

		// parse header

		const PCDheader = parseHeader( data );

		// parse data

		let position = [];
		let normal = [];
		let color = [];
		let intensity = [];
		let label = [];

		const c = new Color();

		// ascii

		const ascii = PCDheader.data === 'ascii' ? readASCII( data, PCDheader ) : null;

		if ( ascii !== null ) {

			position = ascii.position;
			normal = ascii.normal;
			color = ascii.color;
			intensity = ascii.intensity;
			label = ascii.label;

		} else if ( PCDheader.data === 'ascii' ) {

			const offset = PCDheader.offset;
			const textData = new TextDecoder().decode( data );
			const pcdData = textData.slice( PCDheader.headerLen );
			const lines = pcdData.split( '\n' );

			for ( let i = 0, l = lines.length; i < l; i ++ ) {

				if ( lines[ i ] === '' ) continue;

				const line = lines[ i ].trim().split( /\s+/ );

				if ( offset.x !== undefined ) {

					position.push( parseFloat( line[ offset.x ] ) );
					position.push( parseFloat( line[ offset.y ] ) );
					position.push( parseFloat( line[ offset.z ] ) );

				}

				if ( offset.rgb !== undefined ) {

					const rgb_field_index = PCDheader.fields.findIndex( ( field ) => field === 'rgb' );
					const rgb_type = PCDheader.type[ rgb_field_index ];

					const float = parseFloat( line[ offset.rgb ] );
					let rgb = float;

					if ( rgb_type === 'F' ) {

						// treat float values as int
						// https://github.com/daavoo/pyntcloud/pull/204/commits/7b4205e64d5ed09abe708b2e91b615690c24d518
						const farr = new Float32Array( 1 );
						farr[ 0 ] = float;
						rgb = new Int32Array( farr.buffer )[ 0 ];

					}

					const r = ( ( rgb >> 16 ) & 0x0000ff ) / 255;
					const g = ( ( rgb >> 8 ) & 0x0000ff ) / 255;
					const b = ( ( rgb >> 0 ) & 0x0000ff ) / 255;

					c.setRGB( r, g, b, SRGBColorSpace );

					color.push( c.r, c.g, c.b );

				}

				if ( offset.normal_x !== undefined ) {

					normal.push( parseFloat( line[ offset.normal_x ] ) );
					normal.push( parseFloat( line[ offset.normal_y ] ) );
					normal.push( parseFloat( line[ offset.normal_z ] ) );

				}

				if ( offset.intensity !== undefined ) {

					intensity.push( parseFloat( line[ offset.intensity ] ) );

				}

				if ( offset.label !== undefined ) {

					label.push( parseInt( line[ offset.label ] ) );

				}

			}

		}

		// binary-compressed

		// normally data in PCD files are organized as array of structures: XYZRGBXYZRGB
		// binary compressed PCD files organize their data as structure of arrays: XXYYZZRGBRGB
		// that requires a totally different parsing approach compared to non-compressed data

		let dataview = null;

		if ( PCDheader.data === 'binary_compressed' ) {

			const sizes = new Uint32Array( data.slice( PCDheader.headerLen, PCDheader.headerLen + 8 ) );
			const compressedSize = sizes[ 0 ];
			const decompressedSize = sizes[ 1 ];
			const decompressed = decompressLZF( new Uint8Array( data, PCDheader.headerLen + 8, compressedSize ), decompressedSize );
			dataview = new DataView( decompressed.buffer );

		}

		// binary

		if ( PCDheader.data === 'binary' ) {

			dataview = new DataView( data, PCDheader.headerLen );

		}

		if ( dataview !== null && PCDheader.points > 0 ) {

			const offset = PCDheader.offset;
			const count = PCDheader.points;

			if ( offset.x !== undefined ) {

				position = new Float32Array( count * 3 );

				readField( this, dataview, PCDheader, 'x', position, 0, 3 );
				readField( this, dataview, PCDheader, 'y', position, 1, 3 );
				readField( this, dataview, PCDheader, 'z', position, 2, 3 );

			}

			if ( offset.rgb !== undefined ) {

				color = new Float32Array( count * 3 );

				readColors( dataview, PCDheader, color );

			}

			if ( offset.normal_x !== undefined ) {

				normal = new Float32Array( count * 3 );

				readField( this, dataview, PCDheader, 'normal_x', normal, 0, 3 );
				readField( this, dataview, PCDheader, 'normal_y', normal, 1, 3 );
				readField( this, dataview, PCDheader, 'normal_z', normal, 2, 3 );

			}

			if ( offset.intensity !== undefined ) {

				intensity = new Float32Array( count );

				readField( this, dataview, PCDheader, 'intensity', intensity, 0, 1 );

			}

			if ( offset.label !== undefined ) {

				label = new Int32Array( count );

				readField( this, dataview, PCDheader, 'label', label, 0, 1 );

			}

		}

		// build geometry

		const geometry = new BufferGeometry();

		if ( position.length > 0 ) geometry.setAttribute( 'position', createAttribute( Float32BufferAttribute, position, 3 ) );
		if ( normal.length > 0 ) geometry.setAttribute( 'normal', createAttribute( Float32BufferAttribute, normal, 3 ) );
		if ( color.length > 0 ) geometry.setAttribute( 'color', createAttribute( Float32BufferAttribute, color, 3 ) );
		if ( intensity.length > 0 ) geometry.setAttribute( 'intensity', createAttribute( Float32BufferAttribute, intensity, 1 ) );
		if ( label.length > 0 ) geometry.setAttribute( 'label', createAttribute( Int32BufferAttribute, label, 1 ) );

		geometry.computeBoundingSphere();

		// build material

		const material = new PointsMaterial( { size: 0.005 } );

		if ( color.length > 0 ) {

			material.vertexColors = true;

		}

		// build point cloud

		return new Points( geometry, material );

	}

}

// The attribute gets the data of a typed array from the readers as it is ( the typed array of the buffer, no copy ), a plain array from
// the generic reader is copied.

function createAttribute( AttributeClass, array, itemSize ) {

	return new AttributeClass( ArrayBuffer.isView( array ) ? array.buffer : array, itemSize );

}

// Reads count values of the field called name into out, from the index at, step by step. The values of a file with the data binary
// are in rows ( one for each point ), those of a file with the data binary_compressed are in columns ( one for each field ).

function readField( loader, dataview, PCDheader, name, out, at, step ) {

	const index = PCDheader.fields.indexOf( name );
	const size = PCDheader.size[ index ];
	const type = PCDheader.type[ index ];

	if ( PCDheader.data === 'binary' ) {

		readColumn( loader, dataview, type, size, PCDheader.offset[ name ], PCDheader.rowSize, PCDheader.points, out, at, step );

	} else {

		readColumn( loader, dataview, type, size, PCDheader.points * PCDheader.offset[ name ], size, PCDheader.points, out, at, step );

	}

}

// Float32 and float64 are the types of nearly all of the files ( _getDataView() reads a float of the size 8 as float64, any other as
// float32 ), the other types are read by _getDataView().

function readColumn( loader, dataview, type, size, from, stride, count, out, at, step ) {

	const littleEndian = loader.littleEndian;

	if ( type === 'F' && size !== 8 ) {

		for ( let i = 0; i < count; i ++, from += stride, at += step ) {

			out[ at ] = dataview.getFloat32( from, littleEndian );

		}

	} else if ( type === 'F' ) {

		for ( let i = 0; i < count; i ++, from += stride, at += step ) {

			out[ at ] = dataview.getFloat64( from, littleEndian );

		}

	} else {

		for ( let i = 0; i < count; i ++, from += stride, at += step ) {

			out[ at ] = loader._getDataView( dataview, from, type, size );

		}

	}

}

function readColors( dataview, PCDheader, color ) {

	const count = PCDheader.points;
	const table = createColorTable();
	const c = new Color();

	let from;
	let stride;

	if ( PCDheader.data === 'binary' ) {

		from = PCDheader.offset.rgb;
		stride = PCDheader.rowSize;

	} else {

		stride = PCDheader.size[ PCDheader.fields.indexOf( 'rgb' ) ];
		from = count * PCDheader.offset.rgb;

	}

	for ( let i = 0, j = 0; i < count; i ++, from += stride, j += 3 ) {

		setColor( color, j, dataview.getUint8( from + 2 ), dataview.getUint8( from + 1 ), dataview.getUint8( from ), table, c );

	}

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

function setColor( color, at, r, g, b, table, c ) {

	if ( table !== null ) {

		color[ at ] = table[ r ];
		color[ at + 1 ] = table[ g ];
		color[ at + 2 ] = table[ b ];

	} else {

		c.setRGB( r / 255, g / 255, b / 255, SRGBColorSpace );

		color[ at ] = c.r;
		color[ at + 1 ] = c.g;
		color[ at + 2 ] = c.b;

	}

}

const _float = new Float32Array( 1 );
const _int = new Int32Array( _float.buffer );

// Reads the points of a file with the data ascii. The tokens of a line are read from the bytes ( no strings, no regular expressions ),
// the numbers like parseFloat() and parseInt() read them. A file that has a byte of 128 or more in the header or in a line is not read
// ( a space of Unicode is 2 or 3 of them ), and neither is a file with a header that this reader does not understand. The result is
// null for these files, the generic reader reads them.

function readASCII( data, PCDheader ) {

	if ( data instanceof ArrayBuffer === false ) return null;

	const all = new Uint8Array( data );

	for ( let i = 0, l = PCDheader.headerLen; i < l; i ++ ) {

		if ( all[ i ] > 127 ) return null;

	}

	const bytes = new Uint8Array( data, PCDheader.headerLen );
	const length = bytes.length;

	const offset = PCDheader.offset;
	const hasPosition = offset.x !== undefined;
	const hasColor = offset.rgb !== undefined;
	const hasNormal = offset.normal_x !== undefined;
	const hasIntensity = offset.intensity !== undefined;
	const hasLabel = offset.label !== undefined;

	// the index of the token of each of the values of a point: x y z, rgb, normal_x normal_y normal_z, intensity, label

	const numbers = [
		hasPosition ? offset.x : null, hasPosition ? offset.y : null, hasPosition ? offset.z : null,
		hasColor ? offset.rgb : null,
		hasNormal ? offset.normal_x : null, hasNormal ? offset.normal_y : null, hasNormal ? offset.normal_z : null,
		hasIntensity ? offset.intensity : null,
		hasLabel ? offset.label : null
	];

	let last = - 1;

	for ( let i = 0; i < 9; i ++ ) {

		if ( numbers[ i ] === null ) continue;

		if ( ! ( Number.isInteger( numbers[ i ] ) && numbers[ i ] >= 0 && numbers[ i ] < 4096 ) ) return null;

		last = Math.max( last, numbers[ i ] );

	}

	// the number of the value that each of the tokens is, or - 1

	const slots = new Int32Array( last + 1 ).fill( - 1 );

	for ( let i = 0; i < 9; i ++ ) {

		if ( numbers[ i ] === null ) continue;

		if ( slots[ numbers[ i ] ] !== - 1 ) return null;

		slots[ numbers[ i ] ] = i;

	}

	// the value of rgb is the bits of a float or a number

	let rgbIsFloat = false;

	if ( hasColor ) {

		if ( PCDheader.type === null ) return null;

		rgbIsFloat = PCDheader.type[ PCDheader.fields.findIndex( ( field ) => field === 'rgb' ) ] === 'F';

	}

	// The number of points is the number of lines. The header tells it, or the arrays grow.

	let capacity = Math.min( PCDheader.points > 0 ? PCDheader.points : 1024, Math.floor( length / 2 ) + 1 );
	let count = 0;

	let position = hasPosition ? new Float32Array( capacity * 3 ) : null;
	let normal = hasNormal ? new Float32Array( capacity * 3 ) : null;
	let color = hasColor ? new Float32Array( capacity * 3 ) : null;
	let intensity = hasIntensity ? new Float32Array( capacity ) : null;
	let label = hasLabel ? new Int32Array( capacity ) : null;

	const table = hasColor ? createColorTable() : null;
	const c = new Color();
	const row = new Float64Array( 9 );

	let at = 0;

	try {

		while ( at < length ) {

			// an empty line is no point

			if ( bytes[ at ] === 10 ) {

				at ++;
				continue;

			}

			if ( count === capacity ) {

				capacity *= 2;

				if ( position !== null ) position = resize( position, capacity * 3 );
				if ( normal !== null ) normal = resize( normal, capacity * 3 );
				if ( color !== null ) color = resize( color, capacity * 3 );
				if ( intensity !== null ) intensity = resize( intensity, capacity );
				if ( label !== null ) label = resize( label, capacity );

			}

			let token = 0;

			for ( ; token <= last; token ++ ) {

				while ( at < length && isBlank( bytes[ at ] ) ) at ++;

				if ( at === length || bytes[ at ] === 10 ) break;

				const slot = slots[ token ];

				if ( slot < 0 ) {

					at = skipToken( bytes, at, length );

				} else {

					row[ slot ] = slot === 8 ? readInteger( bytes, at, length ) : readFloat( bytes, at, length );
					at = _next;

				}

			}

			// the tokens that the line does not have

			for ( ; token <= last; token ++ ) {

				if ( slots[ token ] >= 0 ) row[ slots[ token ] ] = NaN;

			}

			// the rest of the line

			while ( at < length && bytes[ at ] !== 10 ) at ++;

			at ++;

			const i3 = count * 3;

			if ( position !== null ) {

				position[ i3 ] = row[ 0 ];
				position[ i3 + 1 ] = row[ 1 ];
				position[ i3 + 2 ] = row[ 2 ];

			}

			if ( color !== null ) {

				let rgb = row[ 3 ];

				if ( rgbIsFloat ) {

					// treat float values as int
					// https://github.com/daavoo/pyntcloud/pull/204/commits/7b4205e64d5ed09abe708b2e91b615690c24d518

					_float[ 0 ] = rgb;
					rgb = _int[ 0 ];

				}

				setColor( color, i3, ( rgb >> 16 ) & 0x0000ff, ( rgb >> 8 ) & 0x0000ff, ( rgb >> 0 ) & 0x0000ff, table, c );

			}

			if ( normal !== null ) {

				normal[ i3 ] = row[ 4 ];
				normal[ i3 + 1 ] = row[ 5 ];
				normal[ i3 + 2 ] = row[ 6 ];

			}

			if ( intensity !== null ) intensity[ count ] = row[ 7 ];
			if ( label !== null ) label[ count ] = row[ 8 ];

			count ++;

		}

	} catch ( error ) {

		if ( error === _fallback ) return null;

		throw error;

	}

	return {
		position: position !== null ? trim( position, count * 3 ) : [],
		normal: normal !== null ? trim( normal, count * 3 ) : [],
		color: color !== null ? trim( color, count * 3 ) : [],
		intensity: intensity !== null ? trim( intensity, count ) : [],
		label: label !== null ? trim( label, count ) : []
	};

}

function resize( array, length ) {

	const resized = new array.constructor( length );
	resized.set( array );

	return resized;

}

function trim( array, length ) {

	return array.length === length ? array : array.slice( 0, length );

}

// A space between the tokens of a line ( without the end of the line ), and a space of a line with the end of it.

function isBlank( c ) {

	return c === 32 || c === 9 || c === 13 || c === 11 || c === 12;

}

function isSpace( c ) {

	return c === 32 || ( c >= 9 && c <= 13 );

}

const _powers = [ 1, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15, 1e16, 1e17, 1e18, 1e19, 1e20, 1e21, 1e22 ];
const _fallback = {};

// the byte after the number that was read last

let _next = 0;

function skipToken( bytes, at, end ) {

	for ( ; at < end && ! isSpace( bytes[ at ] ); at ++ ) {

		if ( bytes[ at ] > 127 ) throw _fallback;

	}

	return at;

}

// the token from the byte at, as the string that split() makes of it

function readToken( bytes, at, end ) {

	let token = '';

	for ( ; at < end && ! isSpace( bytes[ at ] ); at ++ ) {

		if ( bytes[ at ] > 127 ) throw _fallback;

		token += String.fromCharCode( bytes[ at ] );

	}

	_next = at;

	return token;

}

// Reads the token from the byte at like parseInt(). Whole numbers of up to 15 digits, with a fraction that is cut off, are read
// as they are, everything else by parseInt().

function readInteger( bytes, at, end ) {

	const start = at;

	let negative = false;
	let value = 0;

	if ( bytes[ at ] === 45 || bytes[ at ] === 43 ) {

		negative = bytes[ at ] === 45;
		at ++;

	}

	const first = at;

	for ( ; at < end && bytes[ at ] >= 48 && bytes[ at ] <= 57; at ++ ) value = value * 10 + bytes[ at ] - 48;

	if ( at > first && at - first <= 15 ) {

		if ( at < end && bytes[ at ] === 46 ) {

			at ++;

			while ( at < end && bytes[ at ] >= 48 && bytes[ at ] <= 57 ) at ++;

		}

		if ( at === end || isSpace( bytes[ at ] ) ) {

			_next = at;

			return negative ? - value : value;

		}

	}

	return parseInt( readToken( bytes, start, end ) );

}

// Reads the token from the byte at like parseFloat(). Decimal numbers of up to 15 digits and a power of ten that is exact, are
// one multiplication or division of two exact numbers, which is the number that parseFloat() finds. Everything else is read by it.

function readFloat( bytes, at, end ) {

	const start = at;

	let negative = false;
	let mantissa = 0;
	let digits = 0;
	let exponent = 0;
	let any = false;

	if ( bytes[ at ] === 45 || bytes[ at ] === 43 ) {

		negative = bytes[ at ] === 45;
		at ++;

	}

	for ( ; at < end && bytes[ at ] >= 48 && bytes[ at ] <= 57; at ++ ) {

		mantissa = mantissa * 10 + bytes[ at ] - 48;
		if ( mantissa !== 0 ) digits ++;
		any = true;

	}

	if ( at < end && bytes[ at ] === 46 ) {

		for ( at ++; at < end && bytes[ at ] >= 48 && bytes[ at ] <= 57; at ++ ) {

			mantissa = mantissa * 10 + bytes[ at ] - 48;
			if ( mantissa !== 0 ) digits ++;
			exponent --;
			any = true;

		}

	}

	if ( any && at < end && ( bytes[ at ] === 101 || bytes[ at ] === 69 ) ) {

		let p = at + 1;
		let power = 0;
		let negativePower = false;

		if ( p < end && ( bytes[ p ] === 45 || bytes[ p ] === 43 ) ) {

			negativePower = bytes[ p ] === 45;
			p ++;

		}

		const first = p;

		for ( ; p < end && p - first < 4 && bytes[ p ] >= 48 && bytes[ p ] <= 57; p ++ ) power = power * 10 + bytes[ p ] - 48;

		// without digits it is no exponent

		if ( p > first ) {

			exponent += negativePower ? - power : power;
			at = p;

		}

	}

	if ( any && digits <= 15 && exponent >= - 22 && exponent <= 22 && ( at === end || isSpace( bytes[ at ] ) ) ) {

		_next = at;

		const value = exponent < 0 ? mantissa / _powers[ - exponent ] : mantissa * _powers[ exponent ];

		return negative ? - value : value;

	}

	return parseFloat( readToken( bytes, start, end ) );

}

export { PCDLoader };
