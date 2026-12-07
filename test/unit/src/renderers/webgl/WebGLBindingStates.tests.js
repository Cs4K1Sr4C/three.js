import { WebGLBindingStates } from '../../../../../src/renderers/webgl/WebGLBindingStates.js';
import { WebGLRenderer } from '../../../../../src/renderers/WebGLRenderer.js';
import { OrthographicCamera } from '../../../../../src/cameras/OrthographicCamera.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { BufferAttribute } from '../../../../../src/core/BufferAttribute.js';
import { BufferGeometry } from '../../../../../src/core/BufferGeometry.js';
import { PlaneGeometry } from '../../../../../src/geometries/PlaneGeometry.js';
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

// A WebGL2 context that only records the calls the binding states make for vertex array objects.

function createContext() {

	const calls = [];
	let count = 0;

	const gl = {

		MAX_VERTEX_ATTRIBS: 0,

		getParameter: () => 4,

		createVertexArray: () => ( { vao: ++ count } ),
		bindVertexArray: ( vao ) => calls.push( [ 'bind', vao ] ),
		deleteVertexArray: ( vao ) => calls.push( [ 'delete', vao ] ),

		enableVertexAttribArray: () => {},
		disableVertexAttribArray: () => {},
		vertexAttribDivisor: () => {}

	};

	return { gl, calls };

}

const attributes = { update: () => {}, get: () => ( {} ) };

// The states are keyed by geometry, object and program. The program uses no attributes. Only an InstancedMesh
// has states of its own, the states of all other objects are shared.

let nextId = 1;

function createUse() {

	return {
		geometry: new BufferGeometry(),
		object: { isInstancedMesh: true, id: nextId ++ },
		program: { id: nextId ++, getAttributes: () => ( {} ) }
	};

}

const material = { wireframe: false };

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

			const releases = [

				{ name: 'releaseStatesOfGeometry', release: ( bindingStates, { geometry } ) => bindingStates.releaseStatesOfGeometry( geometry ) },
				{ name: 'releaseStatesOfObject', release: ( bindingStates, { object } ) => bindingStates.releaseStatesOfObject( object ) },
				{ name: 'releaseStatesOfProgram', release: ( bindingStates, { program } ) => bindingStates.releaseStatesOfProgram( program ) }

			];

			// The current state keeps the attributes and the index of the last drawn geometry. When that state is
			// released, the default vertex array object has to take its place, or the geometry stays alive.

			for ( const { name, release } of releases ) {

				QUnit.test( `${ name } makes the default vertex array object current when the current state is released`, ( assert ) => {

					const { gl, calls } = createContext();
					const bindingStates = new WebGLBindingStates( gl, attributes );

					const used = createUse();

					bindingStates.setup( used.object, material, used.program, used.geometry, null );

					const vao = calls.find( ( [ method ] ) => method === 'bind' )[ 1 ];
					calls.length = 0;

					release( bindingStates, used );

					assert.deepEqual( calls, [[ 'bind', null ], [ 'delete', vao ]], 'The default vertex array object is bound before the vertex array object of the state is deleted.' );

				} );

				QUnit.test( `${ name } leaves the current state alone when another state is released`, ( assert ) => {

					const { gl, calls } = createContext();
					const bindingStates = new WebGLBindingStates( gl, attributes );

					const released = createUse();
					const current = createUse();

					bindingStates.setup( released.object, material, released.program, released.geometry, null );
					const releasedVao = calls.find( ( [ method ] ) => method === 'bind' )[ 1 ];

					bindingStates.setup( current.object, material, current.program, current.geometry, null );
					calls.length = 0;

					release( bindingStates, released );

					assert.deepEqual( calls, [[ 'delete', releasedVao ]], 'Only the vertex array object of the released state is deleted.' );

				} );

			}

			QUnit.test( 'the next draw after the current state was released binds its own vertex array object', ( assert ) => {

				const { gl, calls } = createContext();
				const bindingStates = new WebGLBindingStates( gl, attributes );

				const first = createUse();
				const second = createUse();

				bindingStates.setup( first.object, material, first.program, first.geometry, null );
				bindingStates.releaseStatesOfGeometry( first.geometry );

				calls.length = 0;

				bindingStates.setup( second.object, material, second.program, second.geometry, null );

				assert.strictEqual( calls.filter( ( [ method ] ) => method === 'bind' ).length, 1, 'The vertex array object of the new state is bound.' );
				assert.notStrictEqual( calls[ 0 ][ 1 ], null, 'It is not the default vertex array object.' );

			} );

			QUnit.test( 'drawing continues with the right attributes after the last drawn geometry was disposed', ( assert ) => {

				const canvas = document.createElement( 'canvas' );
				const context = canvas.getContext( 'webgl2' );

				if ( context === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				const renderer = new WebGLRenderer( { canvas, context } );
				renderer.setPixelRatio( 1 );
				renderer.setSize( 4, 4, false );

				const camera = new PerspectiveCamera();
				camera.position.z = 3;

				const pixel = new Uint8Array( 4 );

				function draw( color ) {

					const scene = new Scene();
					const mesh = new Mesh( new PlaneGeometry( 8, 8 ), new MeshBasicMaterial( { color } ) );
					scene.add( mesh );

					renderer.render( scene, camera );
					context.readPixels( 2, 2, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel );

					mesh.geometry.dispose();
					mesh.material.dispose();

					return Array.from( pixel );

				}

				assert.deepEqual( draw( 0xff0000 ), [ 255, 0, 0, 255 ], 'The first geometry is drawn.' );
				assert.deepEqual( draw( 0x00ff00 ), [ 0, 255, 0, 255 ], 'The geometry that follows the disposed one is drawn.' );
				assert.deepEqual( draw( 0x0000ff ), [ 0, 0, 255, 255 ], 'And the one after that.' );

				renderer.dispose();
				renderer.forceContextLoss();

			} );

		} );

	} );

} );
