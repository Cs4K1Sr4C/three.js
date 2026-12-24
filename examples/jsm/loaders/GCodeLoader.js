import {
	BufferGeometry,
	FileLoader,
	Float32BufferAttribute,
	Group,
	LineBasicMaterial,
	LineSegments,
	Loader
} from 'three';

const _powersOfTen = [ 1e0, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15 ];

let _cursor = 0; // the end of the last number that was read

// Reads a plain decimal number ( sign, digits, point, digits ) of at most 15 digits like parseFloat() does and sets
// _cursor behind it, or returns NaN if the token is anything else or does not end with a space, a tab, a comment or
// the end of the line. The value is exact: a mantissa of at most 15 digits and a power of ten up to 1e15 are both
// exact doubles, so a single division gives the correctly rounded value that parseFloat() returns.

function readNumber( text, p, end ) {

	let c = text.charCodeAt( p );

	const negative = ( c === 45 ); // -

	if ( negative === true ) c = text.charCodeAt( ++ p );

	let mantissa = 0;
	let digits = 0;
	let decimals = 0;

	while ( c >= 48 && c <= 57 ) { // 0-9

		mantissa = mantissa * 10 + ( c - 48 );
		digits ++;
		c = text.charCodeAt( ++ p );

	}

	if ( c === 46 ) { // .

		c = text.charCodeAt( ++ p );

		while ( c >= 48 && c <= 57 ) {

			mantissa = mantissa * 10 + ( c - 48 );
			digits ++;
			decimals ++;
			c = text.charCodeAt( ++ p );

		}

	}

	if ( digits === 0 || digits > 15 || ( p < end && c !== 32 && c !== 9 && c !== 59 ) ) return NaN; // space, tab, ;

	_cursor = p;

	const result = decimals === 0 ? mantissa : mantissa / _powersOfTen[ decimals ];

	return negative === true ? - result : result;

}

// Whether the ; at position p starts a comment that the parser removes: it needs a character behind it and ends
// at a CR or a line separator, whatever follows is read as a command again, which is left to the general parser.

function isComment( text, p, end ) {

	if ( p + 1 >= end ) return false;

	for ( let i = p + 1; i < end; i ++ ) {

		const c = text.charCodeAt( i );

		if ( c === 13 || c === 0x2028 || c === 0x2029 ) return false;

	}

	return true;

}

// Reads the line from start to end if it is regular: a command, then arguments like X12.5 that are separated by
// spaces or tabs, and a comment. Returns the command in upper case ( or an empty string if it is not one that is
// handled ) and sets the arguments x, y, z, e and f of G0, G1 and G92, or returns null if anything is unusual, in which
// case the arguments are undefined to the caller.

function scanLine( args, text, start, end ) {

	if ( end > start && text.charCodeAt( end - 1 ) === 13 ) end --; // CR LF

	let p = start;
	let c = text.charCodeAt( p );

	while ( c === 32 || c === 9 ) c = text.charCodeAt( ++ p );

	if ( p >= end ) return '';

	if ( c === 59 ) return isComment( text, p, end ) === true ? '' : null; // ;

	// the command

	const first = p;

	while ( c > 32 && c < 127 && c !== 59 ) c = text.charCodeAt( ++ p );

	if ( p < end ) {

		if ( c === 59 ) {

			if ( isComment( text, p, end ) === false ) return null;

		} else if ( c !== 32 && c !== 9 ) {

			return null;

		}

	}

	const length = p - first;
	const letter = text.charCodeAt( first ) | 32;

	let cmd = '';

	if ( letter === 103 ) { // g

		const c1 = text.charCodeAt( first + 1 );

		if ( length === 2 ) {

			if ( c1 === 48 ) cmd = 'G0';
			else if ( c1 === 49 ) cmd = 'G1';
			else if ( c1 === 50 ) cmd = 'G2';
			else if ( c1 === 51 ) cmd = 'G3';

		} else if ( length === 3 && c1 === 57 ) {

			const c2 = text.charCodeAt( first + 2 );

			if ( c2 === 48 ) cmd = 'G90';
			else if ( c2 === 49 ) cmd = 'G91';
			else if ( c2 === 50 ) cmd = 'G92';

		}

	} else if ( letter === 109 ) { // m

		if ( length === 3 && text.charCodeAt( first + 1 ) === 56 ) {

			const c2 = text.charCodeAt( first + 2 );

			if ( c2 === 50 ) cmd = 'M82';
			else if ( c2 === 51 ) cmd = 'M83';

		}

	}

	if ( cmd !== 'G0' && cmd !== 'G1' && cmd !== 'G92' ) return cmd; // the arguments of the other commands are not used

	// the arguments

	while ( true ) {

		while ( c === 32 || c === 9 ) c = text.charCodeAt( ++ p );

		if ( p >= end ) break;

		if ( c === 59 ) {

			if ( isComment( text, p, end ) === true ) break;

			return null;

		}

		const key = c | 32;

		if ( key === 120 || key === 121 || key === 122 || key === 101 || key === 102 ) { // x y z e f

			const value = readNumber( text, p + 1, end );

			if ( value !== value ) return null;

			p = _cursor;

			if ( key === 120 ) args.x = value;
			else if ( key === 121 ) args.y = value;
			else if ( key === 122 ) args.z = value;
			else if ( key === 101 ) args.e = value;
			else args.f = value;

		} else {

			// the other arguments are not used

			while ( c > 32 && c < 127 && c !== 59 ) c = text.charCodeAt( ++ p );

			if ( p < end && c !== 32 && c !== 9 && c !== 59 ) return null;

		}

		c = text.charCodeAt( p );

	}

	return cmd;

}

/**
 * A loader for the GCode format.
 *
 * GCode files are usually used for 3D printing or CNC applications.
 *
 * ```js
 * const loader = new GCodeLoader();
 * const object = await loader.loadAsync( 'models/gcode/benchy.gcode' );
 * scene.add( object );
 * ```
 *
 * @augments Loader
 * @three_import import { GCodeLoader } from 'three/addons/loaders/GCodeLoader.js';
 */
class GCodeLoader extends Loader {

	/**
	 * Constructs a new GCode loader.
	 *
	 * @param {LoadingManager} [manager] - The loading manager.
	 */
	constructor( manager ) {

		super( manager );

		/**
		 * Whether to split layers or not.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.splitLayer = false;

	}

	/**
	 * Starts loading from the given URL and passes the loaded GCode asset
	 * to the `onLoad()` callback.
	 *
	 * @param {string} url - The path/URL of the file to be loaded. This can also be a data URI.
	 * @param {function(Group)} onLoad - Executed when the loading process has been finished.
	 * @param {onProgressCallback} onProgress - Executed while the loading is in progress.
	 * @param {onErrorCallback} onError - Executed when errors occur.
	 */
	load( url, onLoad, onProgress, onError ) {

		const scope = this;

		const loader = new FileLoader( scope.manager );
		loader.setPriority( scope.priority );
		loader.setCache( scope.cache );
		loader.setPath( scope.path );
		loader.setRequestHeader( scope.requestHeader );
		loader.setWithCredentials( scope.withCredentials );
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
	 * Parses the given GCode data and returns a group with lines.
	 *
	 * @param {string} data - The raw Gcode data as a string.
	 * @return {Group} The parsed GCode asset.
	 */
	parse( data ) {

		const state = { x: 0, y: 0, z: 0, e: 0, f: 0, relative: false, extrusionOverride: false, extrusionRelative: false };
		const args = { x: undefined, y: undefined, z: undefined, e: undefined, f: undefined };
		const layers = [];

		let currentLayer = undefined;

		const pathMaterial = new LineBasicMaterial( { color: 0xFF0000 } );
		pathMaterial.name = 'path';

		const extrudingMaterial = new LineBasicMaterial( { color: 0x00FF00 } );
		extrudingMaterial.name = 'extruded';

		function newLayer( z ) {

			currentLayer = { vertex: [], pathVertex: [], z: z };
			layers.push( currentLayer );

		}

		//Create lie segment between p1 and p2
		function addSegment( x1, y1, z1, x2, y2, z2, extruding ) {

			if ( currentLayer === undefined ) {

				newLayer( z1 );

			}

			if ( extruding ) {

				currentLayer.vertex.push( x1, y1, z1, x2, y2, z2 );

			} else {

				currentLayer.pathVertex.push( x1, y1, z1, x2, y2, z2 );

			}

		}

		function absolute( v1, v2 ) {

			return state.relative ? v1 + v2 : v2;

		}

		function absoluteExtrusion( v1, v2 ) {

			const relative = state.extrusionOverride ? state.extrusionRelative : state.relative;

			return relative ? v1 + v2 : v2;

		}

		for ( let lineStart = 0, lineEnd = 0, l = data.length; lineStart <= l; lineStart = lineEnd + 1 ) {

			lineEnd = data.indexOf( '\n', lineStart );

			if ( lineEnd === - 1 ) lineEnd = l;

			// the regular lines are read directly from the text, the others by the general parser below

			let cmd = scanLine( args, data, lineStart, lineEnd );

			if ( cmd === null ) {

				args.x = args.y = args.z = args.e = args.f = undefined;

				const tokens = data.substring( lineStart, lineEnd ).replace( /;.+/g, '' ).trim().split( /\s+/ );
				cmd = tokens[ 0 ].toUpperCase();

				//Arguments ( only G0, G1 and G92 use them )
				if ( cmd === 'G0' || cmd === 'G1' || cmd === 'G92' ) {

					for ( let i = 1; i < tokens.length; i ++ ) {

						const token = tokens[ i ];

						if ( token[ 0 ] !== undefined ) {

							const key = token[ 0 ].toLowerCase();
							const value = parseFloat( token.substring( 1 ) );

							if ( key === 'x' ) args.x = value;
							else if ( key === 'y' ) args.y = value;
							else if ( key === 'z' ) args.z = value;
							else if ( key === 'e' ) args.e = value;
							else if ( key === 'f' ) args.f = value;

						}

					}

				}

			}

			//Process commands
			//G0/G1 – Linear Movement
			if ( cmd === 'G0' || cmd === 'G1' ) {

				const x = args.x !== undefined ? absolute( state.x, args.x ) : state.x;
				const y = args.y !== undefined ? absolute( state.y, args.y ) : state.y;
				const z = args.z !== undefined ? absolute( state.z, args.z ) : state.z;
				const e = args.e !== undefined ? absoluteExtrusion( state.e, args.e ) : state.e;
				const f = args.f !== undefined ? absolute( state.f, args.f ) : state.f;

				args.x = args.y = args.z = args.e = args.f = undefined;

				//Layer change detection is or made by watching Z, it's made by watching when we extrude at a new Z position
				const extruding = e > state.e;

				if ( extruding ) {

					if ( currentLayer == undefined || z != currentLayer.z ) {

						newLayer( z );

					}

				}

				addSegment( state.x, state.y, state.z, x, y, z, extruding );

				state.x = x;
				state.y = y;
				state.z = z;
				state.e = e;
				state.f = f;

			} else if ( cmd === 'G2' || cmd === 'G3' ) {

				//G2/G3 - Arc Movement ( G2 clock wise and G3 counter clock wise )
				//console.warn( 'THREE.GCodeLoader: Arc command not supported' );

			} else if ( cmd === 'G90' ) {

				//G90: Set to Absolute Positioning
				state.relative = false;

				// reset M82/M83 extrusion override
				state.extrusionOverride = false;

			} else if ( cmd === 'G91' ) {

				//G91: Set to state.relative Positioning
				state.relative = true;

				// reset M82/M83 extrusion override
				state.extrusionOverride = false;

			} else if ( cmd === 'M82' ) {

				//M82: Override G91 and put the E axis into absolute mode independent of the other axes
				state.extrusionOverride = true;
				state.extrusionRelative = false;

			} else if ( cmd === 'M83' ) {

				//M83: Overrides G90 and put the E axis into relative mode independent of the other axes
				state.extrusionOverride = true;
				state.extrusionRelative = true;

			} else if ( cmd === 'G92' ) {

				//G92: Set Position
				const line = state;
				line.x = args.x !== undefined ? args.x : line.x;
				line.y = args.y !== undefined ? args.y : line.y;
				line.z = args.z !== undefined ? args.z : line.z;
				line.e = args.e !== undefined ? args.e : line.e;

				args.x = args.y = args.z = args.e = args.f = undefined;

			} else {

				//console.warn( 'THREE.GCodeLoader: Command not supported:' + cmd );

			}

		}

		function addObject( vertex, extruding, i ) {

			const geometry = new BufferGeometry();
			geometry.setAttribute( 'position', new Float32BufferAttribute( vertex, 3 ) );
			const segments = new LineSegments( geometry, extruding ? extrudingMaterial : pathMaterial );
			segments.name = 'layer' + i;
			object.add( segments );

		}

		const object = new Group();
		object.name = 'gcode';

		if ( this.splitLayer ) {

			for ( let i = 0; i < layers.length; i ++ ) {

				const layer = layers[ i ];
				addObject( layer.vertex, true, i );
				addObject( layer.pathVertex, false, i );

			}

		} else {

			const vertex = [],
				pathVertex = [];

			for ( let i = 0; i < layers.length; i ++ ) {

				const layer = layers[ i ];
				const layerVertex = layer.vertex;
				const layerPathVertex = layer.pathVertex;

				for ( let j = 0; j < layerVertex.length; j ++ ) {

					vertex.push( layerVertex[ j ] );

				}

				for ( let j = 0; j < layerPathVertex.length; j ++ ) {

					pathVertex.push( layerPathVertex[ j ] );

				}

			}

			addObject( vertex, true, layers.length );
			addObject( pathVertex, false, layers.length );

		}

		object.rotation.set( - Math.PI / 2, 0, 0 );

		return object;

	}

}

export { GCodeLoader };
