import { WebGLRenderer } from '../../../../../src/renderers/WebGLRenderer.js';
import { OrthographicCamera } from '../../../../../src/cameras/OrthographicCamera.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { BufferAttribute } from '../../../../../src/core/BufferAttribute.js';
import { BufferGeometry } from '../../../../../src/core/BufferGeometry.js';
import { MeshBasicMaterial } from '../../../../../src/materials/MeshBasicMaterial.js';

// Creates a renderer, or returns null if WebGL2 is not available.

function createRenderer() {

	const canvas = document.createElement( 'canvas' );
	const context = canvas.getContext( 'webgl2' );

	if ( context === null ) return null;

	const renderer = new WebGLRenderer( { canvas, context } );
	renderer.setSize( 4, 4, false );
	renderer.setClearColor( 0x000000, 1 );

	return renderer;

}

// A triangle that covers the view of the camera.

function createPosition() {

	return new BufferAttribute( new Float32Array( [ - 1, - 1, 0, 3, - 1, 0, - 1, 3, 0 ] ), 3 );

}

// Renders only the given mesh and returns the red channel of the center of the view and the error of the context.

function renderAlone( renderer, scene, camera, meshes, mesh ) {

	const context = renderer.getContext();

	for ( const other of meshes ) other.visible = ( other === mesh );

	while ( context.getError() !== context.NO_ERROR );

	renderer.render( scene, camera );

	const pixel = new Uint8Array( 4 );
	context.readPixels( 2, 2, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel );

	return { red: pixel[ 0 ], error: context.getError() };

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGL', () => {

		QUnit.module( 'WebGLBindingStates', () => {

			QUnit.test( 'renders the geometries that share an attribute with a geometry that was disposed of', ( assert ) => {

				const renderer = createRenderer();

				if ( renderer === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				const scene = new Scene();
				const camera = new OrthographicCamera( - 1, 1, 1, - 1, - 1, 1 );
				const material = new MeshBasicMaterial( { color: 0xff0000 } );

				const position = createPosition();

				const meshes = [];

				for ( let i = 0; i < 3; i ++ ) {

					const geometry = new BufferGeometry();
					geometry.setAttribute( 'position', position );

					const mesh = new Mesh( geometry, material );
					mesh.frustumCulled = false;
					scene.add( mesh );
					meshes.push( mesh );

				}

				for ( const mesh of meshes ) {

					assert.deepEqual( renderAlone( renderer, scene, camera, meshes, mesh ), { red: 255, error: 0 }, 'Every geometry is drawn.' );

				}

				meshes[ 0 ].geometry.dispose();

				assert.deepEqual( renderAlone( renderer, scene, camera, meshes, meshes[ 1 ] ), { red: 255, error: 0 }, 'The second geometry is drawn after the first one was disposed of.' );
				assert.deepEqual( renderAlone( renderer, scene, camera, meshes, meshes[ 2 ] ), { red: 255, error: 0 }, 'The third geometry is drawn after the first one was disposed of.' );
				assert.deepEqual( renderAlone( renderer, scene, camera, meshes, meshes[ 0 ] ), { red: 255, error: 0 }, 'The disposed of geometry is drawn when it is used again.' );

				// the triangle moves out of the view

				position.array.set( [ 5, 5, 0, 6, 5, 0, 5, 6, 0 ] );
				position.needsUpdate = true;

				for ( const mesh of meshes ) {

					assert.deepEqual( renderAlone( renderer, scene, camera, meshes, mesh ), { red: 0, error: 0 }, 'Every geometry is drawn with the updated attribute.' );

				}

				renderer.dispose();
				renderer.forceContextLoss();

			} );

			QUnit.test( 'renders the geometries that share an index with a geometry that was disposed of', ( assert ) => {

				const renderer = createRenderer();

				if ( renderer === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				const scene = new Scene();
				const camera = new OrthographicCamera( - 1, 1, 1, - 1, - 1, 1 );
				const material = new MeshBasicMaterial( { color: 0xff0000 } );

				const index = new BufferAttribute( new Uint16Array( [ 0, 1, 2 ] ), 1 );

				const meshes = [];

				for ( let i = 0; i < 3; i ++ ) {

					const geometry = new BufferGeometry();
					geometry.setAttribute( 'position', createPosition() );
					geometry.setIndex( index );

					const mesh = new Mesh( geometry, material );
					mesh.frustumCulled = false;
					scene.add( mesh );
					meshes.push( mesh );

				}

				for ( const mesh of meshes ) {

					assert.deepEqual( renderAlone( renderer, scene, camera, meshes, mesh ), { red: 255, error: 0 }, 'Every geometry is drawn.' );

				}

				meshes[ 0 ].geometry.dispose();

				assert.deepEqual( renderAlone( renderer, scene, camera, meshes, meshes[ 1 ] ), { red: 255, error: 0 }, 'The second geometry is drawn after the first one was disposed of.' );
				assert.deepEqual( renderAlone( renderer, scene, camera, meshes, meshes[ 2 ] ), { red: 255, error: 0 }, 'The third geometry is drawn after the first one was disposed of.' );
				assert.deepEqual( renderAlone( renderer, scene, camera, meshes, meshes[ 0 ] ), { red: 255, error: 0 }, 'The disposed of geometry is drawn when it is used again.' );

				// the triangles degenerate

				index.array.set( [ 0, 0, 0 ] );
				index.needsUpdate = true;

				for ( const mesh of meshes ) {

					assert.deepEqual( renderAlone( renderer, scene, camera, meshes, mesh ), { red: 0, error: 0 }, 'Every geometry is drawn with the updated index.' );

				}

				renderer.dispose();
				renderer.forceContextLoss();

			} );

			QUnit.test( 'sets up the vertex array objects again only for the geometries that share an attribute with a geometry that was disposed of', ( assert ) => {

				const renderer = createRenderer();

				if ( renderer === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				const context = renderer.getContext();

				let pointers = 0;

				const vertexAttribPointer = context.vertexAttribPointer;

				context.vertexAttribPointer = function () {

					pointers ++;

					return vertexAttribPointer.apply( this, arguments );

				};

				const scene = new Scene();
				const camera = new OrthographicCamera( - 1, 1, 1, - 1, - 1, 1 );
				const material = new MeshBasicMaterial( { color: 0xff0000 } );

				const position = createPosition();

				// the first two geometries share an attribute, the third one is not related to them

				const meshes = [ position, position, createPosition() ].map( ( attribute ) => {

					const geometry = new BufferGeometry();
					geometry.setAttribute( 'position', attribute );

					const mesh = new Mesh( geometry, material );
					mesh.frustumCulled = false;
					scene.add( mesh );

					return mesh;

				} );

				const render = () => {

					pointers = 0;
					renderer.render( scene, camera );

					return pointers;

				};

				const setup = render() / 3;

				assert.ok( setup >= 1, 'The vertex attributes are set up when the geometries are drawn for the first time.' );
				assert.strictEqual( render(), 0, 'The vertex attributes are not set up again while nothing changes.' );

				scene.remove( meshes[ 0 ] );
				meshes[ 0 ].geometry.dispose();

				assert.strictEqual( render(), setup, 'Only the vertex array object of the geometry that shares the attribute is set up again.' );
				assert.strictEqual( render(), 0, 'The vertex attributes are not set up again afterwards.' );

				renderer.dispose();
				renderer.forceContextLoss();

			} );

		} );

	} );

} );
