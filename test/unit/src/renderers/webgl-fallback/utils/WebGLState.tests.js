import WebGLState from '../../../../../../src/renderers/webgl-fallback/utils/WebGLState.js';

const UNIFORM_BUFFER = 35345;
const TRANSFORM_FEEDBACK_BUFFER = 35982;

// WebGLState keeps the constants of the blend equations and factors in tables that every constructor refills and that all the
// instances share, so a state that was created before these tests blends with whatever the context of the last constructor
// reports. The constants of the context below are the real ones where they exist.

const CONSTANTS = typeof WebGL2RenderingContext !== 'undefined' ? WebGL2RenderingContext : {};

// A WebGLState on a context that only records the calls of bindBufferBase(). Every other function of the context does nothing,
// which is all that the constructor and reset() need.

function createState() {

	const calls = [];

	const gl = new Proxy( {
		canvas: { width: 4, height: 4 },
		UNIFORM_BUFFER,
		TRANSFORM_FEEDBACK_BUFFER,
		MAX_TEXTURE_IMAGE_UNITS: 34930,
		SCISSOR_BOX: 3088,
		VIEWPORT: 2978,
		getParameter: ( name ) => name === 34930 ? 16 : [ 0, 0, 4, 4 ],
		bindBufferBase: ( target, index, buffer ) => calls.push( [ target, index, buffer ] )
	}, {
		get: ( target, name ) => {

			if ( name in target ) return target[ name ];
			if ( typeof name === 'string' && name === name.toUpperCase() ) return CONSTANTS[ name ] || 0;

			return () => {};

		}
	} );

	const state = new WebGLState( { gl, renderer: { reversedDepthBuffer: false } } );

	return { state, calls };

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGL Fallback', () => {

		QUnit.module( 'WebGLState', () => {

			QUnit.test( 'bindBufferBase', ( assert ) => {

				const { state, calls } = createState();
				const a = {}, b = {};

				assert.strictEqual( state.bindBufferBase( UNIFORM_BUFFER, 0, a ), true, 'The first bind of an index is executed.' );
				assert.strictEqual( state.bindBufferBase( UNIFORM_BUFFER, 0, a ), false, 'The same buffer at the same index is not bound again.' );
				assert.strictEqual( state.bindBufferBase( UNIFORM_BUFFER, 1, a ), true, 'The same buffer at another index is bound.' );
				assert.strictEqual( state.bindBufferBase( TRANSFORM_FEEDBACK_BUFFER, 0, a ), true, 'The same buffer and index at another target is bound.' );
				assert.strictEqual( state.bindBufferBase( UNIFORM_BUFFER, 0, b ), true, 'Another buffer at the same index is bound.' );
				assert.strictEqual( state.bindBufferBase( UNIFORM_BUFFER, 0, b ), false, 'The new buffer is cached.' );
				assert.strictEqual( state.bindBufferBase( UNIFORM_BUFFER, 1, a ), false, 'The binding of another index is not changed.' );
				assert.strictEqual( state.bindBufferBase( TRANSFORM_FEEDBACK_BUFFER, 0, a ), false, 'The binding of another target is not changed.' );
				assert.strictEqual( state.bindBufferBase( UNIFORM_BUFFER, 0, null ), true, 'Unbinding is a bind.' );
				assert.strictEqual( state.bindBufferBase( UNIFORM_BUFFER, 0, null ), false, 'The unbound index is cached.' );
				assert.strictEqual( state.bindBufferBase( UNIFORM_BUFFER, 7, null ), true, 'An index that was never bound has an unknown binding.' );

				assert.deepEqual( calls, [
					[ UNIFORM_BUFFER, 0, a ],
					[ UNIFORM_BUFFER, 1, a ],
					[ TRANSFORM_FEEDBACK_BUFFER, 0, a ],
					[ UNIFORM_BUFFER, 0, b ],
					[ UNIFORM_BUFFER, 0, null ],
					[ UNIFORM_BUFFER, 7, null ]
				], 'gl.bindBufferBase() receives exactly the binds that were executed.' );

			} );

			QUnit.test( 'bindBufferBase with many indices', ( assert ) => {

				const { state, calls } = createState();
				const buffers = [];

				for ( let i = 0; i < 72; i ++ ) buffers.push( {} );

				// out of order and with gaps, the indices of a program are not bound in sequence

				const order = [ 40, 3, 71, 0, 17, 40, 3, 71, 0, 17 ];

				for ( let i = 0; i < order.length; i ++ ) {

					assert.strictEqual( state.bindBufferBase( UNIFORM_BUFFER, order[ i ], buffers[ order[ i ] ] ), i < 5, 'Index ' + order[ i ] + ( i < 5 ? ' is bound once.' : ' is cached.' ) );

				}

				assert.strictEqual( state.bindBufferBase( UNIFORM_BUFFER, 18, null ), true, 'An index between the bound ones is unknown.' );
				assert.strictEqual( calls.length, 6, 'Every executed bind reached the context, and only those.' );

				// the buffers swap their indices: every binding is stored per index

				assert.strictEqual( state.bindBufferBase( UNIFORM_BUFFER, 40, buffers[ 3 ] ), true, 'A buffer that is bound at another index is bound.' );
				assert.strictEqual( state.bindBufferBase( UNIFORM_BUFFER, 3, buffers[ 40 ] ), true, 'The bindings of the two indices are independent.' );
				assert.strictEqual( state.bindBufferBase( UNIFORM_BUFFER, 40, buffers[ 3 ] ), false, 'The swapped binding of the first index is cached.' );
				assert.strictEqual( state.bindBufferBase( UNIFORM_BUFFER, 3, buffers[ 40 ] ), false, 'The swapped binding of the second index is cached.' );

			} );

			QUnit.test( 'reset clears the cached buffer bases', ( assert ) => {

				const { state, calls } = createState();
				const a = {};

				state.bindBufferBase( UNIFORM_BUFFER, 2, a );
				state.bindBufferBase( TRANSFORM_FEEDBACK_BUFFER, 1, a );

				assert.strictEqual( calls.length, 2, 'Both binds were executed.' );

				state.reset();

				assert.strictEqual( state.bindBufferBase( UNIFORM_BUFFER, 2, a ), true, 'The uniform buffer is bound again after the reset.' );
				assert.strictEqual( state.bindBufferBase( TRANSFORM_FEEDBACK_BUFFER, 1, a ), true, 'The transform feedback buffer is bound again after the reset.' );
				assert.strictEqual( state.bindBufferBase( UNIFORM_BUFFER, 2, a ), false, 'The binding is cached again.' );
				assert.strictEqual( calls.length, 4, 'Only the two binds after the reset were added.' );

			} );

		} );

	} );

} );
