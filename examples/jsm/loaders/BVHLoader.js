import {
	AnimationClip,
	Bone,
	FileLoader,
	Loader,
	Quaternion,
	QuaternionKeyframeTrack,
	Skeleton,
	Vector3,
	VectorKeyframeTrack
} from 'three';

/**
 * A loader for the BVH format.
 *
 * Imports BVH files and outputs a single {@link Skeleton} and {@link AnimationClip}.
 * The loader only supports BVH files containing a single root right now.
 *
 * ```js
 * const loader = new BVHLoader();
 * const result = await loader.loadAsync( 'models/bvh/pirouette.bvh' );
 *
 * // visualize skeleton
 * const skeletonHelper = new THREE.SkeletonHelper( result.skeleton.bones[ 0 ] );
 * scene.add( result.skeleton.bones[ 0 ] );
 * scene.add( skeletonHelper );
 *
 * // play animation clip
 * mixer = new THREE.AnimationMixer( result.skeleton.bones[ 0 ] );
 * mixer.clipAction( result.clip ).play();
 * ```
 *
 * @augments Loader
 * @three_import import { BVHLoader } from 'three/addons/loaders/BVHLoader.js';
 */
class BVHLoader extends Loader {

	/**
	 * Constructs a new BVH loader.
	 *
	 * @param {LoadingManager} [manager] - The loading manager.
	 */
	constructor( manager ) {

		super( manager );

		/**
		 * Whether to animate bone positions or not.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.animateBonePositions = true;

		/**
		 * Whether to animate bone rotations or not.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.animateBoneRotations = true;

	}

	/**
	 * Starts loading from the given URL and passes the loaded BVH asset
	 * to the `onLoad()` callback.
	 *
	 * @param {string} url - The path/URL of the file to be loaded. This can also be a data URI.
	 * @param {function({skeleton:Skeleton,clip:AnimationClip})} onLoad - Executed when the loading process has been finished.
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
	 * Parses the given BVH data and returns the resulting data.
	 *
	 * @param {string} text - The raw BVH data as a string.
	 * @return {{skeleton:Skeleton,clip:AnimationClip}} An object representing the parsed asset.
	 */
	parse( text ) {

		// reads the lines of a BVH file, lines.at is the start of the next one in lines.text,
		// and outputs a skeleton structure including motion data

		// returns thee root node:
		// { name: '', channels: [], children: [] }
		function readBvh( lines ) {

			// read model structure

			if ( nextLine( lines ) !== 'HIERARCHY' ) {

				console.error( 'THREE.BVHLoader: HIERARCHY expected.' );

			}

			const list = []; // collects flat array of all bones
			readNode( lines, nextLine( lines ), list );

			// read motion data

			if ( nextLine( lines ) !== 'MOTION' ) {

				console.error( 'THREE.BVHLoader: MOTION expected.' );

			}

			// number of frames

			let tokens = nextLine( lines ).split( /[\s]+/ );
			const numFrames = parseInt( tokens[ 1 ] );

			if ( isNaN( numFrames ) ) {

				console.error( 'THREE.BVHLoader: Failed to read number of frames.' );

			}

			// frame time

			tokens = nextLine( lines ).split( /[\s]+/ );
			const frameTime = parseFloat( tokens[ 2 ] );

			if ( isNaN( frameTime ) ) {

				console.error( 'THREE.BVHLoader: Failed to read frame time.' );

			}

			// read frame data line by line

			readFrames( lines, numFrames, frameTime, list );

			return list;

		}

		/*
			Reads the frames. The values of a frame are on one line, in the order of the channels of the bones
			in the hierarchy. The position and the rotation of each bone are written to bone.positions
			(3 values for each frame) and bone.rotations (4 values for each frame), the time of each frame
			to bone.times.

			- lines: the lines of the file, the first frame is the next line that is not empty.
			- numFrames: the number of frames.
			- frameTime: the time between two frames.
			- list: the flat list of all nodes, in the order of the file.
		*/
		function readFrames( lines, numFrames, frameTime, list ) {

			const text = lines.text;

			const bones = [];
			const codes = [];

			// the number of values in a frame

			let needed = 0;

			for ( let i = 0; i < list.length; i ++ ) {

				const bone = list[ i ];

				// end sites have no motion data

				if ( bone.type === 'ENDSITE' ) continue;

				const boneCodes = [];

				for ( let j = 0; j < bone.channels.length; j ++ ) {

					const code = getChannelCode( bone.channels[ j ] );

					if ( code >= 0 ) needed ++;

					boneCodes.push( code );

				}

				bones.push( bone );
				codes.push( boneCodes );

			}

			// the header can say more frames than there are: a frame has at least a character for each of its values

			const frames = Math.max( 0, Math.min( numFrames, Math.floor( ( text.length - lines.at ) / Math.max( needed, 1 ) ) ) );

			const times = new Float32Array( frames );
			const values = new Float64Array( needed );

			for ( let i = 0; i < bones.length; i ++ ) {

				bones[ i ].times = times;
				bones[ i ].positions = new Float32Array( frames * 3 );
				bones[ i ].rotations = new Float32Array( frames * 4 );

			}

			for ( let i = 0; i < numFrames; i ++ ) {

				lines.at = readValues( text, lines.at, values, needed );

				times[ i ] = i * frameTime;

				let k = 0;

				for ( let j = 0; j < bones.length; j ++ ) {

					const bone = bones[ j ];
					const boneCodes = codes[ j ];

					let x = 0, y = 0, z = 0;

					_rotation.set( 0, 0, 0, 1 );

					// parse values for each channel in node

					for ( let c = 0; c < boneCodes.length; c ++ ) {

						switch ( boneCodes[ c ] ) {

							case 0:
								x = values[ k ++ ];
								break;
							case 1:
								y = values[ k ++ ];
								break;
							case 2:
								z = values[ k ++ ];
								break;
							case 3:
								_quat.setFromAxisAngle( _vx, values[ k ++ ] * Math.PI / 180 );
								_rotation.multiply( _quat );
								break;
							case 4:
								_quat.setFromAxisAngle( _vy, values[ k ++ ] * Math.PI / 180 );
								_rotation.multiply( _quat );
								break;
							case 5:
								_quat.setFromAxisAngle( _vz, values[ k ++ ] * Math.PI / 180 );
								_rotation.multiply( _quat );
								break;
							default:
								console.warn( 'THREE.BVHLoader: Invalid channel type.' );

						}

					}

					// the animation system animates the position property,
					// so we have to add the joint offset to all values

					const positions = bone.positions;
					const rotations = bone.rotations;

					positions[ i * 3 ] = x + bone.offset.x;
					positions[ i * 3 + 1 ] = y + bone.offset.y;
					positions[ i * 3 + 2 ] = z + bone.offset.z;

					rotations[ i * 4 ] = _rotation.x;
					rotations[ i * 4 + 1 ] = _rotation.y;
					rotations[ i * 4 + 2 ] = _rotation.z;
					rotations[ i * 4 + 3 ] = _rotation.w;

				}

			}

		}

		/*
		 Recursively parses the HIERARCHY section of the BVH file

		 - lines: all lines of the file. lines are consumed as we go along.
		 - firstline: line containing the node type and name e.g. 'JOINT hip'
		 - list: collects a flat list of nodes

		 returns: a BVH node including children
		*/
		function readNode( lines, firstline, list ) {

			const node = { name: '', type: '', times: null, positions: null, rotations: null };
			list.push( node );

			// parse node type and name

			let tokens = firstline.split( /[\s]+/ );

			if ( tokens[ 0 ].toUpperCase() === 'END' && tokens[ 1 ].toUpperCase() === 'SITE' ) {

				node.type = 'ENDSITE';
				node.name = 'ENDSITE'; // bvh end sites have no name

			} else {

				node.name = tokens[ 1 ];
				node.type = tokens[ 0 ].toUpperCase();

			}

			if ( nextLine( lines ) !== '{' ) {

				console.error( 'THREE.BVHLoader: Expected opening { after type & name' );

			}

			// parse OFFSET

			tokens = nextLine( lines ).split( /[\s]+/ );

			if ( tokens[ 0 ] !== 'OFFSET' ) {

				console.error( 'THREE.BVHLoader: Expected OFFSET but got: ' + tokens[ 0 ] );

			}

			if ( tokens.length !== 4 ) {

				console.error( 'THREE.BVHLoader: Invalid number of values for OFFSET.' );

			}

			const offset = new Vector3(
				parseFloat( tokens[ 1 ] ),
				parseFloat( tokens[ 2 ] ),
				parseFloat( tokens[ 3 ] )
			);

			if ( isNaN( offset.x ) || isNaN( offset.y ) || isNaN( offset.z ) ) {

				console.error( 'THREE.BVHLoader: Invalid values of OFFSET.' );

			}

			node.offset = offset;

			// parse CHANNELS definitions

			if ( node.type !== 'ENDSITE' ) {

				tokens = nextLine( lines ).split( /[\s]+/ );

				if ( tokens[ 0 ] !== 'CHANNELS' ) {

					console.error( 'THREE.BVHLoader: Expected CHANNELS definition.' );

				}

				const numChannels = parseInt( tokens[ 1 ] );
				node.channels = tokens.splice( 2, numChannels );
				node.children = [];

			}

			// read children

			while ( true ) {

				const line = nextLine( lines );

				if ( line === '}' ) {

					return node;

				} else {

					node.children.push( readNode( lines, line, list ) );

				}

			}

		}

		/*
			recursively converts the internal bvh node structure to a Bone hierarchy

			source: the bvh root node
			list: pass an empty array, collects a flat list of all converted THREE.Bones

			returns the root Bone
		*/
		function toTHREEBone( source, list ) {

			const bone = new Bone();
			list.push( bone );

			bone.position.add( source.offset );
			bone.name = source.name;

			if ( source.type !== 'ENDSITE' ) {

				for ( let i = 0; i < source.children.length; i ++ ) {

					bone.add( toTHREEBone( source.children[ i ], list ) );

				}

			}

			return bone;

		}

		/*
			builds an AnimationClip from the keyframe data saved in each bone.

			bone: bvh root node

			returns: an AnimationClip containing position and quaternion tracks
		*/
		function toTHREEAnimation( bones ) {

			const tracks = [];

			// create a position and quaternion animation track for each node

			for ( let i = 0; i < bones.length; i ++ ) {

				const bone = bones[ i ];

				if ( bone.type === 'ENDSITE' )
					continue;

				if ( scope.animateBonePositions ) {

					tracks.push( new VectorKeyframeTrack( bone.name + '.position', bone.times.slice(), bone.positions ) );

				}

				if ( scope.animateBoneRotations ) {

					tracks.push( new QuaternionKeyframeTrack( bone.name + '.quaternion', bone.times.slice(), bone.rotations ) );

				}

			}

			return new AnimationClip( 'animation', - 1, tracks );

		}

		/*
			returns the next non-empty line, the lines end at a return or a line feed
		*/
		function nextLine( lines ) {

			const text = lines.text;
			const length = text.length;

			let at = lines.at;

			// skip empty lines
			while ( at < length ) {

				let end = at;

				while ( end < length && text.charCodeAt( end ) !== 10 && text.charCodeAt( end ) !== 13 ) end ++;

				const line = text.substring( at, end ).trim();

				at = end + 1;

				if ( line.length > 0 ) {

					lines.at = at;

					return line;

				}

			}

			throw new TypeError( 'THREE.BVHLoader: Unexpected end of the data.' );

		}

		const scope = this;

		const lines = { text: text, at: 0 };

		const bones = readBvh( lines );

		const threeBones = [];
		toTHREEBone( bones[ 0 ], threeBones );

		const threeClip = toTHREEAnimation( bones );

		return {
			skeleton: new Skeleton( threeBones ),
			clip: threeClip
		};

	}

}

const _vx = new Vector3( 1, 0, 0 );
const _vy = new Vector3( 0, 1, 0 );
const _vz = new Vector3( 0, 0, 1 );
const _quat = new Quaternion();
const _rotation = new Quaternion();

function getChannelCode( name ) {

	switch ( name ) {

		case 'Xposition': return 0;
		case 'Yposition': return 1;
		case 'Zposition': return 2;
		case 'Xrotation': return 3;
		case 'Yrotation': return 4;
		case 'Zrotation': return 5;
		default: return - 1;

	}

}

// Reads count numbers from the next line that is not empty, as parseFloat() reads the tokens of the line split on spaces.
// Returns the end of the line.

function readValues( text, at, values, count ) {

	const length = text.length;

	// the spaces before the line and the empty lines

	while ( at < length && isSpace( text.charCodeAt( at ) ) ) at ++;

	if ( at >= length ) throw new TypeError( 'THREE.BVHLoader: Unexpected end of the data.' );

	for ( let i = 0; i < count; i ++ ) {

		if ( i > 0 ) {

			let c = text.charCodeAt( at );

			while ( at < length && c !== 10 && c !== 13 && isSpace( c ) ) c = text.charCodeAt( ++ at );

			if ( at >= length || c === 10 || c === 13 ) throw new TypeError( 'THREE.BVHLoader: Too few values in a frame.' );

		}

		values[ i ] = readFloat( text, at, length );
		at = _next;

	}

	// the rest of the line

	while ( at < length && text.charCodeAt( at ) !== 10 && text.charCodeAt( at ) !== 13 ) at ++;

	return at;

}

function isSpace( c ) {

	if ( c < 128 ) return c === 32 || ( c >= 9 && c <= 13 );

	return c === 0xa0 || c === 0x1680 || ( c >= 0x2000 && c <= 0x200a ) || c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x3000 || c === 0xfeff;

}

const _powers = [ 1, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15, 1e16, 1e17, 1e18, 1e19, 1e20, 1e21, 1e22 ];

// the character after the token that was read last

let _next = 0;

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

export { BVHLoader };
