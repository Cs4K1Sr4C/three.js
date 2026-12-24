import { Matrix3, Matrix4, Quaternion, Vector3 } from 'three';
import {
	SH_BAND_COMPONENTS,
	SH_BAND_WORDS,
	createGaussianSplatGeometry,
	getSphericalHarmonicsDegree,
	linearToSH0,
	sh0ToLinear,
	sigmoid,
	writeCovariance
} from '../../../../examples/jsm/utils/GaussianSplatUtils.js';
import {
	getSphericalHarmonicsCoefficientLocation,
	packSphericalHarmonicsBand,
	unpackSphericalHarmonicsBand
} from './GaussianSplatTestUtils.js';

const EPS = 1e-6;

// the covariance of a splat computed with the matrix classes, the reference of writeCovariance()
function writeCovarianceWithMatrices( target, offset, sx, sy, sz, qx, qy, qz, qw ) {

	const covariance = new Matrix3();
	const transpose = new Matrix3();

	const rotationScale = new Matrix4().compose( new Vector3(), new Quaternion( qx, qy, qz, qw ).normalize(), new Vector3( sx, sy, sz ) );

	covariance.setFromMatrix4( rotationScale );
	transpose.copy( covariance ).transpose();
	covariance.multiply( transpose );

	const elements = covariance.elements;

	target[ offset ] = elements[ 0 ];
	target[ offset + 1 ] = elements[ 3 ];
	target[ offset + 2 ] = elements[ 6 ];
	target[ offset + 3 ] = elements[ 4 ];
	target[ offset + 4 ] = elements[ 7 ];
	target[ offset + 5 ] = elements[ 8 ];

}

function closeTo( assert, actual, expected, message ) {

	assert.ok( Math.abs( actual - expected ) < EPS, `${ message }: ${ actual } ~= ${ expected }` );

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Utils', () => {

		QUnit.module( 'GaussianSplatUtils', () => {

			QUnit.test( 'maps spherical harmonics coefficients to packed uint words', ( assert ) => {

				assert.deepEqual( SH_BAND_WORDS, [ 0, 3, 4, 6 ], 'words cover each band with four bytes per uint' );

				for ( let degree = 1; degree <= 3; degree ++ ) {

					assert.strictEqual(
						SH_BAND_WORDS[ degree ],
						Math.ceil( SH_BAND_COMPONENTS[ degree ] / 4 ),
						`degree ${ degree } word count matches component count`
					);

				}

				assert.deepEqual( getSphericalHarmonicsCoefficientLocation( 0 ), { word: 0, shift: 0 }, 'first byte' );
				assert.deepEqual( getSphericalHarmonicsCoefficientLocation( 3 ), { word: 0, shift: 24 }, 'fourth byte' );
				assert.deepEqual( getSphericalHarmonicsCoefficientLocation( 4 ), { word: 1, shift: 0 }, 'fifth byte' );
				assert.deepEqual( getSphericalHarmonicsCoefficientLocation( 20 ), { word: 5, shift: 0 }, 'last SH3 byte' );

			} );

			QUnit.test( 'converts degree-0 spherical harmonics and linear color', ( assert ) => {

				closeTo( assert, sh0ToLinear( 0 ), 0.5, 'zero coefficient maps to biased half' );
				closeTo( assert, linearToSH0( 0.5 ), 0, 'biased half maps to zero coefficient' );
				closeTo( assert, sh0ToLinear( linearToSH0( 0.25 ) ), 0.25, 'color round-trips through SH0' );

			} );

			QUnit.test( 'applies sigmoid activation', ( assert ) => {

				closeTo( assert, sigmoid( 0 ), 0.5, 'zero maps to half' );
				closeTo( assert, sigmoid( Math.log( 3 ) ), 0.75, 'logit maps to expected value' );

			} );

			QUnit.test( 'writes the covariance of a splat', ( assert ) => {

				const target = new Float32Array( 8 );

				// no rotation: the covariance is the diagonal matrix of the squared scales
				writeCovariance( target, 1, 2, 3, 4, 0, 0, 0, 1 );
				assert.deepEqual( Array.from( target ), [ 0, 4, 0, 0, 9, 0, 16, 0 ], 'identity rotation, xx xy xz yy yz zz at the offset' );

				// the quaternion is normalized
				writeCovariance( target, 0, 2, 3, 4, 0, 0, 0, 5 );
				assert.deepEqual( Array.from( target.subarray( 0, 6 ) ), [ 4, 0, 0, 9, 0, 16 ], 'not normalized quaternion' );

				// a quarter turn about z swaps the axes x and y
				const s = Math.SQRT1_2;
				writeCovariance( target, 0, 2, 3, 4, 0, 0, s, s );
				closeTo( assert, target[ 0 ], 9, 'xx' );
				closeTo( assert, target[ 1 ], 0, 'xy' );
				closeTo( assert, target[ 3 ], 4, 'yy' );
				closeTo( assert, target[ 5 ], 16, 'zz' );

				// the zero quaternion is the identity rotation
				writeCovariance( target, 0, 2, 3, 4, 0, 0, 0, 0 );
				assert.deepEqual( Array.from( target.subarray( 0, 6 ) ), [ 4, 0, 0, 9, 0, 16 ], 'zero quaternion' );

			} );

			QUnit.test( 'writes a covariance that is bit-identical to the matrix product', ( assert ) => {

				// deterministic pseudo random numbers
				let seed = 20241211;
				const random = () => ( ( seed = ( seed * 1664525 + 1013904223 ) >>> 0 ) / 4294967296 );

				const expected = new Float64Array( 6 );
				const actual = new Float64Array( 6 );

				let mismatches = 0;

				const check = ( sx, sy, sz, qx, qy, qz, qw ) => {

					writeCovarianceWithMatrices( expected, 0, sx, sy, sz, qx, qy, qz, qw );
					writeCovariance( actual, 0, sx, sy, sz, qx, qy, qz, qw );

					for ( let i = 0; i < 6; i ++ ) {

						if ( Object.is( expected[ i ], actual[ i ] ) === false ) mismatches ++;

					}

				};

				for ( let i = 0; i < 20000; i ++ ) {

					check(
						Math.exp( ( random() - 0.5 ) * 12 ), Math.exp( ( random() - 0.5 ) * 12 ), Math.exp( ( random() - 0.5 ) * 12 ),
						random() * 2 - 1, random() * 2 - 1, random() * 2 - 1, random() * 2 - 1
					);

				}

				assert.strictEqual( mismatches, 0, 'random scales and rotations' );

				// the edge cases
				const values = [ 0, - 0, 1, - 1, 0.5, 1e-30, - 1e30, 1e300, 5e-324, Infinity, - Infinity, NaN ];

				for ( const sx of values ) {

					for ( const q of values ) {

						check( sx, 1, 2, q, 0.25, - 0.5, 0.75 );
						check( 1, sx, 2, 0.25, q, - 0.5, 0.75 );
						check( 1, 2, sx, 0.25, - 0.5, q, 0.75 );
						check( 1, 2, 3, 0.25, - 0.5, 0.75, q );

					}

				}

				assert.strictEqual( mismatches, 0, 'zero, negative, tiny, huge, infinite and NaN values' );

			} );

			QUnit.test( 'creates Gaussian splat geometry from packed arrays', ( assert ) => {

				const data = createGaussianSplatGeometry(
					new Float32Array( [ 1, 2, 3 ] ),
					new Float32Array( [ 4, 0, 0, 9, 0, 16 ] ),
					new Uint8Array( [ 128, 128, 128, 128 ] )
				);

				assert.strictEqual( data.getAttribute( 'position' ).count, 1, 'count' );
				assert.deepEqual( Array.from( data.getAttribute( 'position' ).array ), [ 1, 2, 3 ], 'centers' );
				assert.deepEqual( Array.from( data.getAttribute( 'color' ).array ), [ 128, 128, 128, 128 ], 'colors' );
				assert.ok( data.boundingBox !== null, 'computes bounding box' );
				assert.ok( data.boundingSphere !== null, 'computes bounding sphere' );

			} );

			QUnit.test( 'creates Gaussian splat geometry with spherical harmonics attributes', ( assert ) => {

				const coefficients = new Uint8ClampedArray( [ 129, 130, 131, 132, 133, 134, 135, 136, 137 ] );
				const packedWords = packSphericalHarmonicsBand( coefficients, 1, 1 );
				const data = createGaussianSplatGeometry(
					new Float32Array( [ 1, 2, 3 ] ),
					new Float32Array( [ 4, 0, 0, 9, 0, 16 ] ),
					new Uint8Array( [ 128, 128, 128, 128 ] ),
					{
						sh1: packedWords
					}
				);
				const packed = data.getAttribute( 'sphericalHarmonics1' );

				assert.strictEqual( getSphericalHarmonicsDegree( data ), 1, 'degree' );
				assert.strictEqual( packed.itemSize, SH_BAND_WORDS[ 1 ], 'item size' );
				assert.ok( packed.array instanceof Uint32Array, 'stores packed uint32 words' );
				assert.strictEqual( packed.array, packedWords, 'reuses the packed buffer' );
				assert.deepEqual(
					Array.from( unpackSphericalHarmonicsBand( packed.array, 1, 1 ) ),
					Array.from( coefficients ),
					'coefficients round-trip through packed words'
				);

			} );

			QUnit.test( 'requires packed uint32 spherical harmonics on geometry', ( assert ) => {

				assert.throws( () => {

					createGaussianSplatGeometry(
						new Float32Array( [ 1, 2, 3 ] ),
						new Float32Array( [ 4, 0, 0, 9, 0, 16 ] ),
						new Uint8Array( [ 128, 128, 128, 128 ] ),
						{ sh1: new Float32Array( 9 ) }
					);

				}, /must use packed uint32 words/, 'rejects floating-point SH attributes' );

				assert.throws( () => {

					createGaussianSplatGeometry(
						new Float32Array( [ 1, 2, 3 ] ),
						new Float32Array( [ 4, 0, 0, 9, 0, 16 ] ),
						new Uint8Array( [ 128, 128, 128, 128 ] ),
						{ sh1: new Uint8ClampedArray( 9 ) }
					);

				}, /must use packed uint32 words/, 'rejects unpacked byte SH attributes' );

			} );

		} );

	} );

} );
