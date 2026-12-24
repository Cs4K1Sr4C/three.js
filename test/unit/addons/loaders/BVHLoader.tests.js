import { AnimationClip, Bone, Quaternion, QuaternionKeyframeTrack, Skeleton, Vector3, VectorKeyframeTrack } from 'three';
import { BVHLoader } from '../../../../examples/jsm/loaders/BVHLoader.js';

function createRandom( seed ) {

	let a = seed;

	return function () {

		a = a + 0x6D2B79F5 | 0;
		let t = Math.imul( a ^ a >>> 15, 1 | a );
		t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// The parse() of the loader as it was before the frames were scanned: the lines are split on returns and line feeds and trimmed, the tokens are split
// on spaces and read by parseFloat(), a keyframe with a vector and a quaternion is made for each bone and frame, and the tracks are made of plain
// arrays. It is the specification of the format for the files that the tests below do not calculate by hand.

function reference( text, animateBonePositions = true, animateBoneRotations = true ) {

	function readBvh( lines ) {

		if ( nextLine( lines ) !== 'HIERARCHY' ) {

			console.error( 'THREE.BVHLoader: HIERARCHY expected.' );

		}

		const list = [];
		const root = readNode( lines, nextLine( lines ), list );

		if ( nextLine( lines ) !== 'MOTION' ) {

			console.error( 'THREE.BVHLoader: MOTION expected.' );

		}

		let tokens = nextLine( lines ).split( /[\s]+/ );
		const numFrames = parseInt( tokens[ 1 ] );

		if ( isNaN( numFrames ) ) {

			console.error( 'THREE.BVHLoader: Failed to read number of frames.' );

		}

		tokens = nextLine( lines ).split( /[\s]+/ );
		const frameTime = parseFloat( tokens[ 2 ] );

		if ( isNaN( frameTime ) ) {

			console.error( 'THREE.BVHLoader: Failed to read frame time.' );

		}

		for ( let i = 0; i < numFrames; i ++ ) {

			tokens = nextLine( lines ).split( /[\s]+/ );
			readFrameData( tokens, i * frameTime, root );

		}

		return list;

	}

	function readFrameData( data, frameTime, bone ) {

		if ( bone.type === 'ENDSITE' ) return;

		const keyframe = {
			time: frameTime,
			position: new Vector3(),
			rotation: new Quaternion()
		};

		bone.frames.push( keyframe );

		const quat = new Quaternion();

		const vx = new Vector3( 1, 0, 0 );
		const vy = new Vector3( 0, 1, 0 );
		const vz = new Vector3( 0, 0, 1 );

		for ( let i = 0; i < bone.channels.length; i ++ ) {

			switch ( bone.channels[ i ] ) {

				case 'Xposition':
					keyframe.position.x = parseFloat( data.shift().trim() );
					break;
				case 'Yposition':
					keyframe.position.y = parseFloat( data.shift().trim() );
					break;
				case 'Zposition':
					keyframe.position.z = parseFloat( data.shift().trim() );
					break;
				case 'Xrotation':
					quat.setFromAxisAngle( vx, parseFloat( data.shift().trim() ) * Math.PI / 180 );
					keyframe.rotation.multiply( quat );
					break;
				case 'Yrotation':
					quat.setFromAxisAngle( vy, parseFloat( data.shift().trim() ) * Math.PI / 180 );
					keyframe.rotation.multiply( quat );
					break;
				case 'Zrotation':
					quat.setFromAxisAngle( vz, parseFloat( data.shift().trim() ) * Math.PI / 180 );
					keyframe.rotation.multiply( quat );
					break;
				default:
					console.warn( 'THREE.BVHLoader: Invalid channel type.' );

			}

		}

		for ( let i = 0; i < bone.children.length; i ++ ) {

			readFrameData( data, frameTime, bone.children[ i ] );

		}

	}

	function readNode( lines, firstline, list ) {

		const node = { name: '', type: '', frames: [] };
		list.push( node );

		let tokens = firstline.split( /[\s]+/ );

		if ( tokens[ 0 ].toUpperCase() === 'END' && tokens[ 1 ].toUpperCase() === 'SITE' ) {

			node.type = 'ENDSITE';
			node.name = 'ENDSITE';

		} else {

			node.name = tokens[ 1 ];
			node.type = tokens[ 0 ].toUpperCase();

		}

		if ( nextLine( lines ) !== '{' ) {

			console.error( 'THREE.BVHLoader: Expected opening { after type & name' );

		}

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

		if ( node.type !== 'ENDSITE' ) {

			tokens = nextLine( lines ).split( /[\s]+/ );

			if ( tokens[ 0 ] !== 'CHANNELS' ) {

				console.error( 'THREE.BVHLoader: Expected CHANNELS definition.' );

			}

			const numChannels = parseInt( tokens[ 1 ] );
			node.channels = tokens.splice( 2, numChannels );
			node.children = [];

		}

		while ( true ) {

			const line = nextLine( lines );

			if ( line === '}' ) {

				return node;

			} else {

				node.children.push( readNode( lines, line, list ) );

			}

		}

	}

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

	function toTHREEAnimation( bones ) {

		const tracks = [];

		for ( let i = 0; i < bones.length; i ++ ) {

			const bone = bones[ i ];

			if ( bone.type === 'ENDSITE' )
				continue;

			const times = [];
			const positions = [];
			const rotations = [];

			for ( let j = 0; j < bone.frames.length; j ++ ) {

				const frame = bone.frames[ j ];

				times.push( frame.time );

				positions.push( frame.position.x + bone.offset.x );
				positions.push( frame.position.y + bone.offset.y );
				positions.push( frame.position.z + bone.offset.z );

				rotations.push( frame.rotation.x );
				rotations.push( frame.rotation.y );
				rotations.push( frame.rotation.z );
				rotations.push( frame.rotation.w );

			}

			if ( animateBonePositions ) {

				tracks.push( new VectorKeyframeTrack( bone.name + '.position', times, positions ) );

			}

			if ( animateBoneRotations ) {

				tracks.push( new QuaternionKeyframeTrack( bone.name + '.quaternion', times, rotations ) );

			}

		}

		return new AnimationClip( 'animation', - 1, tracks );

	}

	function nextLine( lines ) {

		let line;

		while ( ( line = lines.shift().trim() ).length === 0 ) { }

		return line;

	}

	const lines = text.split( /[\r\n]+/g );

	const bones = readBvh( lines );

	const threeBones = [];
	toTHREEBone( bones[ 0 ], threeBones );

	const threeClip = toTHREEAnimation( bones );

	return {
		skeleton: new Skeleton( threeBones ),
		clip: threeClip
	};

}

// The first difference between two results of parse(), or null when they are the same: the bones, and the tracks with the values compared by
// Object.is() (NaN is equal to NaN, the sign of a zero counts) and the arrays that have a buffer of their own size.

function describeDifference( actual, wanted ) {

	const actualBones = actual.skeleton.bones;
	const wantedBones = wanted.skeleton.bones;

	if ( actualBones.length !== wantedBones.length ) return 'bones ' + actualBones.length + ' instead of ' + wantedBones.length;

	for ( let i = 0; i < wantedBones.length; i ++ ) {

		const a = actualBones[ i ];
		const b = wantedBones[ i ];

		if ( a.name !== b.name ) return 'name of bone ' + i + ': ' + a.name + ' instead of ' + b.name;
		if ( a.parent === null ? b.parent !== null : actualBones.indexOf( a.parent ) !== wantedBones.indexOf( b.parent ) ) return 'parent of bone ' + i;
		if ( a.children.length !== b.children.length ) return 'children of bone ' + i;

		for ( const key of [ 'x', 'y', 'z' ] ) {

			if ( ! Object.is( a.position[ key ], b.position[ key ] ) ) return 'position.' + key + ' of bone ' + i + ': ' + a.position[ key ] + ' instead of ' + b.position[ key ];

		}

	}

	if ( actual.clip.name !== wanted.clip.name ) return 'name of the clip';
	if ( ! Object.is( actual.clip.duration, wanted.clip.duration ) ) return 'duration ' + actual.clip.duration + ' instead of ' + wanted.clip.duration;
	if ( actual.clip.tracks.length !== wanted.clip.tracks.length ) return 'tracks ' + actual.clip.tracks.length + ' instead of ' + wanted.clip.tracks.length;

	for ( let i = 0; i < wanted.clip.tracks.length; i ++ ) {

		const a = actual.clip.tracks[ i ];
		const b = wanted.clip.tracks[ i ];

		if ( a.name !== b.name ) return 'name of track ' + i + ': ' + a.name + ' instead of ' + b.name;
		if ( a.constructor !== b.constructor ) return 'class of track ' + i;
		if ( a.times.constructor !== b.times.constructor || a.values.constructor !== b.values.constructor ) return 'array classes of track ' + i;
		if ( a.times.length !== b.times.length ) return 'times of track ' + i + ': ' + a.times.length + ' instead of ' + b.times.length;
		if ( a.values.length !== b.values.length ) return 'values of track ' + i + ': ' + a.values.length + ' instead of ' + b.values.length;
		if ( a.times.byteOffset !== 0 || a.times.buffer.byteLength !== a.times.byteLength ) return 'times of track ' + i + ' are not the whole buffer';
		if ( a.values.byteOffset !== 0 || a.values.buffer.byteLength !== a.values.byteLength ) return 'values of track ' + i + ' are not the whole buffer';
		if ( a.getInterpolation() !== b.getInterpolation() ) return 'interpolation of track ' + i;

		for ( let j = 0; j < b.times.length; j ++ ) {

			if ( ! Object.is( a.times[ j ], b.times[ j ] ) ) return 'time ' + j + ' of track ' + i + ': ' + a.times[ j ] + ' instead of ' + b.times[ j ];

		}

		for ( let j = 0; j < b.values.length; j ++ ) {

			if ( ! Object.is( a.values[ j ], b.values[ j ] ) ) return 'value ' + j + ' of track ' + i + ' (' + a.name + '): ' + a.values[ j ] + ' instead of ' + b.values[ j ];

		}

	}

	return null;

}

// runs fn without the messages of the loader to the console, and returns the messages and the result or the error

function run( fn ) {

	const messages = [];
	const warn = console.warn;
	const error = console.error;

	console.warn = ( ...parameters ) => messages.push( 'warn: ' + parameters.join( ' ' ) );
	console.error = ( ...parameters ) => messages.push( 'error: ' + parameters.join( ' ' ) );

	try {

		return { result: fn(), messages };

	} catch ( e ) {

		return { error: e, messages };

	} finally {

		console.warn = warn;
		console.error = error;

	}

}

// The problem of a text: null when the result of the loader is the one of the reference, or when both throw the same class of error, and the
// messages to the console are the same.

function compareWithReference( text, loader ) {

	const actual = run( () => loader.parse( text ) );
	const wanted = run( () => reference( text, loader.animateBonePositions, loader.animateBoneRotations ) );

	if ( wanted.error !== undefined ) {

		if ( actual.error === undefined ) return 'does not throw a ' + wanted.error.constructor.name;

		return actual.error.constructor === wanted.error.constructor ? null : 'throws a ' + actual.error.constructor.name + ' instead of a ' + wanted.error.constructor.name;

	}

	if ( actual.error !== undefined ) return 'throws ' + actual.error;

	const difference = describeDifference( actual.result, wanted.result );

	if ( difference !== null ) return difference;

	return JSON.stringify( actual.messages ) === JSON.stringify( wanted.messages ) ? null : 'messages ' + JSON.stringify( actual.messages ) + ' instead of ' + JSON.stringify( wanted.messages );

}

function checkReference( assert, text, message, loader = new BVHLoader() ) {

	assert.strictEqual( compareWithReference( text, loader ), null, message );

}

function checkSame( assert, text, other, message ) {

	const loader = new BVHLoader();

	assert.strictEqual( describeDifference( run( () => loader.parse( other ) ).result, run( () => loader.parse( text ) ).result ), null, message );

}

// The root has the channels and the lines of the frames have the values, one more bone with 3 rotations and an end site.

function createText( channels, frames, offset = '1 2 3', kneeChannels = [ 'Zrotation', 'Xrotation', 'Yrotation' ] ) {

	return [
		'HIERARCHY',
		'ROOT hip',
		'{',
		'\tOFFSET ' + offset,
		'\tCHANNELS ' + channels.length + ' ' + channels.join( ' ' ),
		'\tJOINT knee',
		'\t{',
		'\t\tOFFSET 0 -4 0.5',
		'\t\tCHANNELS ' + kneeChannels.length + ' ' + kneeChannels.join( ' ' ),
		'\t\tEnd Site',
		'\t\t{',
		'\t\t\tOFFSET 0 -5 0',
		'\t\t}',
		'\t}',
		'}',
		'MOTION',
		'Frames: ' + frames.length,
		'Frame Time: 0.5',
		...frames,
		''
	].join( '\n' );

}

const CHANNELS = [ 'Xposition', 'Yposition', 'Zposition', 'Zrotation', 'Xrotation', 'Yrotation' ];

const SIMPLE = createText( CHANNELS, [
	'10 20 30 90 0 0 0 0 0',
	'11 21 31 0 90 0 90 0 0',
	'12 22 32 0 0 90 0 0 90'
] );

// A root with 3 position channels and nothing else: the line of the frame has 3 values.

function createSmallText( frame, header = 'Frames: 1' ) {

	return [ 'HIERARCHY', 'ROOT a', '{', 'OFFSET 0 0 0', 'CHANNELS 3 Xposition Yposition Zposition', '}', 'MOTION', header, 'Frame Time: 1', frame ].join( '\n' );

}

// A root with 1 channel (or none), and the lines of the frames as they are.

function createTinyText( channels, frames, header = 'Frames: ' + frames.length ) {

	return [ 'HIERARCHY', 'ROOT a', '{', 'OFFSET 0 0 0', 'CHANNELS ' + channels.length + ' ' + channels.join( ' ' ), '}', 'MOTION', header, 'Frame Time: 1', ...frames ].join( '\n' );

}

// a file with random bones: each one has 3 or 6 channels (or other numbers) in a random order, and each frame has random values

function createRandomText( random, boneCount, frameCount ) {

	const names = [ 'Xposition', 'Yposition', 'Zposition', 'Xrotation', 'Yrotation', 'Zrotation' ];
	const parents = [ - 1 ];
	const channels = [];
	let count = 0;

	for ( let i = 0; i < boneCount; i ++ ) {

		if ( i > 0 ) parents.push( Math.floor( random() * i ) );

		const list = [];
		const length = i === 0 ? 6 : [ 3, 3, 3, 6, 1, 2, 0, 4 ][ Math.floor( random() * 8 ) ];

		for ( let j = 0; j < length; j ++ ) list.push( length === 6 && i === 0 ? names[ j ] : names[ Math.floor( random() * 6 ) ] );

		channels.push( list );
		count += list.length;

	}

	const number = () => ( ( random() - 0.5 ) * Math.pow( 10, Math.floor( random() * 6 ) ) ).toFixed( Math.floor( random() * 7 ) );
	const lines = [ 'HIERARCHY' ];

	function emit( index, indent ) {

		lines.push( indent + ( index === 0 ? 'ROOT' : 'JOINT' ) + ' bone' + index, indent + '{', indent + '\tOFFSET ' + number() + ' ' + number() + ' ' + number() );
		lines.push( indent + '\tCHANNELS ' + channels[ index ].length + ' ' + channels[ index ].join( ' ' ) );

		let children = 0;

		for ( let i = index + 1; i < boneCount; i ++ ) {

			if ( parents[ i ] === index ) {

				emit( i, indent + '\t' );
				children ++;

			}

		}

		if ( children === 0 ) lines.push( indent + '\tEnd Site', indent + '\t{', indent + '\t\tOFFSET ' + number() + ' ' + number() + ' ' + number(), indent + '\t}' );

		lines.push( indent + '}' );

	}

	emit( 0, '' );

	lines.push( 'MOTION', 'Frames: ' + frameCount, 'Frame Time: 0.0333333' );

	for ( let i = 0; i < frameCount; i ++ ) {

		const values = [];

		for ( let j = 0; j < count; j ++ ) values.push( number() );

		lines.push( values.join( ' ' ) );

	}

	return lines.join( '\n' ) + '\n';

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'BVHLoader', () => {

			QUnit.test( 'Instancing', ( assert ) => {

				const loader = new BVHLoader();

				assert.ok( loader, 'Can instantiate a BVHLoader.' );
				assert.strictEqual( loader.animateBonePositions, true, 'The positions are animated.' );
				assert.strictEqual( loader.animateBoneRotations, true, 'The rotations are animated.' );

			} );

			QUnit.test( 'parse() - the skeleton and the clip of a file', ( assert ) => {

				const { skeleton, clip } = new BVHLoader().parse( SIMPLE );
				const [ hip, knee, site ] = skeleton.bones;

				assert.strictEqual( skeleton.bones.length, 3, 'A bone for the root, the joint and the end site.' );
				assert.deepEqual( skeleton.bones.map( ( bone ) => bone.name ), [ 'hip', 'knee', 'ENDSITE' ], 'The names.' );
				assert.ok( hip.parent === null && knee.parent === hip && site.parent === knee, 'The parents.' );
				assert.ok( hip.position.equals( new Vector3( 1, 2, 3 ) ), 'The offset of the root.' );
				assert.ok( knee.position.equals( new Vector3( 0, - 4, 0.5 ) ), 'The offset of the joint.' );
				assert.ok( site.position.equals( new Vector3( 0, - 5, 0 ) ), 'The offset of the end site.' );

				assert.ok( clip instanceof AnimationClip, 'The clip.' );
				assert.strictEqual( clip.name, 'animation', 'The name of the clip.' );
				assert.strictEqual( clip.duration, 1, 'The duration of the clip.' );
				assert.deepEqual( clip.tracks.map( ( track ) => track.name ), [ 'hip.position', 'hip.quaternion', 'knee.position', 'knee.quaternion' ], 'The end site has no track.' );
				assert.ok( clip.tracks[ 0 ] instanceof VectorKeyframeTrack && clip.tracks[ 1 ] instanceof QuaternionKeyframeTrack, 'The classes of the tracks.' );

				for ( const track of clip.tracks ) {

					assert.ok( track.times instanceof Float32Array && track.values instanceof Float32Array, track.name + ': float arrays.' );
					assert.deepEqual( Array.from( track.times ), [ 0, 0.5, 1 ], track.name + ': the times are the frame time times the frame.' );

				}

				checkReference( assert, SIMPLE, 'The result is the one of the reference.' );

			} );

			QUnit.test( 'parse() - the positions are the values of the frames and the offset', ( assert ) => {

				const { clip } = new BVHLoader().parse( SIMPLE );

				assert.deepEqual( Array.from( clip.tracks[ 0 ].values ), [ 11, 22, 33, 12, 23, 34, 13, 24, 35 ], 'The root: the offset (1 2 3) and the values.' );
				assert.deepEqual( Array.from( clip.tracks[ 2 ].values ), [ 0, - 4, 0.5, 0, - 4, 0.5, 0, - 4, 0.5 ], 'The joint has no position channels: the offset.' );

			} );

			QUnit.test( 'parse() - the rotations of the frames', ( assert ) => {

				const { clip } = new BVHLoader().parse( SIMPLE );
				const s = Math.SQRT1_2;

				// the rotation of 90 degrees about an axis is sin( 45 degrees ) in the vector and cos( 45 degrees ) in w

				const wanted = [
					[[ 0, 0, s, s ], [ 0, 0, 0, 1 ]],
					[[ s, 0, 0, s ], [ 0, 0, s, s ]],
					[[ 0, s, 0, s ], [ 0, s, 0, s ]]
				];

				for ( let frame = 0; frame < 3; frame ++ ) {

					for ( let bone = 0; bone < 2; bone ++ ) {

						const values = Array.from( clip.tracks[ bone * 2 + 1 ].values.slice( frame * 4, frame * 4 + 4 ) );
						const error = Math.max( ...values.map( ( value, i ) => Math.abs( value - wanted[ frame ][ bone ][ i ] ) ) );

						assert.ok( error < 1e-6, 'Bone ' + bone + ', frame ' + frame + ': ' + values );

					}

				}

			} );

			QUnit.test( 'parse() - the rotation channels are applied in the order of the channels', ( assert ) => {

				const axes = { Xrotation: new Vector3( 1, 0, 0 ), Yrotation: new Vector3( 0, 1, 0 ), Zrotation: new Vector3( 0, 0, 1 ) };
				const angles = { Xrotation: 30, Yrotation: 40, Zrotation: 50 };

				for ( const order of [[ 'Xrotation', 'Yrotation', 'Zrotation' ], [ 'Zrotation', 'Yrotation', 'Xrotation' ], [ 'Yrotation', 'Zrotation', 'Xrotation' ]] ) {

					const text = createText( order, [ order.map( ( name ) => angles[ name ] ).join( ' ' ) + ' 0 0 0' ] );
					const wanted = new Quaternion();

					for ( const name of order ) wanted.multiply( new Quaternion().setFromAxisAngle( axes[ name ], angles[ name ] * Math.PI / 180 ) );

					const values = new BVHLoader().parse( text ).clip.tracks[ 1 ].values;

					assert.deepEqual( Array.from( values ), [ wanted.x, wanted.y, wanted.z, wanted.w ].map( Math.fround ), order.join( ' ' ) + ': the product of the rotations in this order.' );
					checkReference( assert, text, order.join( ' ' ) );

				}

			} );

			QUnit.test( 'parse() - the position channels in any order, repeated or missing', ( assert ) => {

				// the root has Z and X: Y is the offset

				const { clip } = new BVHLoader().parse( createText( [ 'Zposition', 'Xposition' ], [ '5 7 0 0 0', '6 8 0 0 0' ] ) );

				assert.deepEqual( Array.from( clip.tracks[ 0 ].values ), [ 1 + 7, 2, 3 + 5, 1 + 8, 2, 3 + 6 ], 'Z first, then X.' );

				for ( const channels of [
					[ 'Xposition' ],
					[ 'Yposition', 'Yposition' ],
					[ 'Zposition', 'Yposition', 'Xposition' ],
					[ 'Zrotation', 'Zrotation', 'Xposition' ],
					[ 'Xrotation', 'Xrotation', 'Xrotation', 'Yrotation' ],
					[]
				] ) {

					const values = channels.map( ( name, i ) => 10 + i * 7 + ( name.endsWith( 'rotation' ) ? 5 : 0 ) ).join( ' ' );

					checkReference( assert, createText( channels, [ values + ' 1 2 3', values + ' 4 5 6' ] ), channels.join( ' ' ) + ' (' + channels.length + ' channels)' );

				}

			} );

			QUnit.test( 'parse() - channels with other names have no value and a warning for each frame', ( assert ) => {

				const text = createText( [ 'Xposition', 'Wrotation', 'xposition', 'Zrotation', '' ], [ '10 20 30 40 50 60', '11 21 31 41 51 61' ] );
				const actual = run( () => new BVHLoader().parse( text ) );
				const wanted = run( () => reference( text ) );

				assert.strictEqual( actual.messages.filter( ( message ) => message === 'warn: THREE.BVHLoader: Invalid channel type.' ).length, 4, 'Two channels of a bone in two frames.' );
				assert.strictEqual( describeDifference( actual.result, wanted.result ), null, 'The values are those of the valid channels.' );
				assert.deepEqual( actual.messages, wanted.messages, 'The same messages as the reference.' );

				// the second bone, and names that are nearly the names of a channel

				const second = createText( [ 'Xposition' ], [ '1 2 3 4', '5 6 7 8' ], '1 2 3', [ 'Zrotation', 'Vrotation', 'Yrotation', 'W' ] );
				const secondActual = run( () => new BVHLoader().parse( second ) );

				assert.strictEqual( secondActual.messages.filter( ( message ) => message === 'warn: THREE.BVHLoader: Invalid channel type.' ).length, 4, 'Two channels of the second bone in two frames.' );
				checkReference( assert, second, 'The invalid channels of the second bone.' );

				for ( const name of [ 'xposition', 'XPOSITION', 'Xposition2', 'Xpositions', 'Position', 'XrotationX', 'rotation', 'Zrotation:', 'yrotation', 'ZROTATION', 'Yposition,', 'position' ] ) {

					for ( const channels of [[ name, 'Yposition', 'Zposition' ], [ 'Xposition', name, 'Zposition' ], [ 'Xposition', 'Yposition', name ]] ) {

						checkReference( assert, createText( channels, [ '1 2 3 4 5 6', '7 8 9 10 11 12' ] ), JSON.stringify( name ) + ' in ' + channels.join( ' ' ) );

					}

					checkReference( assert, createText( [ 'Xposition' ], [ '1 2 3 4', '5 6 7 8' ], '1 2 3', [ 'Zrotation', name, 'Yrotation' ] ), JSON.stringify( name ) + ' in the second bone' );

				}

			} );

			QUnit.test( 'parse() - the lines of the file', ( assert ) => {

				const frames = [ '1 2 3 4 5 6 7 8 9', '10 20 30 40 50 60 70 80 90', '0.5 0.25 0.125 0 -0 1e1 -2.5E-1 +3 .5' ];
				const text = createText( CHANNELS, frames );
				const loader = new BVHLoader();

				assert.strictEqual( describeDifference( loader.parse( text ), reference( text ) ), null, 'The text.' );

				const variants = {
					'CRLF': text.replace( /\n/g, '\r\n' ),
					'returns': text.replace( /\n/g, '\r' ),
					'blank lines': text.replace( /\n/g, '\n\n' ),
					'lines of spaces': text.replace( /\n/g, '\n \t \n' ),
					'returns and line feeds': text.replace( /\n/g, '\r\n\r\n\n' ),
					'leading blank lines': '\n\n \n' + text,
					'indented lines': text.replace( /\n/g, '\n    ' ),
					'trailing spaces': text.replace( /\n/g, '  \t\n' ),
					'no end of line': text.trimEnd(),
					'byte order mark': '\ufeff' + text,
					'tabs between the values': text.replace( /(\d) (?=\d|-|\+|\.)/g, '$1\t' ),
					'many spaces between the values': text.replace( /(\d) (?=\d|-|\+|\.)/g, '$1     ' ),
					'spaces of other kinds': text.replace( /(\d) (?=\d|-|\+|\.)/g, '$1\u00a0\u2003\u3000' ),
					'vertical tab and form feed': text.replace( /(\d) (?=\d|-|\+|\.)/g, '$1\v\f' )
				};

				for ( const name in variants ) {

					checkReference( assert, variants[ name ], name );

				}

				for ( const name in variants ) {

					checkSame( assert, text, variants[ name ], name + ': the same as the text.' );

				}

			} );

			QUnit.test( 'parse() - more values in a line than the bones have are ignored', ( assert ) => {

				const text = createText( CHANNELS, [ '1 2 3 4 5 6 7 8 9', '1 2 3 4 5 6 7 8 9 10 11 12', '1 2 3 4 5 6 7 8 9 # 10 11' ] );

				checkSame( assert, createText( CHANNELS, [ '1 2 3 4 5 6 7 8 9', '1 2 3 4 5 6 7 8 9', '1 2 3 4 5 6 7 8 9' ] ), text, 'The values after the last one.' );
				checkReference( assert, text, 'The reference.' );

			} );

			QUnit.test( 'parse() - a line with too few values and a file with too few lines throw a TypeError', ( assert ) => {

				const loader = new BVHLoader();

				for ( const text of [
					createText( CHANNELS, [ '1 2 3 4 5 6 7 8' ] ),
					createText( CHANNELS, [ '1 2 3 4 5 6 7 8 9', '1 2 3 4 5 6 7 8 9', '1 2 3' ] ),
					createText( CHANNELS, [ '1 2 3 4 5 6 7 8 9', '', '  ', '1 2 3 4' ] ),
					createText( CHANNELS, [ '1 2 3 4 5 6 7 8 9\n1 2 3 4 5 6 7 8' ] ).replace( 'Frames: 1', 'Frames: 2' ),
					createText( CHANNELS, [ '1 2 3 4 5 6 7 8 9' ] ).replace( 'Frames: 1', 'Frames: 2' ),
					createText( CHANNELS, [ '1 2 3 4 5 6 7 8 9' ] ).replace( 'Frames: 1', 'Frames: 1000000000' ),
					createText( CHANNELS, [ '1 2 3 4 5 6 7 8 9', '1 2 3 4 5 6 7 8 9' ] ).replace( 'Frames: 2', 'Frames: 99999999999999' ),
					createText( [], [ '1', '2' ] ).replace( 'Frames: 2', 'Frames: 1000000000' ),
					createText( CHANNELS, [] ).replace( 'Frames: 0', 'Frames: 4' ),
					createText( [], [] ).replace( 'Frames: 0', 'Frames: 4' ),
					createText( [], [ '' ] ),
					createSmallText( '1 2', 'Frames: 1' ),
					createSmallText( '1 2 3', 'Frames: 2' ),
					createSmallText( '1 2 3\n\n \n', 'Frames: 2' ),
					createSmallText( '', 'Frames: 1' ),
					createSmallText( ' \t ', 'Frames: 1' )
				] ) {

					assert.throws( () => loader.parse( text ), TypeError, 'Throws a TypeError.' );
					checkReference( assert, text, 'The reference throws too.' );

				}

			} );

			QUnit.test( 'parse() - the smallest files: a character for each value, no end of line after the last frame', ( assert ) => {

				// the number of frames that the text can have is bound by its length: these files have as many frames as the characters allow

				for ( let n = 1; n <= 9; n ++ ) {

					const frames = Array.from( { length: n }, ( _, i ) => String( ( i + 1 ) % 10 ) );

					for ( const end of [ '', '\n', '\r\n', ' ' ] ) {

						checkReference( assert, createTinyText( [ 'Xposition' ], frames ) + end, 'One value in ' + n + ' frames, end of the text ' + JSON.stringify( end ) );
						checkReference( assert, createTinyText( [], frames ) + end, 'No value in ' + n + ' frames, end of the text ' + JSON.stringify( end ) );
						checkReference( assert, createTinyText( [ 'Xposition', 'Yposition' ], frames.map( ( frame ) => frame + ' ' + frame ) ) + end, 'Two values in ' + n + ' frames, end of the text ' + JSON.stringify( end ) );
						checkReference( assert, createTinyText( [ 'Xposition', 'Wposition' ], frames ) + end, 'One value and an invalid channel in ' + n + ' frames, end of the text ' + JSON.stringify( end ) );

					}

				}

				const clip = new BVHLoader().parse( createTinyText( [ 'Xposition' ], [ '7' ] ) ).clip;

				assert.deepEqual( Array.from( clip.tracks[ 0 ].values ), [ 7, 0, 0 ], 'One frame with one value and no end of line.' );
				assert.deepEqual( Array.from( new BVHLoader().parse( createTinyText( [], [ 'a', 'b', 'c' ] ) ).clip.tracks[ 0 ].times ), [ 0, 1, 2 ], 'Three frames of a bone without channels, a line for each.' );

				// a header that says more frames than the text has: the arrays do not get the size of the header, and the error is the same

				for ( const [ channels, frames ] of [[[], [ '0', '0' ]], [[ 'Xposition' ], [ '1', '2' ]], [[ 'Xposition', 'Yposition' ], [ '1 2' ]], [[ 'Wposition' ], [ '1', '2' ]]] ) {

					for ( const header of [ 'Frames: 3', 'Frames: 1000000000', 'Frames: 99999999999999' ] ) {

						const text = createTinyText( channels, frames, header );

						assert.ok( run( () => new BVHLoader().parse( text ) ).error instanceof TypeError, 'Throws a TypeError: ' + channels.length + ' channels, ' + header );
						checkReference( assert, text, 'The reference: ' + channels.length + ' channels, ' + header );

					}

				}

			} );

			QUnit.test( 'parse() - every part of a file: the same result or the same class of error', ( assert ) => {

				// A loader without tracks does not need frames: a text that ends in the header is a result, and the console tells what was read.

				const withoutTracks = new BVHLoader();
				withoutTracks.animateBonePositions = false;
				withoutTracks.animateBoneRotations = false;

				for ( const [ name, text ] of [
					[ 'the file', SIMPLE ],
					[ 'the file with CRLF', SIMPLE.replace( /\n/g, '\r\n' ) ],
					[ 'a small file', createSmallText( '1 2 3', 'Frames: 2' ) + '\n4 5 6' ],
					[ 'a file with a frame time of a digit', createText( CHANNELS, [ '1 2 3 4 5 6 7 8 9' ] ).replace( 'Frame Time: 0.5', 'Frame Time: 5' ) ],
					[ 'a file without channels', createTinyText( [], [ 'a', 'b' ] ) ]
				] ) {

					for ( const loader of [ new BVHLoader(), withoutTracks ] ) {

						for ( let n = 0; n <= text.length; n ++ ) {

							const problem = compareWithReference( text.slice( 0, n ), loader );

							if ( problem !== null ) assert.strictEqual( problem, null, name + ' cut after ' + n + ' characters' );

						}

						for ( let n = 0; n < text.length; n ++ ) {

							const problem = compareWithReference( text.slice( n ), loader );

							if ( problem !== null ) assert.strictEqual( problem, null, name + ' without the first ' + n + ' characters' );

						}

					}

				}

				const header = createText( CHANNELS, [] ).replace( 'Frame Time: 0.5\n', 'Frame Time: 5' );

				assert.strictEqual( withoutTracks.parse( header ).clip.tracks.length, 0, 'A file that ends with the frame time has no tracks.' );
				assert.strictEqual( compareWithReference( header, withoutTracks ), null, 'The frame time is the last character of the text.' );
				assert.strictEqual( compareWithReference( header.replace( 'Frame Time: 5', 'Frame Time: ' ), withoutTracks ), null, 'No frame time.' );

				assert.ok( true, 'All prefixes and suffixes.' );

			} );

			QUnit.test( 'parse() - the characters between the words of the lines before the frames', ( assert ) => {

				const problems = [];
				const random = createRandom( 3 );
				const codes = [];

				for ( let code = 0; code < 256; code ++ ) codes.push( code );

				for ( const [ from, to ] of [[ 0x1600, 0x1700 ], [ 0x1ff0, 0x2070 ], [ 0x2fe0, 0x3010 ], [ 0xfef0, 0xff10 ]] ) {

					for ( let code = from; code < to; code ++ ) codes.push( code );

				}

				for ( let i = 0; i < 600; i ++ ) codes.push( Math.floor( random() * 65536 ) );

				// the spaces of the lines of the hierarchy and of the two lines before the frames, and the lines themselves

				for ( const code of codes ) {

					const c = String.fromCharCode( code );
					const text = createText( CHANNELS, [ '1 2 3 4 5 6 7 8 9', '2 2 3 4 5 6 7 8 9' ] );
					const at = text.indexOf( 'Frame Time: 0.5' ) + 'Frame Time: 0.5'.length;

					for ( const changed of [ text.slice( 0, at ).replace( / /g, c ) + text.slice( at ), text.slice( 0, at ).replace( /\n/g, c + '\n' + c ) + text.slice( at ), text.slice( 0, at ).replace( /\t/g, c ) + text.slice( at ) ] ) {

						const problem = compareWithReference( changed, new BVHLoader() );

						if ( problem !== null ) problems.push( 'U+' + code.toString( 16 ) + ': ' + problem );

					}

				}

				assert.deepEqual( problems, [], 'The same as the reference for these characters.' );

			} );

			QUnit.test( 'parse() - a file without frames throws the error of the track', ( assert ) => {

				for ( const text of [
					createText( CHANNELS, [] ),
					createText( CHANNELS, [ '1 2 3 4 5 6 7 8 9' ] ).replace( 'Frames: 1', 'Frames: 0' ),
					createText( CHANNELS, [ '1 2 3 4 5 6 7 8 9' ] ).replace( 'Frames: 1', 'Frames: -3' ),
					createText( CHANNELS, [ '1 2 3 4 5 6 7 8 9' ] ).replace( 'Frames: 1', 'Frames: x' )
				] ) {

					const actual = run( () => new BVHLoader().parse( text ) );

					assert.ok( actual.error !== undefined && /no keyframes/.test( actual.error.message ), 'No keyframes: ' + actual.error );
					checkReference( assert, text, 'The reference throws too.' );

				}

			} );

			QUnit.test( 'parse() - frames that are fewer than the header says, and more', ( assert ) => {

				const lines = [ '1 2 3 4 5 6 7 8 9', '2 2 3 4 5 6 7 8 9', '3 2 3 4 5 6 7 8 9' ];

				for ( const header of [ 'Frames: 1', 'Frames: 2', 'Frames: 3', 'Frames:\t3', 'Frames:  3', 'Frames: 3.9', 'Frames: 2abc' ] ) {

					checkReference( assert, createText( CHANNELS, lines ).replace( 'Frames: 3', header ), header );

				}

				assert.strictEqual( new BVHLoader().parse( createText( CHANNELS, lines ).replace( 'Frames: 3', 'Frames: 2' ) ).clip.tracks[ 0 ].times.length, 2, 'The lines after the last frame are not read.' );

			} );

			QUnit.test( 'parse() - the flags that switch the tracks off', ( assert ) => {

				for ( const [ positions, rotations ] of [[ true, false ], [ false, true ], [ false, false ]] ) {

					const loader = new BVHLoader();

					loader.animateBonePositions = positions;
					loader.animateBoneRotations = rotations;

					const clip = loader.parse( SIMPLE ).clip;

					assert.strictEqual( clip.tracks.length, ( positions ? 2 : 0 ) + ( rotations ? 2 : 0 ), 'positions ' + positions + ', rotations ' + rotations + ': tracks.' );
					checkReference( assert, SIMPLE, 'positions ' + positions + ', rotations ' + rotations, loader );

				}

			} );

			QUnit.test( 'parse() - the tracks do not share arrays', ( assert ) => {

				const { clip } = new BVHLoader().parse( SIMPLE );
				const arrays = clip.tracks.flatMap( ( track ) => [ track.times, track.values ] );

				assert.strictEqual( new Set( arrays ).size, arrays.length, 'Every track has arrays of its own.' );
				assert.strictEqual( new Set( arrays.map( ( array ) => array.buffer ) ).size, arrays.length, 'And buffers of their own.' );

				clip.tracks[ 0 ].times[ 0 ] = 100;

				assert.deepEqual( Array.from( clip.tracks[ 1 ].times ), [ 0, 0.5, 1 ], 'Changing the times of a track does not change the others.' );

				const again = new BVHLoader().parse( SIMPLE ).clip;

				assert.deepEqual( Array.from( again.tracks[ 0 ].times ), [ 0, 0.5, 1 ], 'Nor the next parse().' );

			} );

			QUnit.test( 'parse() - reads the numbers like parseFloat()', ( assert ) => {

				const tokens = [
					'0', '-0', '+0', '0.0', '-0.0', '00', '007', '1', '-1', '+1', '12', '123456', '1.5', '-1.5', '+1.5', '.5', '-.5', '+.5', '5.', '-5.', '0.', '.0', '1e2', '1E2', '1e+2', '1e-2', '1.5e3', '-1.5e-3',
					'1e22', '1e23', '1e-22', '1e-23', '9.27476e-16', '2.82958e-15', '1.23456789e+00', '123456789012345', '1234567890123456', '12345678901234567890', '0.1234567890123456789', '9007199254740993', '123456789012345678e-20',
					'4.9e-324', '5e-324', '1e-400', '1e400', '-1e400', '1.7976931348623157e308', '0.30000000000000004', '3.14159265358979323846', '100000000000000000000000', '0.000000000000000000000001',
					'', 'abc', '1abc', '1.5.5', '1..5', '1e', '1e+', '1e-', '1e5e5', '2.5e', '7e+', '.', '-', '+', 'e5', '0x1f', '1_0', '1,5', '3-4', 'Infinity', '-Infinity', 'NaN', 'nan', 'é', '١٢٣', '1٣', '5é'
				];

				for ( const token of tokens ) {

					const position = [ token, '2', '3' ];

					for ( let i = 0; i < 3; i ++ ) {

						const values = position.slice( i ).concat( position.slice( 0, i ) ).join( ' ' ) + ' 0 0 0 0 0 0';

						checkReference( assert, createText( CHANNELS, [ values ] ), JSON.stringify( token ) + ' as value ' + ( i === 0 ? 0 : 3 - i ) );

					}

					checkReference( assert, createText( CHANNELS, [ '1 2 3 ' + [ token, token, token ].join( ' ' ) + ' ' + [ token, token, token ].join( ' ' ) ] ), JSON.stringify( token ) + ' as an angle' );

					// the last value of a line is followed by the next line, and by the end of the text

					checkReference( assert, createText( CHANNELS, [ '1 2 3 4 5 6 7 8 ' + token, '4 5 6 7 8 9 1 2 ' + token, '7 7 7 7 7 7 7 7 ' + token ] ), JSON.stringify( token ) + ' as the last value of three lines' );
					checkReference( assert, createText( CHANNELS, [ '1 2 3 4 5 6 7 8 ' + token, '4 5 6 7 8 9 1 2 ' + token ] ).replace( /\n$/, '' ), JSON.stringify( token ) + ' as the last value of the text' );
					checkReference( assert, createText( CHANNELS, [ '1 2 3 4 5 6 7 8 ' + token, '4 5 6 7 8 9 1 2 ' + token ] ).replace( /\n/g, '\r\n' ), JSON.stringify( token ) + ' as the last value of lines with CRLF' );

				}

				// Numbers on the edge between two floats of 32 bits, found by a search: a reader that takes a mantissa of 16 digits that is above 2^53,
				// or of 23 digits, as a double and divides it by a power of ten is one ulp off, and its float is the one next to the right one. The
				// root has no offset, so that the sum does not hide the ulp.

				for ( const token of [ '0.09074123576283455', '9.265698909759521', '0.0009660983632784337', '0.9137125909328461', '9.810465335845947265625', '7.6605422496795654296875', '12.430309772491455078125', '7.5583817958831787109375' ] ) {

					for ( const sign of [ '', '-' ] ) {

						const text = createText( CHANNELS, [ sign + token + ' ' + sign + token + ' ' + sign + token + ' 0 0 0 0 0 0' ], '0 0 0' );

						assert.strictEqual( new BVHLoader().parse( text ).clip.tracks[ 0 ].values[ 0 ], Math.fround( Number( sign + token ) ), JSON.stringify( sign + token ) + ' is the float that parseFloat() finds.' );
						checkReference( assert, text, JSON.stringify( sign + token ) + ' on the edge between two floats' );

					}

				}

				const random = createRandom( 7 );

				// 3,000 numbers that are half way between two floats of 32 bits: the rounding to a float shows when a number is one ulp off


				const lines = [];

				for ( let i = 0; i < 1000; i ++ ) {

					const bits = 0x2f000000 + Math.floor( random() * 0x20000000 );
					const a = new Float32Array( new Uint32Array( [ bits ] ).buffer )[ 0 ];
					const b = new Float32Array( new Uint32Array( [ bits + 1 ] ).buffer )[ 0 ];
					const exact = ( a + b ) / 2;

					lines.push( [ exact.toPrecision( 15 ), ( a + ( b - a ) * 0.4999 ).toPrecision( 12 ), exact.toExponential( 8 ) ].join( ' ' ) + ' 0 0 0 0 0 0' );

				}

				checkReference( assert, createText( CHANNELS, lines ), 'Numbers half way between two floats of 32 bits' );

				// numbers of random shapes

				const lines2 = [];

				for ( let i = 0; i < 1500; i ++ ) {

					const digits = 1 + Math.floor( random() * 18 );
					let token = '';

					for ( let j = 0; j < digits; j ++ ) token += Math.floor( random() * 10 );

					if ( random() < 0.5 ) token = token.slice( 0, Math.floor( random() * digits ) ) + '.' + token.slice( Math.floor( random() * digits ) );
					if ( random() < 0.3 ) token += 'e' + ( random() < 0.5 ? '-' : '+' ) + Math.floor( random() * 40 );
					if ( random() < 0.3 ) token = '-' + token;

					lines2.push( token + ' ' + token + ' ' + token + ' 0 0 0 0 0 0' );

				}

				checkReference( assert, createText( CHANNELS, lines2 ), 'Random tokens' );

			} );

			QUnit.test( 'parse() - reads the characters that are spaces for split() between the values, and no other', ( assert ) => {

				const loader = new BVHLoader();
				const problems = [];

				// the characters between the values, before them, after them and after a number: the first 256, the ones around the spaces
				// above 128, and 1,000 more

				const random = createRandom( 5 );
				const codes = [];

				for ( let code = 0; code < 256; code ++ ) codes.push( code );

				for ( const [ from, to ] of [[ 0x1600, 0x1700 ], [ 0x1ff0, 0x2070 ], [ 0x2fe0, 0x3010 ], [ 0xfef0, 0xff10 ]] ) {

					for ( let code = from; code < to; code ++ ) codes.push( code );

				}

				for ( let i = 0; i < 1000; i ++ ) codes.push( Math.floor( random() * 65536 ) );

				for ( const code of codes ) {

					const c = String.fromCharCode( code );

					// the numbers that parseFloat() reads (and the scanner reads, or not), and the end of a number at each character

					for ( const frame of [
						'1' + c + '2' + c + '3', c + '4' + c + c + '5 6' + c, '1.5e2' + c + '2 3', '-0' + c + ' 2 3', '1' + c + '2 3 4', '1.5' + c + '2 3 4',
						'1e400' + c + '2 3', '12345678901234567890' + c + '2 3', '1e5' + c + '2 3 4', '1 2 3' + c + '7 8 9'
					] ) {

						const problem = compareWithReference( createSmallText( frame ), loader );

						if ( problem !== null ) problems.push( 'U+' + code.toString( 16 ) + ' in ' + JSON.stringify( frame ) + ': ' + problem );

					}

					// a second frame after a first one that has more values than the file needs

					const second = '1 2 3' + c + '7 8 9\n4 5 6' + c + '0';
					const problem = compareWithReference( createSmallText( second, 'Frames: 2' ), loader );

					if ( problem !== null ) problems.push( 'U+' + code.toString( 16 ) + ' in ' + JSON.stringify( second ) + ': ' + problem );

				}

				assert.deepEqual( problems, [], 'The same as the reference for these characters.' );

				// each of the 65,536 characters: only the characters of \s are spaces, except the return and the line feed that end the line

				const spaces = [];

				for ( let code = 0; code < 65536; code ++ ) {

					// with another character the line has 2 values and parse() throws

					try {

						const values = new BVHLoader().parse( createSmallText( '1' + String.fromCharCode( code ) + '2 3' ) ).clip.tracks[ 0 ].values;

						if ( values[ 1 ] === 2 && values[ 2 ] === 3 ) spaces.push( code );

					} catch ( e ) { }

				}

				assert.deepEqual( spaces, [ 9, 11, 12, 32, 0xa0, 0x1680, ...Array.from( { length: 11 }, ( _, i ) => 0x2000 + i ), 0x2028, 0x2029, 0x202f, 0x205f, 0x3000, 0xfeff ], 'The 23 characters that separate two values of a line.' );

			} );

			QUnit.test( 'parse() - files with many bones and frames', ( assert ) => {

				const random = createRandom( 11 );

				for ( let i = 0; i < 40; i ++ ) {

					checkReference( assert, createRandomText( random, 1 + Math.floor( random() * 30 ), 1 + Math.floor( random() * 60 ) ), 'File ' + i );

				}

				checkReference( assert, createRandomText( random, 57, 300 ), '57 bones and 300 frames' );
				checkReference( assert, createRandomText( random, 1, 1000 ), 'One bone and 1,000 frames' );
				checkReference( assert, createRandomText( random, 200, 3 ), '200 bones and 3 frames' );

			} );

			QUnit.test( 'parse() - the frame time', ( assert ) => {

				const lines = [ '1 2 3 4 5 6 7 8 9', '1 2 3 4 5 6 7 8 9', '1 2 3 4 5 6 7 8 9' ];

				for ( const time of [ '0.0333333', '0.00833333', '1e-3', '0.1', '1', '0', '-0.5', '1e308', '1e-320', 'x', '', '3e', '0x10', '.5', '1.5abc', '1/30' ] ) {

					checkReference( assert, createText( CHANNELS, lines ).replace( 'Frame Time: 0.5', 'Frame Time: ' + time ), 'Frame time ' + JSON.stringify( time ) );

				}

				for ( const header of [ 'Frame Time:0.5', 'Frame Time: 0.5 1', 'FrameTime: 0.5', 'Frame Time:\t0.5', 'Frame  Time:  0.5' ] ) {

					checkReference( assert, createText( CHANNELS, lines ).replace( 'Frame Time: 0.5', header ), JSON.stringify( header ) );

				}

			} );

		} );

	} );

} );
