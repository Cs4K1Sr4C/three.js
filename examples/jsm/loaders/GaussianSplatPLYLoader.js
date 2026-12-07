import {
	FileLoader,
	Loader
} from 'three';

import { PLYLoader } from './PLYLoader.js';
import {
	SH_BAND_COMPONENTS,
	SH_BAND_WORDS,
	createGaussianSplatGeometry,
	createPackedSphericalHarmonicsBand,
	sigmoid,
	writeColorBytesFromSH0,
	writeCovariance
} from '../utils/GaussianSplatUtils.js';

// f_rest component count, indexed by spherical harmonics degree.
const SH_DEGREE_TO_COMPONENTS = [ 0, 9, 24, 45 ];

const GAUSSIAN_SPLAT_PLY_PROPERTY_MAPPING = {
	scale: [ 'scale_0', 'scale_1', 'scale_2' ],
	rotation: [ 'rot_0', 'rot_1', 'rot_2', 'rot_3' ],
	f_dc: [ 'f_dc_0', 'f_dc_1', 'f_dc_2' ],
	opacity: [ 'opacity' ]
};

// Property names a Gaussian splat PLY must declare in its header. Checked
// up front against the header text rather than the parsed geometry, since
// PLYLoader still creates a (garbage-filled) attribute for a custom property
// name that's missing from the file instead of omitting it.
const REQUIRED_PLY_PROPERTIES = [
	'x', 'y', 'z',
	...GAUSSIAN_SPLAT_PLY_PROPERTY_MAPPING.scale,
	...GAUSSIAN_SPLAT_PLY_PROPERTY_MAPPING.rotation,
	...GAUSSIAN_SPLAT_PLY_PROPERTY_MAPPING.f_dc,
	...GAUSSIAN_SPLAT_PLY_PROPERTY_MAPPING.opacity
];

const _headerPattern = /^ply([\s\S]*?)end_header/;
const _propertyPattern = /^property\s+\S+\s+(\S+)\s*$/;
const _restPropertyPattern = /^f_rest_\d+$/;

/**
 * A loader for Gaussian splat PLY files, e.g. as exported by the original
 * GraphDECO/INRIA 3D Gaussian Splatting implementation.
 *
 * PLY itself is a generic format, so the caller would normally have to know
 * the file's spherical harmonics (SH) degree ahead of time to configure
 * `PLYLoader` with the right custom property mapping before parsing. This
 * loader avoids that by scanning the plain-text PLY header for `f_rest_N`
 * properties first, since SH degree maps to a fixed, closed table of
 * `f_rest` counts (0/9/24/45 -> degree 0/1/2/3), and configuring an
 * internal `PLYLoader` accordingly before converting the result into
 * Gaussian splat geometry.
 *
 * ```js
 * const loader = new GaussianSplatPLYLoader();
 * const geometry = await loader.loadAsync( './models/gsplat/point_cloud.ply' );
 * scene.add( new GaussianSplat( geometry ) );
 * ```
 *
 * @augments Loader
 * @three_import import { GaussianSplatPLYLoader } from 'three/addons/loaders/GaussianSplatPLYLoader.js';
 */
class GaussianSplatPLYLoader extends Loader {

	/**
	 * Constructs a new Gaussian splat PLY loader.
	 *
	 * @param {LoadingManager} [manager] - The loading manager.
	 */
	constructor( manager ) {

		super( manager );

	}

	/**
	 * Starts loading from the given URL and passes the loaded Gaussian splat
	 * geometry to the `onLoad()` callback.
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
		loader.setResponseType( 'arraybuffer' );
		loader.setRequestHeader( this.requestHeader );
		loader.setWithCredentials( this.withCredentials );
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
	 * Parses the given Gaussian splat PLY data and returns the resulting
	 * Gaussian splat geometry.
	 *
	 * This scans the PLY header for the file's spherical harmonics degree,
	 * so unlike a plain `PLYLoader`, no prior setup is required.
	 *
	 * @param {ArrayBuffer|string} data - The raw PLY data, as an array buffer or string.
	 * @return {BufferGeometry} The parsed Gaussian splat geometry.
	 */
	parse( data ) {

		const degree = detectSphericalHarmonicsDegree( data );
		const geometry = parseBinaryLittleEndian( data, degree );

		if ( geometry !== null ) return geometry;

		const plyLoader = new PLYLoader( this.manager );
		plyLoader.setCustomPropertyNameMapping( getPropertyMapping( degree ) );

		return convertPLYGeometry( plyLoader.parse( data ) );

	}

}

// Scans the PLY header text for its vertex properties, verifying the
// required Gaussian splat properties are present and mapping the number of
// "f_rest_N" properties found to a spherical harmonics degree. PLY headers
// are always plain ASCII text that fully precedes the vertex data, so this
// can run before the file is parsed by the generic PLYLoader.
function detectSphericalHarmonicsDegree( data ) {

	const headerText = typeof data === 'string' ? data : decodeHeaderText( new Uint8Array( data ) );
	const headerMatch = _headerPattern.exec( headerText );

	if ( headerMatch === null ) {

		throw new Error( 'THREE.GaussianSplatPLYLoader: Missing PLY header.' );

	}

	const propertyNames = new Set();
	let restComponentCount = 0;

	for ( const line of headerMatch[ 1 ].split( /\r\n|\r|\n/ ) ) {

		const propertyMatch = _propertyPattern.exec( line.trim() );

		if ( propertyMatch === null ) continue;

		propertyNames.add( propertyMatch[ 1 ] );

		if ( _restPropertyPattern.test( propertyMatch[ 1 ] ) ) restComponentCount ++;

	}

	if ( REQUIRED_PLY_PROPERTIES.some( name => ! propertyNames.has( name ) ) ) {

		throw new Error( 'THREE.GaussianSplatPLYLoader: PLY file requires position, scale, rotation, f_dc and opacity properties.' );

	}

	const degree = SH_DEGREE_TO_COMPONENTS.indexOf( restComponentCount );

	if ( degree === - 1 ) {

		throw new Error( `THREE.GaussianSplatPLYLoader: Unsupported number of f_rest spherical harmonics coefficients (${ restComponentCount }).` );

	}

	return degree;

}

// Returns the index after the "end_header" marker, or -1 if it isn't found in the first megabyte.
function findHeaderEnd( bytes ) {

	const marker = 'end_header';
	const scanLength = Math.min( bytes.length, 1024 * 1024 );

	for ( let i = 0; i <= scanLength - marker.length; i ++ ) {

		let matches = true;

		for ( let j = 0; j < marker.length; j ++ ) {

			if ( bytes[ i + j ] !== marker.charCodeAt( j ) ) {

				matches = false;
				break;

			}

		}

		if ( matches ) return i + marker.length;

	}

	return - 1;

}

// Decodes only the bytes up to and including "end_header" as text, falling
// back to the full buffer if that marker isn't found, so this doesn't pay
// the cost of decoding the (potentially large) binary vertex data as text.
function decodeHeaderText( bytes ) {

	const headerEnd = findHeaderEnd( bytes );
	const end = headerEnd === - 1 ? bytes.length : headerEnd;

	return new TextDecoder().decode( bytes.subarray( 0, end ) );

}

// Reads the header of a binary_little_endian PLY file with a single
// element, vertex, whose properties are all floats, which is what the
// original implementation writes. Returns null for any other file, which
// is left to PLYLoader.
function readBinaryHeader( data ) {

	const bytes = new Uint8Array( data );
	const headerEnd = findHeaderEnd( bytes );

	if ( headerEnd === - 1 ) return null;

	// PLYLoader takes the line ending after "end_header" to be the one
	// after "ply", and reads the vertices from the wrong byte if they
	// differ. Such a file is left to it.
	const crlf = bytes[ 3 ] === 13 && bytes[ 4 ] === 10;

	if ( crlf ? ( bytes[ headerEnd ] !== 13 || bytes[ headerEnd + 1 ] !== 10 ) : bytes[ headerEnd ] !== 10 ) return null;

	const dataOffset = headerEnd + ( crlf ? 2 : 1 );
	const lines = new TextDecoder().decode( bytes.subarray( 0, headerEnd ) ).split( /\r\n|\n/ );

	// PLYLoader only ends the header at a line that is "end_header", not at
	// one that ends with it, in a comment for example.
	if ( lines[ lines.length - 1 ] !== 'end_header' ) return null;

	const names = new Map();
	let format = null;
	let element = null;
	let stride = 0;

	for ( let i = 1; i < lines.length - 1; i ++ ) {

		const tokens = lines[ i ].trim().split( /\s+/ );

		switch ( tokens[ 0 ] ) {

			case 'format':

				format = tokens[ 1 ];

				break;

			case 'element':

				if ( element !== null ) return null;

				element = { name: tokens[ 1 ], count: parseInt( tokens[ 2 ] ) };

				break;

			case 'property':

				if ( element === null || ( tokens[ 1 ] !== 'float' && tokens[ 1 ] !== 'float32' ) || names.has( tokens[ 2 ] ) ) return null;

				names.set( tokens[ 2 ], stride );
				stride += 4;

				break;

		}

	}

	if ( format !== 'binary_little_endian' || element === null || element.name !== 'vertex' ) return null;

	// A truncated file is left to PLYLoader, which throws.
	if ( Number.isInteger( element.count ) === false || element.count < 1 || bytes.length - dataOffset < element.count * stride ) return null;

	return { count: element.count, names, stride, dataOffset };

}

// Converts the rows of such a file to the geometry convertPLYGeometry()
// makes of the attributes of PLYLoader, without creating them. PLYLoader
// reads every property of every row into an object and then into plain
// arrays, which is slow and takes a lot of memory for a large file.
// Returns null for any other file.
function parseBinaryLittleEndian( data, sphericalHarmonicsDegree ) {

	if ( data instanceof ArrayBuffer === false ) return null;

	const header = readBinaryHeader( data );

	if ( header === null ) return null;

	const { count, names, stride, dataOffset } = header;
	const restNames = Array.from( { length: SH_DEGREE_TO_COMPONENTS[ sphericalHarmonicsDegree ] }, ( _, i ) => `f_rest_${ i }` );
	const offsets = [ ...REQUIRED_PLY_PROPERTIES, ...restNames ].map( ( name ) => names.get( name ) );

	// The f_rest_N properties are counted, not looked up, by the scan of the header.
	if ( offsets.includes( undefined ) ) return null;

	const [ x, y, z, scale0, scale1, scale2, rot0, rot1, rot2, rot3, dc0, dc1, dc2, opacity, ...restOffsets ] = offsets;

	const centers = new Float32Array( count * 3 );
	const covariances = new Float32Array( count * 6 );
	const colors = new Uint8ClampedArray( count * 4 );
	const sphericalHarmonics = {};
	const bands = [];

	// The f_rest properties hold the coefficients of the red channel, then
	// those of the green channel, then those of the blue channel.
	const restStride = restOffsets.length / 3;

	for ( let degree = 1; degree <= sphericalHarmonicsDegree; degree ++ ) {

		const bandOffset = degree === 1 ? 0 : degree === 2 ? 3 : 8;
		const sources = new Int32Array( SH_BAND_COMPONENTS[ degree ] );

		for ( let j = 0; j < sources.length; j ++ ) {

			sources[ j ] = restOffsets[ bandOffset + Math.floor( j / 3 ) + ( j % 3 ) * restStride ];

		}

		const band = createPackedSphericalHarmonicsBand( count, degree );

		sphericalHarmonics[ `sh${ degree }` ] = band.packed;
		bands.push( { sources, bytes: band.bytes, byteStride: SH_BAND_WORDS[ degree ] * 4 } );

	}

	const view = new DataView( data );

	for ( let i = 0, row = dataOffset; i < count; i ++, row += stride ) {

		const i3 = i * 3;
		centers[ i3 ] = view.getFloat32( row + x, true );
		centers[ i3 + 1 ] = view.getFloat32( row + y, true );
		centers[ i3 + 2 ] = view.getFloat32( row + z, true );

		const sx = Math.exp( view.getFloat32( row + scale0, true ) );
		const sy = Math.exp( view.getFloat32( row + scale1, true ) );
		const sz = Math.exp( view.getFloat32( row + scale2, true ) );

		// GraphDECO/INRIA PLY stores quaternions as rot_0=w, rot_1=x, rot_2=y, rot_3=z.
		const qw = view.getFloat32( row + rot0, true );
		const qx = view.getFloat32( row + rot1, true );
		const qy = view.getFloat32( row + rot2, true );
		const qz = view.getFloat32( row + rot3, true );

		writeCovariance( covariances, i * 6, sx, sy, sz, qx, qy, qz, qw );
		writeColorBytesFromSH0(
			colors,
			i * 4,
			view.getFloat32( row + dc0, true ),
			view.getFloat32( row + dc1, true ),
			view.getFloat32( row + dc2, true ),
			sigmoid( view.getFloat32( row + opacity, true ) )
		);

		for ( let b = 0; b < bands.length; b ++ ) {

			const { sources, bytes, byteStride } = bands[ b ];
			const targetOffset = i * byteStride;

			for ( let j = 0; j < sources.length; j ++ ) {

				bytes[ targetOffset + j ] = view.getFloat32( row + sources[ j ], true ) * 128 + 128;

			}

		}

	}

	return createGaussianSplatGeometry( centers, covariances, colors, sphericalHarmonics );

}

// Builds the PLYLoader custom-property mapping for a given SH degree,
// grouping the raw "f_rest_N" scalar properties into one combined
// "f_rest" attribute when the degree calls for it.
function getPropertyMapping( sphericalHarmonicsDegree ) {

	const restComponentCount = SH_DEGREE_TO_COMPONENTS[ sphericalHarmonicsDegree ];

	const mapping = {
		scale: GAUSSIAN_SPLAT_PLY_PROPERTY_MAPPING.scale,
		rotation: GAUSSIAN_SPLAT_PLY_PROPERTY_MAPPING.rotation,
		f_dc: GAUSSIAN_SPLAT_PLY_PROPERTY_MAPPING.f_dc,
		opacity: GAUSSIAN_SPLAT_PLY_PROPERTY_MAPPING.opacity
	};

	if ( restComponentCount > 0 ) {

		mapping.f_rest = Array.from( { length: restComponentCount }, ( _, i ) => `f_rest_${ i }` );

	}

	return mapping;

}

// Converts the generic PLYLoader output - using the Gaussian splat custom
// property mapping above - into Gaussian splat geometry.
function convertPLYGeometry( geometry ) {

	const position = geometry.getAttribute( 'position' );
	const scale = geometry.getAttribute( 'scale' );
	const rotation = geometry.getAttribute( 'rotation' );
	const sh0 = geometry.getAttribute( 'f_dc' );
	const shRest = geometry.getAttribute( 'f_rest' );
	const opacity = geometry.getAttribute( 'opacity' );

	if ( position === undefined || scale === undefined || rotation === undefined || sh0 === undefined || opacity === undefined ) {

		throw new Error( 'THREE.GaussianSplatPLYLoader: PLY file requires position, scale, rotation, f_dc and opacity properties.' );

	}

	const count = position.count;

	if ( position.itemSize !== 3 || scale.itemSize !== 3 || rotation.itemSize !== 4 || sh0.itemSize !== 3 || opacity.itemSize !== 1 ) {

		throw new Error( 'THREE.GaussianSplatPLYLoader: Invalid Gaussian splat PLY property itemSize.' );

	}

	if ( scale.count !== count || rotation.count !== count || sh0.count !== count || opacity.count !== count ) {

		throw new Error( 'THREE.GaussianSplatPLYLoader: Gaussian splat PLY property counts must match position.' );

	}

	const centers = new Float32Array( count * 3 );
	const covariances = new Float32Array( count * 6 );
	const colors = new Uint8ClampedArray( count * 4 );
	const sphericalHarmonicsDegree = getRestSphericalHarmonicsDegree( shRest );
	const sphericalHarmonics = {};
	const sphericalHarmonicsBytes = {};

	for ( let degree = 1; degree <= sphericalHarmonicsDegree; degree ++ ) {

		const band = createPackedSphericalHarmonicsBand( count, degree );
		sphericalHarmonics[ `sh${ degree }` ] = band.packed;
		sphericalHarmonicsBytes[ `sh${ degree }` ] = band.bytes;

	}

	for ( let i = 0; i < count; i ++ ) {

		const i3 = i * 3;
		centers[ i3 ] = position.getX( i );
		centers[ i3 + 1 ] = position.getY( i );
		centers[ i3 + 2 ] = position.getZ( i );

		const sx = Math.exp( scale.getX( i ) );
		const sy = Math.exp( scale.getY( i ) );
		const sz = Math.exp( scale.getZ( i ) );

		// GraphDECO/INRIA PLY stores quaternions as rot_0=w, rot_1=x, rot_2=y, rot_3=z.
		const qw = rotation.getX( i );
		const qx = rotation.getY( i );
		const qy = rotation.getZ( i );
		const qz = rotation.getW( i );

		writeCovariance( covariances, i * 6, sx, sy, sz, qx, qy, qz, qw );
		writeColorBytesFromSH0(
			colors,
			i * 4,
			sh0.getX( i ),
			sh0.getY( i ),
			sh0.getZ( i ),
			sigmoid( opacity.getX( i ) )
		);

		if ( sphericalHarmonicsDegree > 0 ) {

			writeSphericalHarmonicsFromRest( sphericalHarmonicsBytes, i, shRest );

		}

	}

	return createGaussianSplatGeometry( centers, covariances, colors, sphericalHarmonics );

}

function getRestSphericalHarmonicsDegree( shRest ) {

	if ( shRest === undefined ) return 0;

	const degree = SH_DEGREE_TO_COMPONENTS.indexOf( shRest.itemSize );

	if ( degree === - 1 ) {

		throw new Error( 'THREE.GaussianSplatPLYLoader: Unsupported number of f_rest spherical harmonics coefficients.' );

	}

	return degree;

}

function writeSphericalHarmonicsFromRest( sphericalHarmonicsBytes, index, shRest ) {

	const stride = shRest.itemSize / 3;
	const source = shRest.array;
	const sourceOffset = index * shRest.itemSize;

	for ( let degree = 1; degree <= 3; degree ++ ) {

		const target = sphericalHarmonicsBytes[ `sh${ degree }` ];

		if ( target === undefined ) break;

		const bandOffset = degree === 1 ? 0 : degree === 2 ? 3 : 8;
		const byteStride = SH_BAND_WORDS[ degree ] * 4;
		const targetOffset = index * byteStride;

		for ( let j = 0; j < SH_BAND_COMPONENTS[ degree ]; j ++ ) {

			const coefficient = Math.floor( j / 3 );
			const channel = j % 3;
			target[ targetOffset + j ] = source[ sourceOffset + bandOffset + coefficient + channel * stride ] * 128 + 128;

		}

	}

}

export { GaussianSplatPLYLoader };
